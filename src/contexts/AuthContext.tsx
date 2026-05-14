import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { auth } from '@/lib/firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  createUserProfile,
  getUserProfile,
  updateUserBalance as fbUpdateBalance, // এই নামেই ইম্পোর্ট থাকবে
  onUserProfile,
  addRegistrationLog,
} from '@/lib/firebaseService';

interface User {
  id: string;
  phone: string;
  balance: number;
  turnoverRequired: number;
  inviteCode: string;
  referredBy?: string;
  isBlocked: boolean;
}

interface AuthContextType {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  isAdmin: boolean;
  loading: boolean;
  login: (phone: string, password: string) => Promise<boolean>;
  register: (phone: string, password: string, inviteCode: string) => Promise<boolean>;
  loginWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
  updateBalance: (amount: number) => void;
  unlockAdmin: (code: string) => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

const generateInviteCode = () => 'BX' + Math.random().toString(36).substring(2, 8).toUpperCase();

// Convert phone to a fake email for Firebase Auth (phone-as-email pattern)
const phoneToEmail = (phone: string) => `${phone.replace(/[^0-9]/g, '')}@bxbet.app`;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  // Listen for auth state changes
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          setFirebaseUser(fbUser);
          const profile = await getUserProfile(fbUser.uid);
          if (profile) {
            setUser({
              id: profile.id,
              phone: profile.phone || '',
              balance: profile.balance || 0,
              turnoverRequired: profile.turnoverRequired || 0,
              inviteCode: profile.inviteCode || '',
              referredBy: profile.referredBy,
              isBlocked: profile.isBlocked || false,
            });
          }
        } else {
          setFirebaseUser(null);
          setUser(null);
          setIsAdmin(false);
        }
      } catch (err) {
        console.error('Auth state error:', err);
        setFirebaseUser(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubAuth();
  }, []);

  // Real-time balance listener
  useEffect(() => {
    if (!firebaseUser) return;
    const unsub = onUserProfile(firebaseUser.uid, (profile) => {
      if (profile) {
        setUser(prev => prev ? {
          ...prev,
          balance: profile.balance || 0,
          turnoverRequired: profile.turnoverRequired || 0,
          isBlocked: profile.isBlocked || false,
        } : null);
      }
    });
    return () => unsub();
  }, [firebaseUser]);

  const login = async (phone: string, password: string): Promise<boolean> => {
    try {
      const email = phoneToEmail(phone);
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const profile = await getUserProfile(cred.user.uid);
      if (profile?.isBlocked) {
        await signOut(auth);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const register = async (phone: string, password: string, inviteCode: string): Promise<boolean> => {
    try {
      const email = phoneToEmail(phone);
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await createUserProfile(cred.user.uid, {
        phone,
        balance: 0,
        turnoverRequired: 0,
        inviteCode: generateInviteCode(),
        referredBy: inviteCode,
        isBlocked: false,
      });
      await addRegistrationLog(phone);
      return true;
    } catch {
      return false;
    }
  };

  const loginWithGoogle = async (): Promise<boolean> => {
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      const existing = await getUserProfile(cred.user.uid);
      if (!existing) {
        await createUserProfile(cred.user.uid, {
          phone: cred.user.email || '',
          balance: 0,
        turnoverRequired: 0,
          inviteCode: generateInviteCode(),
          referredBy: '',
          isBlocked: false,
        });
      }
      return true;
    } catch {
      return false;
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setIsAdmin(false);
  };

  const updateBalance = (amount: number) => {
    if (!firebaseUser) return;
    fbUpdateBalance(firebaseUser.uid, amount);
  };

  const unlockAdmin = (code: string) => {
    if (code === 'ArHaM3557') { setIsAdmin(true); return true; }
    return false;
  };

  return (
    <AuthContext.Provider value={{ user, firebaseUser, isAdmin, loading, login, register, loginWithGoogle, logout, updateBalance, unlockAdmin }}>
      {children}
    </AuthContext.Provider>
  );
};
  
