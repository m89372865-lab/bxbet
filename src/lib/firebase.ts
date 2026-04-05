import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyAGbiFAkYOl8K__nWdEd0uFN-J2kTMC14k",
  authDomain: "gen-lang-client-0926369965.firebaseapp.com",
  projectId: "gen-lang-client-0926369965",
  storageBucket: "gen-lang-client-0926369965.firebasestorage.app",
  messagingSenderId: "148283374882",
  appId: "1:148283374882:web:00eddfec3e27bfe270797b",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export default app;
