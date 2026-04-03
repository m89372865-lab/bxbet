import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  id: string;
  phone: string;
  balance: number;
  inviteCode: string;
  referredBy?: string;
  isBlocked: boolean;
}

interface AuthContextType {
  user: User | null;
  isAdmin: boolean;
  login: (phone: string, password: string) => boolean;
  register: (phone: string, password: string, inviteCode: string) => boolean;
  logout: () => void;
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

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('bxbet_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (user) localStorage.setItem('bxbet_user', JSON.stringify(user));
    else localStorage.removeItem('bxbet_user');
  }, [user]);

  const login = (phone: string, password: string) => {
    const users = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
    const found = users.find((u: any) => u.phone === phone && u.password === password);
    if (found) {
      if (found.isBlocked) return false;
      setUser({ id: found.id, phone: found.phone, balance: found.balance, inviteCode: found.inviteCode, referredBy: found.referredBy, isBlocked: false });
      return true;
    }
    return false;
  };

  const register = (phone: string, password: string, inviteCode: string) => {
    const users = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
    if (users.find((u: any) => u.phone === phone)) return false;
    const newUser = {
      id: crypto.randomUUID(),
      phone,
      password,
      balance: 0,
      inviteCode: generateInviteCode(),
      referredBy: inviteCode,
      isBlocked: false,
    };
    users.push(newUser);
    localStorage.setItem('bxbet_users', JSON.stringify(users));

    // Log registration for anti-fraud (simulate IP via fingerprint)
    const logs = JSON.parse(localStorage.getItem('bxbet_registration_logs') || '[]');
    const fakeIp = `192.168.${Math.floor(Math.random() * 5)}.${Math.floor(Math.random() * 255)}`;
    logs.push({ phone, ip: fakeIp, timestamp: Date.now() });
    localStorage.setItem('bxbet_registration_logs', JSON.stringify(logs));

    setUser({ id: newUser.id, phone, balance: 0, inviteCode: newUser.inviteCode, referredBy: inviteCode, isBlocked: false });
    return true;
  };

  const logout = () => { setUser(null); setIsAdmin(false); };

  const updateBalance = (amount: number) => {
    if (!user) return;
    const updated = { ...user, balance: user.balance + amount };
    setUser(updated);
    const users = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
    const idx = users.findIndex((u: any) => u.id === user.id);
    if (idx >= 0) { users[idx].balance = updated.balance; localStorage.setItem('bxbet_users', JSON.stringify(users)); }
  };

  const unlockAdmin = (code: string) => {
    if (code === 'ArHaM3557') { setIsAdmin(true); return true; }
    return false;
  };

  return (
    <AuthContext.Provider value={{ user, isAdmin, login, register, logout, updateBalance, unlockAdmin }}>
      {children}
    </AuthContext.Provider>
  );
};
