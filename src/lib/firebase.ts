import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  databaseId?: string;
}

export function getFirebaseConfigFromEnv(
  env: Record<string, string | undefined> = ((import.meta as { env?: Record<string, string | undefined> }).env ?? {}),
): FirebaseEnvConfig | null {
  const apiKey = (env.VITE_FIREBASE_API_KEY ?? '').trim();
  const authDomain = (env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim();
  const projectId = (env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  const appId = (env.VITE_FIREBASE_APP_ID ?? '').trim();

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  const storageBucket = (env.VITE_FIREBASE_STORAGE_BUCKET ?? '').trim() || undefined;
  const messagingSenderId = (env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim() || undefined;
  const databaseId = (env.VITE_FIREBASE_DATABASE_ID ?? '').trim() || undefined;

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    databaseId,
  };
}

const resolvedConfig = getFirebaseConfigFromEnv();

export let isFirebaseClientConfigured = Boolean(resolvedConfig);

let firebaseApp: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;
let connectionTested = false;

export function ensureFirebaseInitialized(config: FirebaseEnvConfig | null | undefined): boolean {
  if (!config || !config.apiKey || !config.authDomain || !config.projectId || !config.appId) {
    return isFirebaseClientConfigured;
  }

  if (!firebaseApp) {
    firebaseApp =
      getApps().length > 0
        ? getApp()
        : initializeApp({
            apiKey: config.apiKey,
            authDomain: config.authDomain,
            projectId: config.projectId,
            storageBucket: config.storageBucket,
            messagingSenderId: config.messagingSenderId,
            appId: config.appId,
          });
  }

  if (!auth) {
    auth = getAuth(firebaseApp);
  }
  if (!db) {
    db =
      config.databaseId && config.databaseId !== '(default)'
        ? getFirestore(firebaseApp, config.databaseId)
        : getFirestore(firebaseApp);
  }
  if (!googleProvider) {
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
  }

  isFirebaseClientConfigured = true;
  if (typeof window !== 'undefined' && db && !connectionTested) {
    void testFirestoreConnection();
  }
  return true;
}

export async function testFirestoreConnection(): Promise<void> {
  if (!db || connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore client is offline).');
    }
  }
}

if (resolvedConfig) {
  ensureFirebaseInitialized(resolvedConfig);
}

export { firebaseApp, auth, db, googleProvider };
