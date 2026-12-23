/**
 * Authentication Context managing JWT session persistence (sessionStorage by default,
 * localStorage when Remember Me is checked), email/password login, registration, and logout.
 */
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  apiRequest,
  getStoredToken,
  setStoredToken,
  clearStoredToken,
  TOKEN_STORAGE_KEY,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const data = await apiRequest('/api/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      clearStoredToken();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password, remember = false) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(data.token, remember);
    setUser(data.user);
    return data.user;
  };

  const loginWithGoogle = useCallback(async (credential, remember = false) => {
    const data = await apiRequest('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    setStoredToken(data.token, remember);
    setUser(data.user);
    return data;
  }, []);

  const register = async ({ name, email, password, departmentId }) => {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, departmentId }),
    });
    setStoredToken(data.token, false);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    const token = getStoredToken();
    if (token) {
      // Revoke server-side JWT session before clearing local storage
      apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    clearStoredToken();
    setUser(null);
  };

  const updateCurrentUser = (partialUser) => {
    setUser((prev) => (prev ? { ...prev, ...partialUser } : prev));
  };

  const replaceSessionToken = (newToken) => {
    if (!newToken) return;
    const isRemembered = Boolean(localStorage.getItem(TOKEN_STORAGE_KEY));
    setStoredToken(newToken, isRemembered);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
        updateCurrentUser,
        replaceSessionToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
