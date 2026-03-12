import { createContext, useContext, useState, useEffect } from 'react';
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, googleProvider, db, INSTRUCTOR_EMAILS } from './firebase.js';

const AuthContext = createContext(null);

export function useAuth() { return useContext(AuthContext); }

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        // Load or create profile
        const ref = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          setProfile(snap.data());
        } else {
          const newProfile = {
            email: firebaseUser.email,
            displayName: firebaseUser.displayName,
            isInstructor: INSTRUCTOR_EMAILS.includes(firebaseUser.email),
            teamId: null,
            playerRole: null,
            createdAt: new Date().toISOString(),
          };
          await setDoc(ref, newProfile);
          setProfile(newProfile);
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });
  }, []);

  const login = () => signInWithPopup(auth, googleProvider);
  const logout = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, logout, setProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function LoginScreen() {
  const { login } = useAuth();
  const [err, setErr] = useState("");

  const handleLogin = async () => {
    try { await login(); }
    catch (e) { setErr(e.message); }
  };

  return (
    <div style={{minHeight:"100vh",background:"linear-gradient(145deg,#0c1220 0%,#162032 40%,#1a2842 100%)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"system-ui,sans-serif"}}>
      <div style={{textAlign:"center",padding:40}}>
        <div style={{width:56,height:56,borderRadius:14,background:"linear-gradient(135deg,#2563eb,#7c3aed)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:28,fontWeight:700,color:"#fff",margin:"0 auto 16px"}}>λ</div>
        <h1 style={{color:"#e2e8f0",fontSize:22,fontWeight:700,margin:"0 0 4px"}}>Algorithmic Trader Simulation</h1>
        <p style={{color:"#64748b",fontSize:12,margin:"0 0 32px"}}>FINA 4983 · Market Microstructure</p>
        <button onClick={handleLogin} style={{
          padding:"14px 32px",borderRadius:10,border:"none",cursor:"pointer",
          background:"linear-gradient(135deg,#2563eb,#3b82f6)",color:"#fff",
          fontSize:15,fontWeight:600,display:"flex",alignItems:"center",gap:10,margin:"0 auto",
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#fff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#fff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 001 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"/><path fill="#fff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
          Sign in with Google
        </button>
        {err && <p style={{color:"#f87171",fontSize:11,marginTop:12}}>{err}</p>}
        <p style={{color:"#475569",fontSize:10,marginTop:24}}>Use your Northeastern University email</p>
      </div>
    </div>
  );
}
