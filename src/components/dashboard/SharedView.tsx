import React from 'react';
import { Copy, ExternalLink, Globe, Lock, Share2, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import { copyToClipboard, formatDisplayDate } from '../../lib/utils.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { AlbumItem, SharedLink } from '../../types/index.ts';

interface SharedViewProps {
  links: SharedLink[];
  publicAlbums: AlbumItem[];
  onOpenAlbum: (albumId: string) => void;
  onRevoke: (link: SharedLink) => void;
  onOpenSharePreview: (token: string) => void;
}

export const SharedView: React.FC<SharedViewProps> = ({
  links,
  publicAlbums,
  onOpenAlbum,
  onRevoke,
  onOpenSharePreview,
}) => {
  const activeLinks = links.filter((l) => !l.isRevoked);
  const revokedLinks = links.filter((l) => l.isRevoked);

  return (
    <div className="space-y-8 pb-16">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
          Shared Albums
        </h1>
        <p className="text-sm text-muted">
          Manage public albums and revocable share links you have created.
        </p>
      </div>

      {/* Shared Albums Grid */}
      <section className="space-y-4">
        <h2 className="font-display text-base font-semibold">Public albums</h2>
        {publicAlbums.length === 0 ? (
          <p className="text-sm text-muted">
            No albums are marked public yet. Open any album to make it shareable.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {publicAlbums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => onOpenAlbum(album.id)}
                className="text-left group space-y-2"
              >
                <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-surface border border-border/60">
                  <SafeImage
                    src={album.coverPhotoUrl}
                    alt={album.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                </div>
                <div className="px-0.5">
                  <p className="text-sm font-semibold text-foreground">{album.title}</p>
                  <p className="text-xs text-muted tabular-nums">
                    Public · {album.photoCount} {album.photoCount === 1 ? 'item' : 'items'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Active Share Links */}
      <section className="space-y-4 pt-4 border-t border-border">
        <h2 className="font-display text-base font-semibold">Active share links</h2>
        {activeLinks.length === 0 ? (
          <div className="border border-dashed border-border rounded-2xl py-14 text-center space-y-2 bg-surface/40">
            <Share2 className="h-6 w-6 text-muted mx-auto" />
            <p className="font-display font-semibold text-sm">No active share links</p>
            <p className="text-xs text-muted max-w-sm mx-auto">
              Use the Share button on any photo, multi-selection, or album to generate a secure link with expiration controls.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border border border-border rounded-2xl bg-elevated overflow-hidden">
            {activeLinks.map((link) => {
              const url = `${window.location.origin}/?share=${encodeURIComponent(link.token)}`;
              const expired = Boolean(link.expiresAt && new Date(link.expiresAt).getTime() < Date.now());
              return (
                <div
                  key={link.token}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface/40 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-12 w-16 rounded-lg overflow-hidden bg-surface shrink-0">
                      <SafeImage
                        src={link.previewUrls[0] || ''}
                        alt={link.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-foreground truncate">{link.title}</p>
                      <p className="text-xs text-muted flex items-center gap-1.5 flex-wrap">
                        {link.accessMode === 'public' ? (
                          <Globe className="h-3 w-3" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        <span className="capitalize">{link.accessMode} {link.targetType}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {expired
                            ? 'Expired'
                            : link.expiresAt
                              ? `Expires ${formatDisplayDate(link.expiresAt)}`
                              : 'Never expires'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyToClipboard(url);
                        if (ok) toast.success('Share link copied to clipboard.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-surface-hover"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy link
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSharePreview(link.token)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-surface-hover"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => onRevoke(link)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-danger hover:bg-danger/10"
                    >
                      <ShieldOff className="h-3.5 w-3.5" /> Revoke
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {revokedLinks.length > 0 && (
        <section className="space-y-2 pt-2">
          <p className="text-xs font-medium text-subtle">
            Revoked links ({revokedLinks.length})
          </p>
          <div className="text-xs text-muted space-y-1">
            {revokedLinks.slice(0, 5).map((r) => (
              <p key={r.token} className="line-through opacity-75">
                {r.title} · {r.targetType}
              </p>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
