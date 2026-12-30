import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  HelpCircle,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { LogoMark } from './LogoMark.tsx';
import type { AlbumItem } from '../../types/index.ts';
import { cn } from '../../lib/utils.ts';

interface TopBarProps {
  albums: AlbumItem[];
  folderWatching?: boolean;
  onSubmitSearch: (q: string) => void;
  onSaveTheme: (next: 'light' | 'dark') => void;
}

const SUGGESTION_PROMPTS = [
  'mountains',
  'beach sunset',
  'dog',
  'lanterns at night',
  'coffee',
  'forest trail',
];

export const TopBar: React.FC<TopBarProps> = ({
  albums,
  folderWatching = false,
  onSubmitSearch,
  onSaveTheme,
}) => {
  const { user, profile, settings, handleSignIn, handleSignOut } = useAuth();
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const setUploadOpen = useAppStore((s) => s.setUploadOpen);
  const setGoogleSyncOpen = useAppStore((s) => s.setGoogleSyncOpen);
  const setAutoSyncOpen = useAppStore((s) => s.setAutoSyncOpen);
  const setHelpOpen = useAppStore((s) => s.setHelpOpen);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const theme = useAppStore((s) => s.theme);

  const [focused, setFocused] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const profileWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
      if (profileWrapRef.current && !profileWrapRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const recent = settings?.recentSearches ?? [];

  const handleSelectSuggestion = (value: string) => {
    setSearchQuery(value);
    setFocused(false);
    onSubmitSearch(value);
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-background/95 backdrop-blur border-b border-border px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-6">
      {/* Left: Brand + Sidebar toggle */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open menu"
          className="lg:hidden h-9 w-9 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex h-9 w-9 rounded-lg items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-[18px] w-[18px]" />
          ) : (
            <PanelLeftClose className="h-[18px] w-[18px]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveNav('photos');
            setSearchQuery('');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg pr-1"
        >
          <LogoMark />
          <span className="font-display text-[17px] font-semibold tracking-tight text-foreground hidden sm:inline">
            Lumina Photos
          </span>
        </button>
      </div>

      {/* Center: Spacious Search Bar */}
      <div ref={searchWrapRef} className="flex-1 max-w-2xl relative min-w-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFocused(false);
            onSubmitSearch(searchQuery);
          }}
          className={cn(
            'flex items-center gap-2.5 h-10 sm:h-11 px-3.5 rounded-full transition-colors border',
            focused
              ? 'bg-elevated border-primary/40 shadow-sm'
              : 'bg-surface border-transparent hover:bg-surface-hover'
          )}
        >
          <Search className="h-4 w-4 text-muted shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setFocused(true)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search photos, places, dogs, mountains..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-subtle focus:outline-none min-w-0"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onSubmitSearch('');
              }}
              aria-label="Clear search"
              className="h-6 w-6 rounded-full flex items-center justify-center text-muted hover:text-foreground hover:bg-border/60 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>

        {focused && (
          <div className="absolute left-0 right-0 top-[calc(100%+8px)] rounded-2xl border border-border bg-elevated shadow-xl p-3 z-50 space-y-3">
            {recent.length > 0 && (
              <div>
                <p className="px-2.5 text-[11px] font-medium text-subtle mb-1">Recent searches</p>
                <div className="flex flex-wrap gap-1.5 px-1">
                  {recent.slice(0, 6).map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleSelectSuggestion(term)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-surface text-foreground hover:bg-surface-hover transition-colors whitespace-nowrap"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="px-2.5 text-[11px] font-medium text-subtle mb-1">Try searching for</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                {SUGGESTION_PROMPTS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleSelectSuggestion(item)}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-muted hover:text-foreground hover:bg-surface-hover transition-colors text-left truncate"
                  >
                    <Search className="h-3 w-3 shrink-0 opacity-60" />
                    <span className="truncate">{item}</span>
                  </button>
                ))}
              </div>
            </div>

            {albums.length > 0 && (
              <div className="border-t border-border pt-2.5">
                <p className="px-2.5 text-[11px] font-medium text-subtle mb-1">Albums</p>
                <div className="flex flex-wrap gap-1 px-1">
                  {albums.slice(0, 4).map((album) => (
                    <button
                      key={album.id}
                      type="button"
                      onClick={() => handleSelectSuggestion(album.title)}
                      className="px-2.5 py-1.5 rounded-lg text-xs text-primary hover:bg-primary-soft transition-colors whitespace-nowrap"
                    >
                      {album.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setAutoSyncOpen(true)}
          aria-label="Capture and auto-sync new photos"
          title={folderWatching ? 'Auto-sync active — manage capture & folder watch' : 'Capture & auto-sync new photos'}
          className={cn(
            'inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0',
            folderWatching
              ? 'border-success/50 bg-success/10 text-success hover:bg-success/15'
              : 'border-border text-foreground hover:bg-surface-hover'
          )}
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span className="hidden xl:inline">{folderWatching ? 'Syncing' : 'Capture'}</span>
        </button>

        <button
          type="button"
          onClick={() => setGoogleSyncOpen(true)}
          aria-label="Sync with Google Photos"
          title="Sync with Google Photos"
          className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border border-border text-foreground text-sm font-medium hover:bg-surface-hover transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline">Sync</span>
        </button>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 h-9 px-3 sm:px-4 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span className="hidden md:inline">Upload</span>
        </button>

        <button
          type="button"
          onClick={() => onSaveTheme(isDark ? 'light' : 'dark')}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="h-9 w-9 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors shrink-0"
        >
          {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </button>

        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          aria-label="Keyboard shortcuts and help"
          className="hidden sm:flex h-9 w-9 rounded-lg items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors shrink-0"
        >
          <HelpCircle className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          aria-label="Settings"
          className="hidden sm:flex h-9 w-9 rounded-lg items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors shrink-0"
        >
          <Settings className="h-[18px] w-[18px]" />
        </button>

        <div ref={profileWrapRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-label="Account menu"
            className="h-9 w-9 rounded-full overflow-hidden border border-border bg-primary-soft text-primary flex items-center justify-center font-display text-sm font-semibold hover:ring-2 hover:ring-primary/30 transition-all shrink-0"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={profile?.displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span>
                {(profile?.displayName || user?.email || 'G').slice(0, 1).toUpperCase()}
              </span>
            )}
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] w-64 rounded-2xl border border-border bg-elevated shadow-xl p-2 z-50">
              {user ? (
                <>
                  <div className="px-3 py-2.5 border-b border-border mb-1">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {profile?.displayName || user.displayName}
                    </p>
                    <p className="text-xs text-muted truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveNav('storage');
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-sm text-foreground hover:bg-surface-hover transition-colors"
                  >
                    Manage storage
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveNav('settings');
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-sm text-foreground hover:bg-surface-hover transition-colors"
                  >
                    Preferences & privacy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      handleSignOut();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-danger hover:bg-danger/10 transition-colors mt-1"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <div className="px-3 py-2.5 border-b border-border mb-1">
                    <p className="text-sm font-semibold text-foreground">Sample preview</p>
                    <p className="text-xs text-muted">
                      Sign in with Google to save uploads, albums, and share links.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      handleSignIn();
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors mt-1"
                  >
                    <LogIn className="h-4 w-4" />
                    Sign in with Google
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
