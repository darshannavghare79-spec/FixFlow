import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { DEMO_ACCOUNTS } from '@/lib/constants';
import { getSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { UserProfile, UserRole } from '@/types/database';
import { getErrorMessage } from '@/utils/formatters';

interface AuthContextValue {
  session: Session | null;
  authUser: User | null;
  profile: UserProfile | null;
  organization: UserProfile['organization'] | null;
  isLoading: boolean;
  isConfigured: boolean;
  authError: string | null;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signInWithDemoRole: (role: UserRole) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function fetchUserProfile(userId: string): Promise<UserProfile> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('users')
    .select(
      `
      id,
      organization_id,
      name,
      email,
      role,
      department_title,
      skills,
      created_at,
      organization:organizations (
        id,
        name,
        organization_type,
        recurring_window_days,
        recurring_min_occurrences,
        is_demo,
        created_at
      )
    `
    )
    .eq('id', userId)
    .single();

  if (error || !data) {
    throw new Error(
      error?.message ||
        'Your account is authenticated, but no FixFlow organization profile was found.'
    );
  }

  const org = Array.isArray(data.organization) ? data.organization[0] : data.organization;

  return {
    id: data.id,
    organization_id: data.organization_id,
    name: data.name,
    email: data.email,
    role: data.role as UserRole,
    department_title: data.department_title,
    skills: data.skills ?? [],
    created_at: data.created_at,
    organization: org,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadSessionAndProfile = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession);

    if (!nextSession?.user) {
      setProfile(null);
      setIsLoading(false);
      return;
    }

    try {
      const userProfile = await fetchUserProfile(nextSession.user.id);
      setProfile(userProfile);
      setAuthError(null);
    } catch (err) {
      setProfile(null);
      setAuthError(getErrorMessage(err, 'Unable to load FixFlow user profile.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setAuthError(error.message);
          setIsLoading(false);
          return;
        }
        void loadSessionAndProfile(data.session);
      })
      .catch((err) => {
        if (!isMounted) return;
        setAuthError(getErrorMessage(err));
        setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setIsLoading(true);
      void loadSessionAndProfile(nextSession);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadSessionAndProfile]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const client = getSupabaseClient();
    setAuthError(null);
    setIsLoading(true);

    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setIsLoading(false);
      setAuthError(error.message);
      throw error;
    }

    if (data.session) {
      await loadSessionAndProfile(data.session);
    }
  }, [loadSessionAndProfile]);

  const signInWithDemoRole = useCallback(
    async (role: UserRole) => {
      const preset = DEMO_ACCOUNTS.find((item) => item.role === role);
      if (!preset) {
        throw new Error(`Demo preset not found for role ${role}`);
      }
      const demoPassword = import.meta.env.VITE_DEMO_PASSWORD as string | undefined;
      if (!demoPassword) {
        throw new Error(
          'Demo login password is not configured. Set VITE_DEMO_PASSWORD in your local .env file or sign in using the email & password form.'
        );
      }
      await signInWithPassword(preset.email, demoPassword);
    },
    [signInWithPassword]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    setAuthError(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return;
    const userProfile = await fetchUserProfile(session.user.id);
    setProfile(userProfile);
  }, [session]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      authUser: session?.user ?? null,
      profile,
      organization: profile?.organization ?? null,
      isLoading,
      isConfigured: isSupabaseConfigured,
      authError,
      signInWithPassword,
      signInWithDemoRole,
      signOut,
      refreshProfile,
      clearAuthError,
    }),
    [
      session,
      profile,
      isLoading,
      authError,
      signInWithPassword,
      signInWithDemoRole,
      signOut,
      refreshProfile,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
