// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyApvbzh8ADzbdZt9M3Nkxp5sKvIf7VDfUc",
  authDomain: "mrmohamed-arabic.firebaseapp.com",
  projectId: "mrmohamed-arabic",
  storageBucket: "mrmohamed-arabic.firebasestorage.app",
  messagingSenderId: "214746382359",
  appId: "1:214746382359:web:e33d8d79f8d58327859c52",
  measurementId: "G-GMM3FSH7CW"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const analytics = firebase.analytics();

// Initialize Firestore
const db = firebase.firestore();

// Make db globally available for modules
window.db = db;
