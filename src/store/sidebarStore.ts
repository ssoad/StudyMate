import { create } from 'zustand';

interface SidebarState {
  isCollapsed: boolean;
  isReadingFocus: boolean;
  toggleCollapsed: () => void;
  setCollapsed: (collapsed: boolean) => void;
  toggleReadingFocus: () => void;
  setReadingFocus: (focus: boolean) => void;
}

export const useSidebarStore = create<SidebarState>((set) => ({
  isCollapsed: typeof window !== 'undefined' && localStorage.getItem('study_mate_sidebar_collapsed') === 'true',
  isReadingFocus: false,
  toggleCollapsed: () =>
    set((state) => {
      const next = !state.isCollapsed;
      if (typeof window !== 'undefined') {
        localStorage.setItem('study_mate_sidebar_collapsed', String(next));
      }
      return { isCollapsed: next };
    }),
  setCollapsed: (collapsed: boolean) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('study_mate_sidebar_collapsed', String(collapsed));
    }
    set({ isCollapsed: collapsed });
  },
  toggleReadingFocus: () =>
    set((state) => ({ isReadingFocus: !state.isReadingFocus })),
  setReadingFocus: (focus: boolean) => set({ isReadingFocus: focus }),
}));
