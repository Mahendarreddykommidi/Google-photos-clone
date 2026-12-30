import { create } from 'zustand';
import type {
  GroupMode,
  MemoryCollection,
  NavSection,
  SearchFilters,
  ShareTarget,
  ThemePreference,
} from '../types/index.ts';

interface AppState {
  activeNav: NavSection;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  groupMode: GroupMode;
  selectedPhotoIds: string[];
  activeAlbumId: string | null;
  activeGroupId: string | null;
  viewerPhotoId: string | null;
  uploadOpen: boolean;
  googleSyncOpen: boolean;
  autoSyncOpen: boolean;
  helpOpen: boolean;
  albumPickerPhotoIds: string[];
  shareTarget: ShareTarget | null;
  slideshowMemory: MemoryCollection | null;
  searchQuery: string;
  searchFilters: SearchFilters;
  theme: ThemePreference;
  demoMode: boolean;

  setActiveNav: (nav: NavSection) => void;
  toggleSidebar: () => void;
  setMobileMenuOpen: (open: boolean) => void;
  setGroupMode: (mode: GroupMode) => void;
  toggleSelectPhoto: (id: string) => void;
  selectAllPhotos: (ids: string[]) => void;
  clearSelection: () => void;
  setActiveAlbumId: (id: string | null) => void;
  setActiveGroupId: (id: string | null) => void;
  setViewerPhotoId: (id: string | null) => void;
  setUploadOpen: (open: boolean) => void;
  setGoogleSyncOpen: (open: boolean) => void;
  setAutoSyncOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  setAlbumPickerPhotoIds: (ids: string[]) => void;
  setShareTarget: (target: ShareTarget | null) => void;
  setSlideshowMemory: (memory: MemoryCollection | null) => void;
  setSearchQuery: (q: string) => void;
  setSearchFilters: (partial: Partial<SearchFilters>) => void;
  resetSearch: () => void;
  setTheme: (theme: ThemePreference) => void;
  setDemoMode: (active: boolean) => void;
}

export const INITIAL_SEARCH_FILTERS: SearchFilters = {
  mediaType: 'all',
  favoritesOnly: false,
  albumId: '',
  category: '',
  dateYear: '',
};

export const useAppStore = create<AppState>((set) => ({
  activeNav: 'photos',
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  groupMode: 'day',
  selectedPhotoIds: [],
  activeAlbumId: null,
  activeGroupId: null,
  viewerPhotoId: null,
  uploadOpen: false,
  googleSyncOpen: false,
  autoSyncOpen: false,
  helpOpen: false,
  albumPickerPhotoIds: [],
  shareTarget: null,
  slideshowMemory: null,
  searchQuery: '',
  searchFilters: INITIAL_SEARCH_FILTERS,
  theme: 'light',
  demoMode: false,

  setActiveNav: (activeNav) =>
    set({
      activeNav,
      mobileMenuOpen: false,
      activeAlbumId: null,
      activeGroupId: null,
      selectedPhotoIds: [],
    }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setGroupMode: (groupMode) => set({ groupMode }),
  toggleSelectPhoto: (id) =>
    set((s) => ({
      selectedPhotoIds: s.selectedPhotoIds.includes(id)
        ? s.selectedPhotoIds.filter((x) => x !== id)
        : [...s.selectedPhotoIds, id],
    })),
  selectAllPhotos: (ids) => set({ selectedPhotoIds: ids }),
  clearSelection: () => set({ selectedPhotoIds: [] }),
  setActiveAlbumId: (activeAlbumId) => set({ activeAlbumId, selectedPhotoIds: [] }),
  setActiveGroupId: (activeGroupId) => set({ activeGroupId, selectedPhotoIds: [] }),
  setViewerPhotoId: (viewerPhotoId) => set({ viewerPhotoId }),
  setUploadOpen: (uploadOpen) => set({ uploadOpen }),
  setGoogleSyncOpen: (googleSyncOpen) => set({ googleSyncOpen }),
  setAutoSyncOpen: (autoSyncOpen) => set({ autoSyncOpen }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  setAlbumPickerPhotoIds: (albumPickerPhotoIds) => set({ albumPickerPhotoIds }),
  setShareTarget: (shareTarget) => set({ shareTarget }),
  setSlideshowMemory: (slideshowMemory) => set({ slideshowMemory }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSearchFilters: (partial) =>
    set((s) => ({ searchFilters: { ...s.searchFilters, ...partial } })),
  resetSearch: () => set({ searchQuery: '', searchFilters: INITIAL_SEARCH_FILTERS }),
  setTheme: (theme) => set({ theme }),
  setDemoMode: (demoMode) => set({ demoMode }),
}));
