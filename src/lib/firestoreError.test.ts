import test from 'node:test';
import assert from 'node:assert/strict';
import { getFirebaseConfigFromEnv } from './firebase';
import {
  buildFirestoreErrorInfo,
  handleFirestoreError,
  OperationType,
} from './firestoreError';

test('getFirebaseConfigFromEnv returns null when required VITE_FIREBASE_* vars are absent', () => {
  assert.equal(getFirebaseConfigFromEnv({}), null);
  assert.equal(
    getFirebaseConfigFromEnv({
      VITE_FIREBASE_API_KEY: 'key',
      VITE_FIREBASE_AUTH_DOMAIN: 'app.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_APP_ID: '1:123:web:abc',
    }),
    null,
  );
});

test('getFirebaseConfigFromEnv parses complete VITE_FIREBASE_* environment variables', () => {
  const cfg = getFirebaseConfigFromEnv({
    VITE_FIREBASE_API_KEY: 'test-api-key',
    VITE_FIREBASE_AUTH_DOMAIN: 'fdc.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: 'fdc-prod',
    VITE_FIREBASE_STORAGE_BUCKET: 'fdc-prod.appspot.com',
    VITE_FIREBASE_MESSAGING_SENDER_ID: '99887766',
    VITE_FIREBASE_APP_ID: '1:99887766:web:xyz',
    VITE_FIREBASE_DATABASE_ID: 'fdc-db',
  });

  assert.deepEqual(cfg, {
    apiKey: 'test-api-key',
    authDomain: 'fdc.firebaseapp.com',
    projectId: 'fdc-prod',
    storageBucket: 'fdc-prod.appspot.com',
    messagingSenderId: '99887766',
    appId: '1:99887766:web:xyz',
    databaseId: 'fdc-db',
  });
});

test('handleFirestoreError throws structured JSON matching FirestoreErrorInfo', () => {
  const mockAuth = {
    currentUser: {
      uid: 'uid-123',
      email: 'donor@campus.edu',
      emailVerified: true,
      isAnonymous: false,
      tenantId: null,
      providerData: [{ providerId: 'google.com', email: 'donor@campus.edu' }],
    },
  } as unknown as Parameters<typeof handleFirestoreError>[3];

  assert.throws(
    () =>
      handleFirestoreError(
        new Error('7 PERMISSION_DENIED: Missing or insufficient permissions.'),
        OperationType.LIST,
        'reservations',
        mockAuth,
      ),
    (err: Error) => {
      const parsed = JSON.parse(err.message);
      assert.equal(parsed.operationType, OperationType.LIST);
      assert.equal(parsed.path, 'reservations');
      assert.match(parsed.error, /Missing or insufficient permissions/);
      assert.equal(parsed.authInfo.userId, 'uid-123');
      assert.equal(parsed.authInfo.emailVerified, true);
      assert.equal(parsed.authInfo.providerInfo[0].providerId, 'google.com');
      return true;
    },
  );
});

test('buildFirestoreErrorInfo safely handles signed-out auth state', () => {
  const info = buildFirestoreErrorInfo('Permission denied', OperationType.GET, 'users/abc', null);
  assert.equal(info.operationType, OperationType.GET);
  assert.equal(info.path, 'users/abc');
  assert.equal(info.authInfo.userId, null);
  assert.deepEqual(info.authInfo.providerInfo, []);
});
