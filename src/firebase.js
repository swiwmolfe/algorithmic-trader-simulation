import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// ============================================
// REPLACE THESE WITH YOUR FIREBASE PROJECT CONFIG
// Go to Firebase Console > Project Settings > General > Your apps > Web app
// ============================================
const firebaseConfig = {
  apiKey: "AIzaSyBakqFzgYOy-fkGr2eVgOcdlmAUg1zf7kc",
  authDomain: "algo-trader-sim.firebaseapp.com",
  projectId: "algo-trader-sim",
  storageBucket: "algo-trader-sim.firebasestorage.app",
  messagingSenderId: "989244832945",
  appId: "1:989244832945:web:0a941805564a16c02f3690"
};

// Instructor emails - add your email and any TAs
export const INSTRUCTOR_EMAILS = [
  "b.wolfe@northeastern.edu",
  // add TA emails here
];

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);
