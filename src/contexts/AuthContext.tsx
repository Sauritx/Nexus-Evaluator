import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { getUserProfile, saveUserProfile } from '../lib/firestoreService';
import type { UserProfile } from '../shared/types';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  updateUserProfile: (patch: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateThemePreference: (pref: UserProfile['themePreference']) => void;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const { setThemePreference, themePreference } = useTheme();

  const themePrefRef = React.useRef(themePreference);
  themePrefRef.current = themePreference;

  const inFlightProfileLoads = React.useRef<Map<string, Promise<void>>>(new Map());

  const ensureProfileLoaded = useCallback(
    async (firebaseUser: User) => {
      if (!firebaseUser.emailVerified) {
        setProfile(null);
        return;
      }

      const existingPromise = inFlightProfileLoads.current.get(firebaseUser.uid);
      if (existingPromise) {
        await existingPromise;
        return;
      }

      const task = (async () => {
        try {
          const existing = await getUserProfile(firebaseUser.uid);
          if (existing) {
            setProfile(existing);
            let hasLocalChoice = false;
            try {
              const localTheme = localStorage.getItem('nexus-theme');
              hasLocalChoice = localTheme === 'light' || localTheme === 'dark' || localTheme === 'system';
            } catch {
              hasLocalChoice = false;
            }
            if (!hasLocalChoice && existing.themePreference) {
              setThemePreference(existing.themePreference);
            }
          } else {
            const initialProfile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
              displayName:
                firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Educator',
              role: 'teacher',
              defaultBoard: 'CBSE',
              defaultClass: 'Class 10',
              themePreference: themePrefRef.current,
            };
            await saveUserProfile(
              firebaseUser.uid,
              initialProfile,
              firebaseUser.email || 'user@nexusevaluator.app',
              true
            );
            setProfile({ uid: firebaseUser.uid, ...initialProfile });
          }
        } catch (err) {
          console.error('Failed to load user profile:', err);
        } finally {
          inFlightProfileLoads.current.delete(firebaseUser.uid);
        }
      })();

      inFlightProfileLoads.current.set(firebaseUser.uid, task);
      await task;
    },
    [setThemePreference]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await ensureProfileLoaded(nextUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [ensureProfileLoaded]);

  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    await ensureProfileLoaded(cred.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await ensureProfileLoaded(cred.user);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    await sendEmailVerification(cred.user);
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('No active user session.');
    await sendEmailVerification(auth.currentUser);
  };

  const refreshVerificationStatus = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const refreshed = auth.currentUser;
    setUser({ ...refreshed } as User);
    if (refreshed.emailVerified) {
      await ensureProfileLoaded(refreshed);
      return true;
    }
    return false;
  };

  const updateUserProfile = async (
    patch: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await saveUserProfile(
      auth.currentUser.uid,
      patch,
      auth.currentUser.email || 'user@nexusevaluator.app',
      !profile
    );
    setProfile({ uid: auth.currentUser.uid, ...patch });
    setThemePreference(patch.themePreference);
  };

  const updateThemePreference = useCallback(
    (pref: UserProfile['themePreference']) => {
      setThemePreference(pref);
      if (auth.currentUser && profile) {
        const nextProfile = {
          displayName: profile.displayName,
          role: profile.role,
          defaultBoard: profile.defaultBoard,
          defaultClass: profile.defaultClass,
          themePreference: pref,
        };
        setProfile({ ...profile, themePreference: pref });
        void saveUserProfile(
          auth.currentUser.uid,
          nextProfile,
          auth.currentUser.email || 'user@nexusevaluator.app',
          false
        ).catch(() => {});
      }
    },
    [profile, setThemePreference]
  );

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) throw new Error('Authentication required.');
    return auth.currentUser.getIdToken();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerificationStatus,
        updateUserProfile,
        updateThemePreference,
        logout,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
