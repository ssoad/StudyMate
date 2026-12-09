import { supabase } from './supabase';

/**
 * Google sign-in through Firebase Authentication. Firebase only proves the Google
 * account; the StudyMate server checks the Firebase ID token and starts a normal
 * StudyMate session (see grant_type=id_token in server.js).
 * These config values are public by design; they are not secrets.
 */
const firebaseConfig = {
  apiKey: 'AIzaSyCjtE0DeeCIRd8a5hiRcYkSO0Pl5OfmfVI',
  authDomain: 'niyognest.firebaseapp.com',
  projectId: 'niyognest',
  appId: '1:134528739418:web:294880638cfa98d9d2d063',
};

const FRIENDLY: Record<string, string> = {
  'auth/popup-closed-by-user': '',
  'auth/cancelled-popup-request': '',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'Google sign-in is not enabled for this address yet.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
};

/** Returns null on success, '' if the user closed the window, or an error message. */
export async function signInWithGoogle(): Promise<string | null> {
  try {
    // Loaded on demand so the Firebase SDK isn't in every page's bundle.
    const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup, signOut }] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
    ]);
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();
    // StudyMate keeps its own session; Firebase's isn't needed after this.
    await signOut(auth).catch(() => {});

    const { error } = await supabase!.auth.signInWithIdToken({ provider: 'google', token: idToken });
    return error ? error.message || 'Google sign-in failed' : null;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code in FRIENDLY) return FRIENDLY[code];
    return (err as Error)?.message || 'Google sign-in failed';
  }
}
