import React, { useEffect, useState } from 'react';
import { Check, Copy, Globe, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { copyToClipboard } from '../../lib/utils.ts';
import { Modal } from '../ui/Modal.tsx';
import { SafeImage } from '../ui/SafeImage.tsx';
import type { ShareTarget, SharedLink } from '../../types/index.ts';

interface ShareModalProps {
  target: ShareTarget | null;
  defaultAccessMode: 'public' | 'private';
  onClose: () => void;
  onCreate: (
    target: ShareTarget,
    accessMode: 'public' | 'private',
    expiresDays: number | null
  ) => Promise<SharedLink | null>;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  target,
  defaultAccessMode,
  onClose,
  onCreate,
}) => {
  const [accessMode, setAccessMode] = useState<'public' | 'private'>(defaultAccessMode);
  const [expiresDays, setExpiresDays] = useState<string>('30');
  const [created, setCreated] = useState<SharedLink | null>(null);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setAccessMode(defaultAccessMode);
    setExpiresDays('30');
    setCreated(null);
    setCopied(false);
  }, [target, defaultAccessMode]);

  if (!target) return null;

  const shareUrl = created
    ? `${window.location.origin}/?share=${encodeURIComponent(created.token)}`
    : '';

  const handleGenerate = async () => {
    setCreating(true);
    try {
      const days = expiresDays === 'never' ? null : Number(expiresDays);
      const link = await onCreate(target, accessMode, days);
      if (link) setCreated(link);
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Share "${target.title}"`}
      description="Create a revocable link with access and expiration controls."
      size="sm"
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 p-3 rounded-xl bg-surface border border-border/60">
          <div className="h-12 w-16 rounded-lg overflow-hidden bg-surface-hover shrink-0">
            <SafeImage
              src={target.previewUrls[0] || ''}
              alt={target.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{target.title}</p>
            <p className="text-xs text-muted truncate">{target.previewMeta}</p>
          </div>
        </div>

        {!created ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted">Access level</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAccessMode('public')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    accessMode === 'public'
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-border text-muted hover:text-foreground'
                  }`}
                >
                  <Globe className="h-4 w-4" /> Public link
                </button>
                <button
                  type="button"
                  onClick={() => setAccessMode('private')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    accessMode === 'private'
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-border text-muted hover:text-foreground'
                  }`}
                >
                  <Lock className="h-4 w-4" /> Private draft
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted">Link expiration</label>
              <select
                value={expiresDays}
                onChange={(e) => setExpiresDays(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="1">24 hours</option>
                <option value="7">7 days</option>
                <option value="30">30 days</option>
                <option value="never">Never expires</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={handleGenerate}
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create link'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">Shareable URL</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 h-10 px-3 rounded-lg border border-border bg-surface text-xs font-mono text-foreground"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(shareUrl);
                    if (ok) {
                      setCopied(true);
                      toast.success('Copied link to clipboard.');
                      window.setTimeout(() => setCopied(false), 2000);
                    }
                  }}
                  className="h-10 px-3.5 rounded-lg bg-primary text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-primary-hover shrink-0"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <p className="text-xs text-muted">
              You can revoke this link anytime from the Shared Albums view.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
