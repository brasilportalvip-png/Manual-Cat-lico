import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAOdKW63xzlAv4dAflrIclSlswWNMnXkgk",
  authDomain: "manual-catolico-irmao-teofilo.firebaseapp.com",
  projectId: "manual-catolico-irmao-teofilo",
  storageBucket: "manual-catolico-irmao-teofilo.firebasestorage.app",
  messagingSenderId: "1032155770738",
  appId: "1:1032155770738:web:75dbf58dec36414c10b7eb",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);