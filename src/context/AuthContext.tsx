import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { ensureUserProfileAndSeed } from '../lib/firestoreApi.ts';
import { useAppStore } from '../store/useAppStore.ts';
import type { UserProfile, UserSettings } from '../types/index.ts';
import { toast } from 'sonner';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  settings: UserSettings | null;
  authReady: boolean;
  signingIn: boolean;
  handleSignIn: () => Promise<void>;
  handleSignOut: () => Promise<void>;
  setProfileState: (next: UserProfile) => void;
  setSettingsState: (next: UserSettings) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const setTheme = useAppStore((s) => s.setTheme);
  const setDemoMode = useAppStore((s) => s.setDemoMode);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setDemoMode(false);
        try {
          const result = await ensureUserProfileAndSeed(nextUser);
          setProfile(result.profile);
          setSettings(result.settings);
          setTheme(result.settings.theme);
          if (result.justSeeded) {
            toast.success('Sample photo library ready to explore.');
          }
        } catch (err) {
          console.error('Failed to sync profile:', err);
          toast.error('Could not load your account settings.');
        }
      } else {
        setProfile(null);
        setSettings(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [setTheme, setDemoMode]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign-in failed:', err);
      toast.error('Google Sign-In was cancelled or blocked.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await logOut();
      setDemoMode(false);
      toast.success('Signed out.');
    } catch (err) {
      console.error('Sign-out failed:', err);
      toast.error('Unable to sign out right now.');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        settings,
        authReady,
        signingIn,
        handleSignIn,
        handleSignOut,
        setProfileState: setProfile,
        setSettingsState: setSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
