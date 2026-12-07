import { auth, getOptionalAppCheckToken } from '../lib/firebase';

export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const user = auth.currentUser;
  if (user) {
    const idToken = await user.getIdToken();
    headers.set('Authorization', `Bearer ${idToken}`);
  }

  const appCheckToken = await getOptionalAppCheckToken();
  if (appCheckToken) {
    headers.set('X-Firebase-AppCheck', appCheckToken);
  }

  return fetch(path, {
    ...init,
    headers,
  });
}
