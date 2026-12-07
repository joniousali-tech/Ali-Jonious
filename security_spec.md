# HEPORANAZI Firestore Security Specification

## Data Invariants
1. Every document under `/users/{uid}` is strictly isolated to `request.auth.uid == uid` with `email_verified == true` for writes.
2. Administrators (`isAdmin()`) are explicitly denied access to `/users/{uid}`, `/users/{uid}/conversations`, `/users/{uid}/conversations/*/messages`, `/users/{uid}/bookmarks`, and `/users/{uid}/settings`.
3. A `ChatMessage` cannot be created unless its parent `Conversation` document exists (Master Gate) and `ownerId == uid` and `conversationId` matches the path variable.
4. Timestamps (`createdAt`, `updatedAt`, `lastMessageAt`, `timestamp`, `savedAt`, `grantedAt`) must equal `request.time` on creation/update; `createdAt` and `timestamp` are immutable.
5. Regular users cannot self-assign admin roles in `/admins/{uid}` or inject extra shadow fields into any document.

## The Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-account profile read**: User B (`uid: userB`) calls `get(/users/userA)` -> DENIED.
2. **Cross-account conversation list/read**: User B calls `get(/users/userA/conversations/c1)` -> DENIED.
3. **Cross-account message write**: User B creates `/users/userA/conversations/c1/messages/m1` -> DENIED.
4. **Admin snooping on private chat**: Admin (`email_verified: true`, in `/admins`) calls `get(/users/userA/conversations/c1/messages/m1)` -> DENIED.
5. **Unverified email spoofing admin**: User with `email: 'joniousali@gmail.com'` and `email_verified: false` writes `/newsProviders/p1` -> DENIED.
6. **Self-assigned admin escalation**: User A creates `/admins/userA` -> DENIED.
7. **Shadow field injection on user profile**: User A creates `/users/userA` with extra `{ isAdmin: true }` -> DENIED.
8. **OwnerId spoofing in conversation**: User A creates `/users/userA/conversations/c1` with `ownerId: 'userB'` -> DENIED.
9. **Orphaned message without parent conversation**: User A creates `/users/userA/conversations/nonexistent/messages/m1` -> DENIED.
10. **Immutable createdAt tampering**: User A updates `/users/userA/conversations/c1` changing `createdAt` -> DENIED.
11. **Oversized message payload (Denial of Wallet)**: User A creates message with `content` > 50,000 chars -> DENIED.
12. **Audit log tampering**: Admin attempts to `update` or `delete` `/adminAuditLogs/log1` -> DENIED.
