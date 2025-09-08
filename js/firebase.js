// Import Firebase SDK modules
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.6.10/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/9.6.10/firebase-analytics.js";
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/9.6.10/firebase-auth.js";
import { 
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  onSnapshot // ✅ Ensure `onSnapshot` is imported only once
} from "https://www.gstatic.com/firebasejs/9.6.10/firebase-firestore.js";
import { 
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/9.6.10/firebase-storage.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDxHeC35nPPesvcmhMOfTTliGFMYKa0hjo",
  authDomain: "zaolink-7cb95.firebaseapp.com",
  projectId: "zaolink-7cb95",
  storageBucket: "zaolink-7cb95.firebasestorage.app",
  messagingSenderId: "80015718451",
  appId: "1:80015718451:web:9d670799fac6d12034cb46",
  measurementId: "G-ZMXG0S4QMN"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);  // ✅ Correctly initialize auth
const db = getFirestore(app);
const storage = getStorage(app);

// ✅ Correct Export Statement (No Duplicates)
export { 
  app, 
  analytics, 
  auth, 
  db, 
  storage,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut,
  collection,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  ref,
  uploadBytes,
  getDownloadURL,
  onSnapshot // ✅ Ensure `onSnapshot` is included
};
