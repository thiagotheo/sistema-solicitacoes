import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyApe8aja7KgXVzEaLf_GJpcbx4g0QFXT8o",
  authDomain: "cejfb-documentos.firebaseapp.com",
  projectId: "cejfb-documentos",
  storageBucket: "cejfb-documentos.appspot.com",
  messagingSenderId: "164770035173",
  appId: "1:164770035173:web:fedb6966ad41f59eb26b0c",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
