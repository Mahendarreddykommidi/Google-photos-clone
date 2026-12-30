import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { fetchPublicShareLink } from '../../lib/firestoreApi.ts';
import { LogoMark } from '../dashboard/LogoMark.tsx';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { SharedLink } from '../../types/index.ts';

interface PublicSharePageProps {
  token: string;
  onBack: () => void;
  fallbackLink?: SharedLink | null;
}

export const PublicSharePage: React.FC<PublicSharePageProps> = ({
  token,
  onBack,
  fallbackLink,
}) => {
  const [link, setLink] = useState<SharedLink | null>(fallbackLink ?? null);
  const [loading, setLoading] = useState(!fallbackLink);

  useEffect(() => {
    if (fallbackLink) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const data = await fetchPublicShareLink(token);
      if (!cancelled) {
        setLink(data);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, fallbackLink]);

  const expired = Boolean(
    link?.expiresAt && new Date(link.expiresAt).getTime() < Date.now()
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="h-16 px-6 border-b border-border flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <span className="font-display font-semibold text-base">Lumina Photos</span>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border text-xs font-medium hover:bg-surface-hover"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Open Lumina Photos
        </button>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-12">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="aspect-[4/3] rounded-2xl bg-surface animate-pulse" />
            ))}
          </div>
        ) : !link || link.isRevoked || expired ? (
          <div className="max-w-md mx-auto text-center border border-border rounded-2xl p-10 bg-elevated space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-surface flex items-center justify-center text-muted">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-semibold">Link unavailable</h1>
            <p className="text-sm text-muted">
              {expired
                ? 'This share link has expired.'
                : 'This share link is private, revoked, or does not exist.'}
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
            >
              Return home
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-primary capitalize">
                Shared {link.targetType}
              </p>
              <h1 className="font-display text-3xl font-semibold tracking-tight">
                {link.title}
              </h1>
              <p className="text-sm text-muted">{link.previewMeta}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {link.previewUrls.map((url, i) => (
                <div
                  key={`${url}_${i}`}
                  className="aspect-[4/3] rounded-2xl overflow-hidden bg-surface border border-border/60"
                >
                  <SafeImage
                    src={url}
                    alt={`${link.title} ${i + 1}`}
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
