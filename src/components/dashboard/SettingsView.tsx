import React, { useEffect, useState } from 'react';
import { Camera, LogIn, LogOut, Monitor, Moon, RefreshCw, Sun, Unlink } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useAppStore } from '../../store/useAppStore.ts';
import {
  clearGoogleAccessToken,
  getCachedGoogleAccessToken,
} from '../../lib/firebase.ts';
import { cn, formatBytes } from '../../lib/utils.ts';
import type { ThemePreference, UserSettings } from '../../types/index.ts';
import { toast } from 'sonner';

interface SettingsViewProps {
  usedBytes: number;
  quotaBytes: number;
  watchedFolderName?: string | null;
  onSaveSettings: (partial: Partial<Omit<UserSettings, 'ownerId' | 'updatedAt'>>) => Promise<void>;
  onSaveDisplayName: (name: string) => Promise<void>;
  onOpenGoogleSync: () => void;
  onOpenAutoSync: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  usedBytes,
  quotaBytes,
  watchedFolderName = null,
  onSaveSettings,
  onSaveDisplayName,
  onOpenGoogleSync,
  onOpenAutoSync,
}) => {
  const { user, profile, settings, handleSignIn, handleSignOut } = useAuth();
  const theme = useAppStore((s) => s.theme);
  const googleSyncOpen = useAppStore((s) => s.googleSyncOpen);
  const [nameInput, setNameInput] = useState(profile?.displayName || '');
  const [googlePhotosConnected, setGooglePhotosConnected] = useState(() =>
    Boolean(getCachedGoogleAccessToken())
  );

  useEffect(() => {
    setGooglePhotosConnected(Boolean(getCachedGoogleAccessToken()));
  }, [user, googleSyncOpen]);

  useEffect(() => {
    setNameInput(profile?.displayName || user?.displayName || '');
  }, [profile?.displayName, user?.displayName]);

  const themeOptions: Array<{ id: ThemePreference; label: string; icon: React.ElementType }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  const ToggleRow: React.FC<{
    label: string;
    description: string;
    checked: boolean;
    onChange: (next: boolean) => void;
  }> = ({ label, description, checked, onChange }) => (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer',
          checked ? 'bg-primary' : 'bg-border'
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0'
          )}
        />
      </button>
    </div>
  );

  return (
    <div className="space-y-8 pb-16 max-w-3xl">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-muted">
          Manage your account, appearance, upload preferences, privacy, and notifications.
        </p>
      </div>

      {/* Profile & Account */}
      <section className="rounded-2xl border border-border bg-elevated p-6 space-y-5">
        <h2 className="font-display text-base font-semibold">Profile & Account</h2>
        {user ? (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full overflow-hidden bg-primary-soft text-primary flex items-center justify-center font-display text-xl font-semibold shrink-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={profile?.displayName || 'User'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (profile?.displayName || user.email || 'U').slice(0, 1).toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground truncate">{user.email}</p>
                <p className="text-xs text-muted tabular-nums">
                  {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} storage used
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border text-xs font-medium text-danger hover:bg-danger/10 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </div>

            <form
              className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-border"
              onSubmit={(e) => {
                e.preventDefault();
                onSaveDisplayName(nameInput);
              }}
            >
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={120}
                placeholder="Display name"
                className="flex-1 h-10 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover whitespace-nowrap"
              >
                Save profile
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted">
              You are browsing the sample library preview. Sign in with Google to save preferences and cloud uploads.
            </p>
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover whitespace-nowrap"
            >
              <LogIn className="h-4 w-4" /> Sign in with Google
            </button>
          </div>
        )}
      </section>

      {/* Appearance */}
      <section className="rounded-2xl border border-border bg-elevated p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold">Appearance</h2>
          <p className="text-xs text-muted mt-0.5">Choose your preferred lighting mode.</p>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={async () => {
                  await onSaveSettings({ theme: opt.id });
                  toast.success(`Theme set to ${opt.label}`);
                }}
                className={cn(
                  'flex flex-col items-center gap-2 p-4 rounded-xl border text-sm font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border text-muted hover:text-foreground hover:bg-surface-hover'
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Uploads & Search */}
      <section className="rounded-2xl border border-border bg-elevated p-6 space-y-2 divide-y divide-border">
        <div className="pb-3">
          <h2 className="font-display text-base font-semibold">Uploads & AI Indexing</h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
          <div>
            <p className="text-sm font-medium text-foreground">Upload quality</p>
            <p className="text-xs text-muted mt-0.5">
              Choose original resolution or storage-saving preference.
            </p>
          </div>
          <select
            value={settings?.uploadQuality ?? 'original'}
            onChange={(e) => {
              onSaveSettings({
                uploadQuality: e.target.value as 'original' | 'storage_saver',
              });
              toast.success('Upload quality updated.');
            }}
            className="h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="original">Original quality</option>
            <option value="storage_saver">Storage saver</option>
          </select>
        </div>

        <ToggleRow
          label="Automatic Gemini AI tagging"
          description="Generate searchable captions, categories, tags, and semantic vectors on upload."
          checked={settings?.autoAiTagging ?? true}
          onChange={(next) => {
            onSaveSettings({ autoAiTagging: next });
            toast.success(next ? 'Auto tagging enabled.' : 'Auto tagging paused.');
          }}
        />
      </section>

      {/* Auto-Sync New Captures */}
      <section className="rounded-2xl border border-border bg-elevated p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold">Auto-Sync New Captures</h2>
            <p className="text-xs text-muted max-w-md leading-relaxed">
              Automatically upload and tag photos the moment they are captured with your camera or added to a watched local folder while this tab is open.
            </p>
            <p className="text-xs font-medium text-foreground pt-1">
              {watchedFolderName
                ? `Watching folder: ${watchedFolderName}`
                : 'No folder currently being watched'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAutoSync}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover whitespace-nowrap shrink-0"
          >
            <Camera className="h-4 w-4" />
            Configure Auto-Sync
          </button>
        </div>
      </section>

      {/* Google Photos Sync */}
      <section className="rounded-2xl border border-border bg-elevated p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold">Google Photos Sync</h2>
            <p className="text-xs text-muted max-w-md leading-relaxed">
              Import photos and videos backed up from your mobile device using the secure Google Photos Picker. Access tokens stay in memory only for this session.
            </p>
            <p className="text-xs font-medium text-foreground pt-1">
              {googlePhotosConnected
                ? 'Session connected to Google Photos'
                : 'Not connected in this session'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenGoogleSync}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" />
              Sync photos now
            </button>
            {googlePhotosConnected && (
              <button
                type="button"
                onClick={() => {
                  clearGoogleAccessToken();
                  setGooglePhotosConnected(false);
                  toast.success('Disconnected Google Photos session.');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border text-sm font-medium text-danger hover:bg-danger/10 whitespace-nowrap"
              >
                <Unlink className="h-4 w-4" />
                Disconnect
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Privacy & Sharing */}
      <section className="rounded-2xl border border-border bg-elevated p-6 space-y-2 divide-y divide-border">
        <div className="pb-3">
          <h2 className="font-display text-base font-semibold">Privacy & Notifications</h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
          <div>
            <p className="text-sm font-medium text-foreground">Default share link access</p>
            <p className="text-xs text-muted mt-0.5">
              Choose whether new share links start as public or private.
            </p>
          </div>
          <select
            value={settings?.defaultShareVisibility ?? 'public'}
            onChange={(e) => {
              onSaveSettings({
                defaultShareVisibility: e.target.value as 'public' | 'private',
              });
              toast.success('Default sharing preference saved.');
            }}
            className="h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="public">Anyone with link</option>
            <option value="private">Private until changed</option>
          </select>
        </div>

        <ToggleRow
          label="Upload notifications"
          description="Show toast alerts when uploads and AI indexing complete."
          checked={settings?.notifyUploads ?? true}
          onChange={(next) => onSaveSettings({ notifyUploads: next })}
        />
        <ToggleRow
          label="Sharing activity alerts"
          description="Notify when share links are created or revoked."
          checked={settings?.notifyShared ?? true}
          onChange={(next) => onSaveSettings({ notifyShared: next })}
        />
        <ToggleRow
          label="Storage threshold reminders"
          description="Warn when library usage approaches capacity."
          checked={settings?.notifyStorage ?? true}
          onChange={(next) => onSaveSettings({ notifyStorage: next })}
        />
      </section>
    </div>
  );
};
