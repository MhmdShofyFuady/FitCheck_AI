import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import {
  clearActiveLocalAccount,
  getActiveLocalAccount,
  StoredLocalAccount,
  syncLocalDataToSupabase,
  toSupabaseUserShape,
} from '../lib/localAccountStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isDemo: boolean;
  isLocalAccount: boolean;
  enterDemoMode: (email?: string) => void;
  signInWithLocalAccount: (account: StoredLocalAccount) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  loading: true,
  isDemo: false,
  isLocalAccount: false,
  enterDemoMode: () => {},
  signInWithLocalAccount: () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [localUser, setLocalUser] = useState<User | null>(null);
  const [demoUser, setDemoUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      const savedLocal = await getActiveLocalAccount();
      if (mounted && savedLocal) {
        setLocalUser(toSupabaseUserShape(savedLocal));
      }

      if (isSupabaseConfigured) {
        try {
          const { data } = await supabase.auth.getSession();
          if (mounted && data.session) {
            setSession(data.session);
          }
        } catch {
          // Server Supabase offline / project sedang di-pause; tetap gunakan sesi lokal bila ada
        }
      }

      if (mounted) {
        setLoading(false);
      }
    };

    bootstrap();

    if (!isSupabaseConfigured) {
      return () => {
        mounted = false;
      };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session?.user) {
      syncLocalDataToSupabase(session.user).catch(() => {});
    }
  }, [session?.user]);

  const enterDemoMode = (email = 'demo@fitcheck.ai') => {
    setLocalUser(null);
    setDemoUser({
      id: '00000000-0000-0000-0000-000000000000',
      email,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    } as User);
  };

  const signInWithLocalAccount = (account: StoredLocalAccount) => {
    setDemoUser(null);
    setLocalUser(toSupabaseUserShape(account));
  };

  const signOut = async () => {
    setDemoUser(null);
    setLocalUser(null);
    await clearActiveLocalAccount();
    if (isSupabaseConfigured) {
      await supabase.auth.signOut().catch(() => {});
    }
  };

  const activeUser = session?.user ?? localUser ?? demoUser;

  return (
    <AuthContext.Provider
      value={{
        session,
        user: activeUser,
        loading,
        isDemo: Boolean(!session && !localUser && demoUser),
        isLocalAccount: Boolean(!session && localUser),
        enterDemoMode,
        signInWithLocalAccount,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
