import React from 'react';
import { Modal } from '../ui/Modal.tsx';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: '← / →', label: 'Previous / next photo in viewer' },
  { key: 'Esc', label: 'Close viewer, slideshow, or dialog' },
  { key: 'F', label: 'Toggle favorite in viewer' },
  { key: 'R', label: 'Rotate photo 90° clockwise' },
  { key: 'I', label: 'Open or close Details drawer' },
  { key: '+ / -', label: 'Zoom in or out inside viewer' },
  { key: 'Space', label: 'Pause or resume Memory slideshow' },
];

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => (
  <Modal
    open={open}
    onClose={onClose}
    title="Keyboard shortcuts & tips"
    description="Navigate Lumina Photos faster with these shortcuts."
    size="sm"
  >
    <div className="space-y-4">
      <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
        {SHORTCUTS.map((s) => (
          <div key={s.key} className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
            <span className="text-muted">{s.label}</span>
            <kbd className="font-mono font-medium px-2 py-0.5 rounded bg-surface border border-border text-foreground whitespace-nowrap">
              {s.key}
            </kbd>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted leading-relaxed">
        Tip: Drag and drop photos directly onto the gallery window anytime to start an upload batch. Use natural-language queries like &ldquo;mountains&rdquo;, &ldquo;sunset beach&rdquo;, or &ldquo;dog&rdquo; in the search bar.
      </p>
    </div>
  </Modal>
);
