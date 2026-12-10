'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';

import { makePmSession } from './session';

const AuthContext = createContext(null);

export function AuthProvider({
  url,
  publishableKey,
  children
}) {
  const client = useMemo(
    () => makePmSession(url, publishableKey),
    [url, publishableKey]
  );

  const [user, setUser] = useState(null);
  const [busy, setBusy] = useState(true);
  const [initializing, setInitializing] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let live = true;

    client.restore()
      .then(value => {
        if (live) setUser(value);
      })
      .catch(error => {
        if (live) setMessage(error.message);
      })
      .finally(() => {
        if (live) {
          setBusy(false);
          setInitializing(false);
        }
      });

    return () => {
      live = false;
    };
  }, [client]);

  useEffect(() => {
    if (!user?.app_metadata?.pm_team_member) return;

    const timer = setInterval(() => {
      client.team('beat').catch(error => {
        if ([401, 403].includes(error.status)) {
          client.clear();
          setUser(null);
          setMessage(error.message);
        }
      });
    }, 30000);

    return () => clearInterval(timer);
  }, [user, client]);

  async function login(username, password) {
    setBusy(true);
    setMessage('');

    try {
      const value = await client.login(username, password);
      setUser(value);
      return value;
    } catch (error) {
      setMessage(error.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);

    try {
      await fetch('/api/landing-admin', {
        method: 'DELETE'
      }).catch(() => {});

      await client.logout(user);
      setMessage('Anda sudah keluar.');
    } catch {
      setMessage(
        'Sesi lokal ditutup. Konfirmasi logout server belum diterima.'
      );
    } finally {
      client.clear();
      setUser(null);
      setBusy(false);
    }
  }

  return (
    <AuthContext.Provider value={{
      client,
      user,
      setUser,
      busy,
      setBusy,
      initializing,
      message,
      setMessage,
      login,
      logout
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('AuthProvider is missing.');
  }

  return context;
}
