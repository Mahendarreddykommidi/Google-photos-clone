import React from 'react';
import {
  Archive,
  BookOpen,
  Cloud,
  Heart,
  Image,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { cn, formatBytes } from '../../lib/utils.ts';
import type { NavSection } from '../../types/index.ts';
import { LogoMark } from './LogoMark.tsx';

interface SidebarProps {
  usedBytes: number;
  quotaBytes: number;
  trashCount: number;
  favoritesCount: number;
}

const PRIMARY_ITEMS: Array<{ id: NavSection; label: string; icon: React.ElementType }> = [
  { id: 'photos', label: 'Photos', icon: Image },
  { id: 'memories', label: 'Memories', icon: Sparkles },
  { id: 'favorites', label: 'Favorites', icon: Heart },
];

const LIBRARY_ITEMS: Array<{ id: NavSection; label: string; icon: React.ElementType }> = [
  { id: 'albums', label: 'Albums', icon: BookOpen },
  { id: 'people', label: 'People & Pets', icon: Users },
  { id: 'shared', label: 'Shared Albums', icon: Share2 },
  { id: 'archive', label: 'Archive', icon: Archive },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

const SYSTEM_ITEMS: Array<{ id: NavSection; label: string; icon: React.ElementType }> = [
  { id: 'storage', label: 'Storage', icon: Cloud },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  usedBytes,
  quotaBytes,
  trashCount,
  favoritesCount,
}) => {
  const activeNav = useAppStore((s) => s.activeNav);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const mobileMenuOpen = useAppStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);

  const pct = Math.min(100, Math.max(0.5, (usedBytes / Math.max(quotaBytes, 1)) * 100));

  const renderGroup = (
    items: Array<{ id: NavSection; label: string; icon: React.ElementType }>,
    collapsed: boolean
  ) => (
    <div className="space-y-0.5">
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeNav === item.id;
        const count =
          item.id === 'trash' && trashCount > 0
            ? trashCount
            : item.id === 'favorites' && favoritesCount > 0
              ? favoritesCount
              : null;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveNav(item.id)}
            title={collapsed ? item.label : undefined}
            className={cn(
              'w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap',
              collapsed && 'justify-center px-0',
              active
                ? 'bg-primary-soft text-primary'
                : 'text-muted hover:text-foreground hover:bg-surface-hover'
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.8} />
            {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
            {!collapsed && count !== null && (
              <span className="text-xs font-mono tabular-nums opacity-75">{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );

  const storageCard = (collapsed: boolean) =>
    collapsed ? (
      <button
        type="button"
        onClick={() => setActiveNav('storage')}
        title={`Storage: ${formatBytes(usedBytes)} of ${formatBytes(quotaBytes)}`}
        className="w-full py-2.5 flex justify-center text-muted hover:text-foreground rounded-xl hover:bg-surface-hover transition-colors"
      >
        <Cloud className="h-5 w-5" />
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setActiveNav('storage')}
        className="w-full text-left p-3.5 rounded-xl bg-surface hover:bg-surface-hover transition-colors space-y-2 border border-border/60"
      >
        <div className="flex items-center justify-between text-xs font-medium text-foreground">
          <span>Storage</span>
          <span className="font-mono tabular-nums text-muted">{pct.toFixed(1)}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${Math.max(pct, 2)}%` }}
          />
        </div>
        <p className="text-[11px] text-muted tabular-nums">
          {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} used
        </p>
      </button>
    );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col shrink-0 border-r border-border bg-background h-[calc(100vh-64px)] sticky top-16 transition-[width] duration-200 ease-out overflow-y-auto',
          sidebarCollapsed ? 'w-[72px] px-2.5 py-4' : 'w-[252px] px-3 py-4'
        )}
      >
        <div className="flex-1 space-y-5">
          {renderGroup(PRIMARY_ITEMS, sidebarCollapsed)}
          <div className="space-y-1.5">
            {!sidebarCollapsed && (
              <p className="px-3 text-[11px] font-medium text-subtle tracking-wide">Library</p>
            )}
            {renderGroup(LIBRARY_ITEMS, sidebarCollapsed)}
          </div>
          <div className="border-t border-border pt-4">
            {renderGroup(SYSTEM_ITEMS, sidebarCollapsed)}
          </div>
        </div>
        <div className="pt-4 mt-4">{storageCard(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] bg-background border-r border-border h-full flex flex-col p-4 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-6 px-1">
              <div className="flex items-center gap-2.5">
                <LogoMark />
                <span className="font-display text-lg font-semibold tracking-tight">
                  Lumina Photos
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-5">
              {renderGroup(PRIMARY_ITEMS, false)}
              <div className="space-y-1.5">
                <p className="px-3 text-[11px] font-medium text-subtle tracking-wide">Library</p>
                {renderGroup(LIBRARY_ITEMS, false)}
              </div>
              <div className="border-t border-border pt-4">
                {renderGroup(SYSTEM_ITEMS, false)}
              </div>
            </div>
            <div className="pt-4 mt-4">{storageCard(false)}</div>
          </aside>
        </div>
      )}
    </>
  );
};
