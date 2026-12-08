import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  onSnapshotsInSync,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { deleteUser, type User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { AiStyle, Language } from '../i18n/translations';
import type { ThemeId } from '../themes/themes';

export type SyncState = 'idle' | 'saving' | 'saved' | 'offline' | 'failed';

export interface UserPreferences {
  theme: ThemeId;
  language: Language;
  aiStyle: AiStyle;
}

export interface ConversationRecord {
  id: string;
  ownerId: string;
  title: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  lastMessageAt?: Timestamp;
  fromCache?: boolean;
  hasPendingWrites?: boolean;
}

export interface ChatMessageRecord {
  id: string;
  ownerId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  style: AiStyle;
  attachmentNames?: string[];
  timestamp?: Timestamp;
  fromCache?: boolean;
  hasPendingWrites?: boolean;
}

export async function ensureUserDocument(user: User): Promise<void> {
  if (!user.emailVerified) return;

  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const profilePayload = {
    displayName: (user.displayName ?? '').slice(0, 120),
    email: (user.email ?? '').slice(0, 254),
    photoURL: (user.photoURL ?? '').slice(0, 1000),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        profile: profilePayload,
        preferences: {
          theme: 'light',
          language: 'en',
          aiStyle: 'standard',
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        profile: profilePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeToUserPreferences(
  uid: string,
  onChange: (prefs: UserPreferences | null) => void
) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      const data = snap.data();
      onChange((data.preferences as UserPreferences) ?? null);
    },
    (error) => {
      console.warn('Firestore preferences listener warning:', error?.code || error?.message);
    }
  );
}

export async function saveUserPreferences(
  uid: string,
  nextPrefs: UserPreferences,
  onState?: (state: SyncState) => void
): Promise<void> {
  const path = `users/${uid}`;
  try {
    onState?.(navigator.onLine ? 'saving' : 'offline');
    await updateDoc(doc(db, 'users', uid), {
      preferences: {
        theme: nextPrefs.theme,
        language: nextPrefs.language,
        aiStyle: nextPrefs.aiStyle,
      },
      updatedAt: serverTimestamp(),
    });
    onState?.(navigator.onLine ? 'saved' : 'offline');
  } catch (error) {
    onState?.(navigator.onLine ? 'failed' : 'offline');
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToConversations(
  uid: string,
  onData: (items: ConversationRecord[], syncState: SyncState) => void,
  onError: (err: Error) => void
) {
  const path = `users/${uid}/conversations`;
  const q = query(
    collection(db, 'users', uid, 'conversations'),
    where('ownerId', '==', uid),
    orderBy('lastMessageAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: ConversationRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ConversationRecord, 'id'>),
        fromCache: d.metadata.fromCache,
        hasPendingWrites: d.metadata.hasPendingWrites,
      }));
      const state: SyncState = !navigator.onLine
        ? 'offline'
        : snapshot.metadata.hasPendingWrites
          ? 'saving'
          : 'saved';
      onData(items, state);
    },
    (error) => {
      console.warn('Firestore conversations listener warning:', path, error?.code || error?.message);
      onError(error);
    }
  );
}

export function subscribeToMessages(
  uid: string,
  conversationId: string,
  onData: (items: ChatMessageRecord[], syncState: SyncState) => void,
  onError: (err: Error) => void
) {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
    where('ownerId', '==', uid),
    orderBy('timestamp', 'asc'),
    limit(200)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: ChatMessageRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessageRecord, 'id'>),
        fromCache: d.metadata.fromCache,
        hasPendingWrites: d.metadata.hasPendingWrites,
      }));
      const state: SyncState = !navigator.onLine
        ? 'offline'
        : snapshot.metadata.hasPendingWrites
          ? 'saving'
          : 'saved';
      onData(items, state);
    },
    (error) => {
      console.warn('Firestore messages listener warning:', path, error?.code || error?.message);
      onError(error);
    }
  );
}

export async function createConversation(
  uid: string,
  conversationId: string,
  title: string
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  const cleanTitle = title.trim().slice(0, 160) || 'New Conversation';
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      ownerId: uid,
      title: cleanTitle,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessageAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameConversation(
  uid: string,
  conversationId: string,
  title: string
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  const cleanTitle = title.trim().slice(0, 160);
  if (!cleanTitle) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveMessageIdempotent(
  uid: string,
  conversationId: string,
  messageId: string,
  payload: {
    role: 'user' | 'assistant';
    content: string;
    style: AiStyle;
    attachmentNames?: string[];
  }
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}/messages/${messageId}`;
  const safeContent = payload.content.slice(0, 50000);
  const safeAttachments =
    payload.attachmentNames && payload.attachmentNames.length > 0
      ? payload.attachmentNames
          .slice(0, 4)
          .map((n) => n.trim().slice(0, 160))
          .filter(Boolean)
      : undefined;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'conversations', conversationId, 'messages', messageId), {
      ownerId: uid,
      conversationId,
      role: payload.role,
      content: safeContent,
      style: payload.style,
      ...(safeAttachments && safeAttachments.length > 0
        ? { attachmentNames: safeAttachments }
        : {}),
      timestamp: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'conversations', conversationId), {
      updatedAt: serverTimestamp(),
      lastMessageAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteConversationCascade(
  uid: string,
  conversationId: string
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    const msgQuery = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid)
    );
    const msgsSnap = await getDocs(msgQuery);
    const batch = writeBatch(db);
    msgsSnap.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'conversations', conversationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllConversations(uid: string): Promise<void> {
  const path = `users/${uid}/conversations`;
  try {
    const convQuery = query(
      collection(db, 'users', uid, 'conversations'),
      where('ownerId', '==', uid)
    );
    const convSnap = await getDocs(convQuery);
    for (const convDoc of convSnap.docs) {
      await deleteConversationCascade(uid, convDoc.id);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function exportUserDataFromFirestore(uid: string) {
  const userSnap = await getDoc(doc(db, 'users', uid));
  const convSnap = await getDocs(
    query(collection(db, 'users', uid, 'conversations'), where('ownerId', '==', uid))
  );

  const conversations = [];
  for (const conv of convSnap.docs) {
    const msgSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'conversations', conv.id, 'messages'),
        where('ownerId', '==', uid),
        orderBy('timestamp', 'asc')
      )
    );
    conversations.push({
      id: conv.id,
      ...conv.data(),
      messages: msgSnap.docs.map((m) => ({ id: m.id, ...m.data() })),
    });
  }

  return {
    exportedAt: new Date().toISOString(),
    uid,
    account: userSnap.exists() ? userSnap.data() : null,
    conversations,
  };
}

export async function deleteUserAccountCascade(user: User): Promise<void> {
  const uid = user.uid;
  await deleteAllConversations(uid);

  const settingsSnap = await getDocs(
    query(collection(db, 'users', uid, 'settings'), where('ownerId', '==', uid))
  );

  const batch = writeBatch(db);
  settingsSnap.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'users', uid));
  await batch.commit();

  await deleteUser(user);
}

export async function checkIsAdminInFirestore(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email === 'joniousali@gmail.com') return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function watchCloudSync(onSynced: () => void) {
  return onSnapshotsInSync(db, onSynced);
}
