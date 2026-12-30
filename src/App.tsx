import React, { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { Upload } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { useAppStore } from './store/useAppStore.ts';
import { useLibraryData } from './hooks/useLibraryData.ts';
import { useLibraryActions } from './hooks/useLibraryActions.ts';
import { useFolderAutoSync } from './hooks/useFolderAutoSync.ts';
import { authFetch } from './lib/firebase.ts';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { Sidebar } from './components/dashboard/Sidebar.tsx';
import { TopBar } from './components/dashboard/TopBar.tsx';
import { SignInScreen } from './components/dashboard/SignInScreen.tsx';
import { PhotoGallery } from './components/gallery/PhotoGallery.tsx';
import { MemoriesView } from './components/gallery/MemoriesView.tsx';
import { AlbumsView } from './components/albums/AlbumsView.tsx';
import { PeopleView } from './components/dashboard/PeopleView.tsx';
import { SharedView } from './components/dashboard/SharedView.tsx';
import { StorageView } from './components/dashboard/StorageView.tsx';
import { SettingsView } from './components/dashboard/SettingsView.tsx';
import { PhotoViewer } from './components/photos/PhotoViewer.tsx';
import { UploadModal } from './components/photos/UploadModal.tsx';
import { GooglePhotosSyncModal } from './components/photos/GooglePhotosSyncModal.tsx';
import { AutoSyncModal } from './components/photos/AutoSyncModal.tsx';
import { SlideshowModal } from './components/photos/SlideshowModal.tsx';
import { ShareModal } from './components/photos/ShareModal.tsx';
import { PublicSharePage } from './components/photos/PublicSharePage.tsx';
import { AlbumPickerModal } from './components/albums/AlbumPickerModal.tsx';
import { HelpModal } from './components/dashboard/HelpModal.tsx';
import type { PhotoItem } from './types/index.ts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const LuminaWorkspace: React.FC = () => {
  const { user, settings, authReady, signingIn, handleSignIn } = useAuth();
  const activeNav = useAppStore((s) => s.activeNav);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const setActiveAlbumId = useAppStore((s) => s.setActiveAlbumId);
  const viewerPhotoId = useAppStore((s) => s.viewerPhotoId);
  const setViewerPhotoId = useAppStore((s) => s.setViewerPhotoId);
  const uploadOpen = useAppStore((s) => s.uploadOpen);
  const setUploadOpen = useAppStore((s) => s.setUploadOpen);
  const googleSyncOpen = useAppStore((s) => s.googleSyncOpen);
  const setGoogleSyncOpen = useAppStore((s) => s.setGoogleSyncOpen);
  const autoSyncOpen = useAppStore((s) => s.autoSyncOpen);
  const setAutoSyncOpen = useAppStore((s) => s.setAutoSyncOpen);
  const helpOpen = useAppStore((s) => s.helpOpen);
  const setHelpOpen = useAppStore((s) => s.setHelpOpen);
  const albumPickerPhotoIds = useAppStore((s) => s.albumPickerPhotoIds);
  const setAlbumPickerPhotoIds = useAppStore((s) => s.setAlbumPickerPhotoIds);
  const shareTarget = useAppStore((s) => s.shareTarget);
  const setShareTarget = useAppStore((s) => s.setShareTarget);
  const slideshowMemory = useAppStore((s) => s.slideshowMemory);
  const setSlideshowMemory = useAppStore((s) => s.setSlideshowMemory);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const searchFilters = useAppStore((s) => s.searchFilters);
  const resetSearch = useAppStore((s) => s.resetSearch);
  const theme = useAppStore((s) => s.theme);
  const demoMode = useAppStore((s) => s.demoMode);
  const setDemoMode = useAppStore((s) => s.setDemoMode);

  const library = useLibraryData();
  const actions = useLibraryActions(library);
  const folderWatch = useFolderAutoSync({
    existingPhotos: library.photos,
    isAuthenticated: library.isAuthenticated,
    autoAiTagging: settings?.autoAiTagging ?? true,
    onSynced: (photo, signedUrl) => {
      if (photo.storageKey && signedUrl) {
        library.registerSignedUrl(photo.storageKey, signedUrl);
      }
      library.invalidateAll();
    },
  });

  const [sharePreviewToken, setSharePreviewToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('share');
  });
  const [draggingOverApp, setDraggingOverApp] = useState(false);
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [semanticMode, setSemanticMode] = useState<'semantic' | 'fallback' | null>(null);
  const [semanticScores, setSemanticScores] = useState<Record<string, number>>({});

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', dark);
    };
    apply();
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  // Trigger semantic search when query is submitted
  const handleRunSearch = async (q: string) => {
    const cleaned = q.trim();
    setSubmittedSearch(cleaned);
    if (!cleaned) {
      setSemanticMode(null);
      setSemanticScores({});
      return;
    }
    setActiveNav('photos');
    if (library.isAuthenticated) {
      actions.recordRecentSearch(cleaned).catch(() => undefined);
      try {
        const res = await authFetch('/api/ai/search', {
          method: 'POST',
          body: JSON.stringify({ query: cleaned, topK: 40 }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            mode: 'semantic' | 'fallback';
            matches: Array<{ photoId: string; score: number }>;
          };
          const scoreMap: Record<string, number> = {};
          for (const m of data.matches || []) {
            scoreMap[m.photoId] = m.score;
          }
          setSemanticMode(data.mode);
          setSemanticScores(scoreMap);
          return;
        }
      } catch {
        // fallback cleanly to metadata search
      }
    }
    setSemanticMode('fallback');
    setSemanticScores({});
  };

  // Hybrid search filtering (semantic scores + rich metadata fallback)
  const isSearchActive = Boolean(
    submittedSearch ||
      searchFilters.mediaType !== 'all' ||
      searchFilters.favoritesOnly ||
      searchFilters.category ||
      searchFilters.dateYear
  );

  const availableCategories = useMemo(
    () =>
      Array.from(new Set(library.activePhotos.map((p) => p.category).filter(Boolean))).sort(),
    [library.activePhotos]
  );

  const availableYears = useMemo(
    () =>
      Array.from(
        new Set(
          library.activePhotos
            .map((p) => String(new Date(p.capturedAt).getFullYear()))
            .filter((y) => y !== 'NaN')
        )
      ).sort((a, b) => Number(b) - Number(a)),
    [library.activePhotos]
  );

  const searchResults = useMemo(() => {
    const q = submittedSearch.toLowerCase();
    return library.photos
      .filter((p) => {
        if (p.isTrashed) return false;
        if (searchFilters.mediaType !== 'all' && p.mediaType !== searchFilters.mediaType) return false;
        if (searchFilters.favoritesOnly && !p.isFavorite) return false;
        if (searchFilters.category && p.category !== searchFilters.category) return false;
        if (
          searchFilters.dateYear &&
          String(new Date(p.capturedAt).getFullYear()) !== searchFilters.dateYear
        ) {
          return false;
        }
        if (!q) return true;
        if (semanticScores[p.id] !== undefined) return true;

        const year = String(new Date(p.capturedAt).getFullYear());
        const month = new Date(p.capturedAt)
          .toLocaleDateString('en-US', { month: 'long' })
          .toLowerCase();
        const haystack = [
          p.filename,
          p.title,
          p.location,
          p.category,
          p.caption,
          year,
          month,
          ...p.tags,
        ]
          .join(' ')
          .toLowerCase();
        const words = q.split(/\s+/).filter(Boolean);
        return words.every((w) => haystack.includes(w));
      })
      .sort((a, b) => (semanticScores[b.id] ?? 0) - (semanticScores[a.id] ?? 0));
  }, [library.photos, submittedSearch, searchFilters, semanticScores]);

  // Public share link view route (`/?share=<token>`)
  if (sharePreviewToken) {
    const localMatch = library.sharedLinks.find((l) => l.token === sharePreviewToken) ?? null;
    return (
      <PublicSharePage
        token={sharePreviewToken}
        fallbackLink={localMatch}
        onBack={() => {
          setSharePreviewToken(null);
          const url = new URL(window.location.href);
          url.searchParams.delete('share');
          window.history.replaceState({}, '', url.toString());
        }}
      />
    );
  }

  // Wait for initial Firebase auth check before deciding landing vs workspace
  if (!authReady) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  // Show clean sign-in showcase unless authenticated or exploring sample preview
  if (!user && !demoMode) {
    return (
      <SignInScreen
        onSignIn={handleSignIn}
        onExploreDemo={() => setDemoMode(true)}
        signingIn={signingIn}
      />
    );
  }

  // Determine active gallery list for PhotoViewer prev/next context
  const currentList: PhotoItem[] = isSearchActive && activeNav === 'photos'
    ? searchResults
    : activeNav === 'favorites'
      ? library.favoritePhotos
      : activeNav === 'archive'
        ? library.archivedPhotos
        : activeNav === 'trash'
          ? library.trashedPhotos
          : library.activePhotos;

  const openShareForPhotos = (items: PhotoItem[]) => {
    if (items.length === 0) return;
    if (items.length === 1) {
      const p = items[0];
      setShareTarget({
        type: 'photo',
        id: p.id,
        title: p.title || p.filename,
        previewUrls: [p.thumbnailUrl],
        storageKeys: p.storageKey ? [p.storageKey] : [],
        previewMeta: `${p.location || p.category} · ${p.filename}`,
      });
    } else {
      setShareTarget({
        type: 'album',
        id: items[0].id,
        title: `${items.length} selected photos`,
        previewUrls: items.map((p) => p.thumbnailUrl).slice(0, 24),
        storageKeys: items.map((p) => p.storageKey).filter(Boolean),
        previewMeta: `${items.length} items shared together`,
      });
    }
  };

  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDraggingOverApp(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingOverApp(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files?.length) {
          e.preventDefault();
          setDraggingOverApp(false);
          setUploadOpen(true);
        }
      }}
    >
      <TopBar
        albums={library.albums}
        folderWatching={folderWatch.isWatching}
        onSubmitSearch={handleRunSearch}
        onSaveTheme={(next) => actions.saveSettings({ theme: next })}
      />

      {!user && demoMode && (
        <div className="bg-primary-soft border-b border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-foreground">
            Exploring sample library preview. Sign in with Google to persist uploads, albums, and share links.
          </span>
          <button
            type="button"
            onClick={handleSignIn}
            className="font-semibold text-primary hover:underline whitespace-nowrap"
          >
            Sign in with Google
          </button>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        <Sidebar
          usedBytes={library.usedBytes}
          quotaBytes={library.storageQuotaBytes}
          trashCount={library.trashedPhotos.length}
          favoritesCount={library.favoritePhotos.length}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6">
          {activeNav === 'photos' && (
            <PhotoGallery
              title={isSearchActive ? (submittedSearch ? `Results for “${submittedSearch}”` : 'Filtered photos') : 'Photos'}
              subtitle={
                isSearchActive
                  ? `${searchResults.length} matching ${searchResults.length === 1 ? 'item' : 'items'}`
                  : `${library.activePhotos.length} ${library.activePhotos.length === 1 ? 'item' : 'items'} in your timeline`
              }
              photos={isSearchActive ? searchResults : library.activePhotos}
              loading={library.loading}
              mode={isSearchActive ? 'search' : 'default'}
              searchMode={semanticMode}
              searchScores={semanticScores}
              availableCategories={availableCategories}
              availableYears={availableYears}
              onToggleFavorite={actions.toggleFavorite}
              onBulkFavorite={actions.bulkFavorite}
              onBulkArchive={actions.bulkArchive}
              onMoveToTrash={actions.moveToTrash}
              onRestore={actions.restoreFromTrash}
              onPermanentDelete={actions.permanentlyDelete}
              onDownload={actions.downloadPhoto}
              onSharePhotos={openShareForPhotos}
              onClearSearch={() => {
                resetSearch();
                setSubmittedSearch('');
                setSemanticMode(null);
                setSemanticScores({});
              }}
              emptyActionLabel={isSearchActive ? 'Clear search' : 'Upload photos'}
              onEmptyAction={() => {
                if (isSearchActive) {
                  resetSearch();
                  setSubmittedSearch('');
                  setSemanticMode(null);
                  setSemanticScores({});
                } else {
                  setUploadOpen(true);
                }
              }}
            />
          )}

          {activeNav === 'memories' && (
            <MemoriesView
              memories={library.memories}
              onUploadClick={() => setUploadOpen(true)}
            />
          )}

          {activeNav === 'favorites' && (
            <PhotoGallery
              title="Favorites"
              subtitle={`${library.favoritePhotos.length} starred ${library.favoritePhotos.length === 1 ? 'item' : 'items'}`}
              photos={library.favoritePhotos}
              loading={library.loading}
              mode="favorites"
              onToggleFavorite={actions.toggleFavorite}
              onBulkFavorite={actions.bulkFavorite}
              onBulkArchive={actions.bulkArchive}
              onMoveToTrash={actions.moveToTrash}
              onRestore={actions.restoreFromTrash}
              onPermanentDelete={actions.permanentlyDelete}
              onDownload={actions.downloadPhoto}
              onSharePhotos={openShareForPhotos}
            />
          )}

          {activeNav === 'albums' && (
            <AlbumsView
              albums={library.albums}
              links={library.albumLinks}
              photos={library.photos}
              onCreateAlbum={actions.createAlbum}
              onUpdateAlbum={actions.updateAlbum}
              onDeleteAlbum={actions.deleteAlbum}
              onAddPhotos={actions.addPhotosToAlbum}
              onRemovePhoto={actions.removePhotoFromAlbum}
              onShareAlbum={(t) => setShareTarget(t)}
            />
          )}

          {activeNav === 'people' && (
            <PeopleView
              groups={library.faceGroups}
              photos={library.photos}
              onCreateGroup={actions.createFaceGroup}
              onUpdateGroup={actions.updateFaceGroup}
              onDeleteGroup={actions.deleteFaceGroup}
            />
          )}

          {activeNav === 'shared' && (
            <SharedView
              links={library.sharedLinks}
              publicAlbums={library.albums.filter((a) => a.isPublic)}
              onOpenAlbum={(albumId) => {
                setActiveNav('albums');
                setActiveAlbumId(albumId);
              }}
              onRevoke={actions.revokeShareLink}
              onOpenSharePreview={(token) => setSharePreviewToken(token)}
            />
          )}

          {activeNav === 'archive' && (
            <PhotoGallery
              title="Archive"
              subtitle={`${library.archivedPhotos.length} archived ${library.archivedPhotos.length === 1 ? 'item' : 'items'}`}
              photos={library.archivedPhotos}
              loading={library.loading}
              mode="archive"
              onToggleFavorite={actions.toggleFavorite}
              onBulkFavorite={actions.bulkFavorite}
              onBulkArchive={actions.bulkArchive}
              onMoveToTrash={actions.moveToTrash}
              onRestore={actions.restoreFromTrash}
              onPermanentDelete={actions.permanentlyDelete}
              onDownload={actions.downloadPhoto}
              onSharePhotos={openShareForPhotos}
            />
          )}

          {activeNav === 'trash' && (
            <PhotoGallery
              title="Trash"
              subtitle={`${library.trashedPhotos.length} deleted ${library.trashedPhotos.length === 1 ? 'item' : 'items'}`}
              photos={library.trashedPhotos}
              loading={library.loading}
              mode="trash"
              onToggleFavorite={actions.toggleFavorite}
              onBulkFavorite={actions.bulkFavorite}
              onBulkArchive={actions.bulkArchive}
              onMoveToTrash={actions.moveToTrash}
              onRestore={actions.restoreFromTrash}
              onPermanentDelete={actions.permanentlyDelete}
              onDownload={actions.downloadPhoto}
              onSharePhotos={openShareForPhotos}
            />
          )}

          {activeNav === 'storage' && (
            <StorageView
              photos={library.photos}
              usedBytes={library.usedBytes}
              quotaBytes={library.storageQuotaBytes}
              onOpenPhoto={(id) => setViewerPhotoId(id)}
              onOpenTrash={() => setActiveNav('trash')}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              usedBytes={library.usedBytes}
              quotaBytes={library.storageQuotaBytes}
              watchedFolderName={folderWatch.folderName}
              onSaveSettings={actions.saveSettings}
              onSaveDisplayName={actions.saveDisplayName}
              onOpenGoogleSync={() => setGoogleSyncOpen(true)}
              onOpenAutoSync={() => setAutoSyncOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Global Drag-and-Drop Overlay */}
      {draggingOverApp && (
        <div className="fixed inset-0 z-50 bg-primary/15 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="rounded-3xl border-2 border-dashed border-primary bg-elevated px-10 py-8 shadow-2xl text-center space-y-2">
            <Upload className="h-8 w-8 text-primary mx-auto" />
            <p className="font-display text-lg font-semibold">Drop to upload to Lumina Photos</p>
          </div>
        </div>
      )}

      {/* Modals & Lightbox */}
      <PhotoViewer
        photos={currentList}
        activePhotoId={viewerPhotoId}
        onClose={() => setViewerPhotoId(null)}
        onSelectPhoto={(id) => setViewerPhotoId(id)}
        onToggleFavorite={actions.toggleFavorite}
        onRotate={actions.rotatePhoto}
        onDownload={actions.downloadPhoto}
        onShare={(photo) => openShareForPhotos([photo])}
        onDelete={(photo) => actions.moveToTrash([photo])}
        onUpdateDetails={actions.updatePhotoDetails}
        isAuthenticated={library.isAuthenticated}
      />

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        existingPhotos={library.photos}
        isAuthenticated={library.isAuthenticated}
        autoAiTagging={settings?.autoAiTagging ?? true}
        onUploaded={(photo, signedUrl) => {
          if (photo.storageKey && signedUrl) {
            library.registerSignedUrl(photo.storageKey, signedUrl);
          }
          library.invalidateAll();
          toast.success(`Uploaded "${photo.title}"`);
        }}
        onPromptSignIn={() => {
          setUploadOpen(false);
          handleSignIn();
        }}
        onOpenGoogleSync={() => {
          setUploadOpen(false);
          setGoogleSyncOpen(true);
        }}
      />

      <GooglePhotosSyncModal
        open={googleSyncOpen}
        onClose={() => setGoogleSyncOpen(false)}
        existingPhotos={library.photos}
        isAuthenticated={library.isAuthenticated}
        autoAiTagging={settings?.autoAiTagging ?? true}
        onImported={(photo, signedUrl) => {
          if (photo.storageKey && signedUrl) {
            library.registerSignedUrl(photo.storageKey, signedUrl);
          }
          library.invalidateAll();
        }}
        onOpenDeviceUpload={() => setUploadOpen(true)}
        onOpenAutoSync={() => setAutoSyncOpen(true)}
      />

      <AutoSyncModal
        open={autoSyncOpen}
        onClose={() => setAutoSyncOpen(false)}
        existingPhotos={library.photos}
        isAuthenticated={library.isAuthenticated}
        autoAiTagging={settings?.autoAiTagging ?? true}
        folderWatch={folderWatch}
        onSynced={(photo, signedUrl) => {
          if (photo.storageKey && signedUrl) {
            library.registerSignedUrl(photo.storageKey, signedUrl);
          }
          library.invalidateAll();
        }}
        onPromptSignIn={() => {
          setAutoSyncOpen(false);
          handleSignIn();
        }}
        onOpenGooglePhotosSync={() => setGoogleSyncOpen(true)}
      />

      <SlideshowModal
        memory={slideshowMemory}
        onClose={() => setSlideshowMemory(null)}
      />

      <ShareModal
        target={shareTarget}
        defaultAccessMode={settings?.defaultShareVisibility ?? 'public'}
        onClose={() => setShareTarget(null)}
        onCreate={actions.createShareLink}
      />

      <AlbumPickerModal
        photoIds={albumPickerPhotoIds}
        albums={library.albums}
        onClose={() => setAlbumPickerPhotoIds([])}
        onAddToAlbum={actions.addPhotosToAlbum}
        onCreateAndAdd={async (title, ids) => {
          const created = await actions.createAlbum(title, '');
          if (created) await actions.addPhotosToAlbum(created, ids);
        }}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Sync unused searchQuery reference cleanly */}
      <span className="sr-only">{searchQuery}</span>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <LuminaWorkspace />
          <Toaster position="bottom-right" richColors closeButton />
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
