import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface AdminLoginContextType {
  isAdminLoggedIn: boolean;
  adminLogin: (username: string, password: string) => boolean;
  adminLogout: () => void;
}

const AdminLoginContext = createContext<AdminLoginContextType | null>(null);

export const useAdminLogin = () => {
  const ctx = useContext(AdminLoginContext);
  if (!ctx) throw new Error('useAdminLogin must be used within AdminLoginProvider');
  return ctx;
};

// Hardcoded admin credentials
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'ArHaM3557';

export const AdminLoginProvider = ({ children }: { children: ReactNode }) => {
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);

  // Check for existing session on mount
  useEffect(() => {
    const sessionToken = sessionStorage.getItem('admin_session');
    if (sessionToken === 'true') {
      setIsAdminLoggedIn(true);
    }
  }, []);

  const adminLogin = (username: string, password: string) => {
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
      sessionStorage.setItem('admin_session', 'true');
      setIsAdminLoggedIn(true);
      return true;
    }
    return false;
  };

  const adminLogout = () => {
    sessionStorage.removeItem('admin_session');
    setIsAdminLoggedIn(false);
  };

  return (
    <AdminLoginContext.Provider value={{ isAdminLoggedIn, adminLogin, adminLogout }}>
      {children}
    </AdminLoginContext.Provider>
  );
};
