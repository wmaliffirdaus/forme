import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { clearLocalData, db } from '../lib/db';
import { supabase, supabaseRemote } from '../lib/supabase';
import { SyncEngine } from '../lib/sync';
import { startSyncScheduler } from '../lib/syncStatus';

type Phase = 'loading' | 'signed_out' | 'preparing' | 'needs_connection' | 'ready';

interface AuthValue {
  phase: Phase;
  session: Session | null;
  userId: string | null;
  email: string | null;
  /** True after the user opened a password-reset link. */
  recovering: boolean;
  signIn(email: string, password: string): Promise<string | null>;
  /** Returns 'confirm' when the project requires email confirmation. */
  signUp(name: string, email: string, password: string): Promise<{ error: string | null; confirm: boolean }>;
  sendReset(email: string): Promise<string | null>;
  updatePassword(password: string): Promise<string | null>;
  signInWithGoogle(): Promise<string | null>;
  signOut(): Promise<void>;
  retryPrepare(): void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

/** Turns Supabase's messages into short, friendly ones. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link.';
  if (m.includes('already registered')) return 'An account with this email already exists. Try signing in.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'You appear to be offline. Connect and try again.';
  if (m.includes('password should be')) return 'Use at least 8 characters for your password.';
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [recovering, setRecovering] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(s);
      if (!s) setPhase('signed_out');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // When a user is known: make sure local data is theirs, download their
  // data on a new device, then keep syncing in the background.
  useEffect(() => {
    if (!userId || !supabase) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    (async () => {
      setPhase('preparing');
      const owner = (await db.meta.get('owner'))?.value;
      if (owner !== userId) {
        // Another account used this device: never mix their data.
        await clearLocalData();
        await db.meta.put({ key: 'owner', value: userId });
      }
      const synced = (await db.meta.get('last_synced_at'))?.value;
      if (!synced) {
        const result = await new SyncEngine(supabaseRemote(supabase!)).sync();
        if (cancelled) return;
        if (result.error) {
          // Without a first download we cannot tell a new account from an
          // existing one, and guessing could create a duplicate programme.
          setPhase('needs_connection');
          return;
        }
      }
      if (cancelled) return;
      stop = startSyncScheduler(supabaseRemote(supabase!));
      setPhase('ready');
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [userId, attempt]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    return error ? friendly(error.message) : null;
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const { data, error } = await supabase!.auth.signUp({
      email,
      password,
      options: { data: { display_name: name }, emailRedirectTo: window.location.origin }
    });
    if (error) return { error: friendly(error.message), confirm: false };
    return { error: null, confirm: !data.session };
  }, []);

  const sendReset = useCallback(async (email: string) => {
    const { error } = await supabase!.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`
    });
    return error ? friendly(error.message) : null;
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase!.auth.updateUser({ password });
    if (!error) setRecovering(false);
    return error ? friendly(error.message) : null;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const { error } = await supabase!.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
    return error ? friendly(error.message) : null;
  }, []);

  const signOut = useCallback(async () => {
    await supabase!.auth.signOut({ scope: 'local' });
    // Personal data does not stay on a signed-out device.
    await clearLocalData();
    setPhase('signed_out');
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      phase: supabase ? phase : 'signed_out',
      session,
      userId,
      email: session?.user.email ?? null,
      recovering,
      signIn,
      signUp,
      sendReset,
      updatePassword,
      signInWithGoogle,
      signOut,
      retryPrepare: () => setAttempt((n) => n + 1)
    }),
    [phase, session, userId, recovering, signIn, signUp, sendReset, updatePassword, signInWithGoogle, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
