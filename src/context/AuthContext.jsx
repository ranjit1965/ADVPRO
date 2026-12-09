import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api
      .getCurrentUser()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  // One login per user: when this account signs in on another device, this one is signed out. The server
  // refuses the old token (401); http.js then fires "der:signed-out". A check every minute notices it even
  // when nothing is clicked.
  useEffect(() => {
    const out = () => setUser(null);
    window.addEventListener('der:signed-out', out);
    return () => window.removeEventListener('der:signed-out', out);
  }, []);
  useEffect(() => {
    if (!user) return undefined;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') api.getCurrentUser().catch(() => {});
    }, 60000);
    return () => clearInterval(t);
  }, [user]);

  const login = useCallback(async (userId, password) => {
    const u = await api.login(userId, password);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  // Saves the Settings preferences on the user's record in MongoDB.
  const savePreferences = useCallback(async (prefs) => {
    const saved = await api.savePreferences(prefs);
    setUser((u) => (u ? { ...u, preferences: saved } : u));
    return saved;
  }, []);

  // v104: CEO & MD edits their own profile; the signed-in user is replaced by the saved one.
  const saveProfile = useCallback(async (body) => {
    const u = await api.saveMyProfile(body);
    setUser((cur) => (cur ? { ...cur, ...u } : u));
    return u;
  }, []);

  const value = useMemo(() => ({ user, checking, login, logout, savePreferences, saveProfile }), [user, checking, login, logout, savePreferences, saveProfile]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
