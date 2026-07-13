import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import {
  getFirestore,
  type Firestore,
} from "firebase-admin/firestore";

let firestoreInstance: Firestore | null = null;
let authInstance: Auth | null = null;

function initializeFirebaseAdmin(): void {
  if (firestoreInstance && authInstance) {
    return;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin não configurado. Verifique FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY."
    );
  }

  const firebaseApp =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        });

  firestoreInstance = getFirestore(firebaseApp);
  authInstance = getAuth(firebaseApp);
}

export function getAdminDb(): Firestore {
  initializeFirebaseAdmin();
  return firestoreInstance!;
}

export function getAdminAuth(): Auth {
  initializeFirebaseAdmin();
  return authInstance!;
}