import { create } from 'zustand';
import { prepService } from '../lib/prepService';
import type { PrepCourseMeta, PrepDashboardSummary } from '../types/prep';

interface PrepCatalogState {
  courses: PrepCourseMeta[];
  summary: PrepDashboardSummary | null;
  loaded: boolean;
  loading: boolean;
  loadCatalog: (force?: boolean) => Promise<void>;
}

export const usePrepCatalogStore = create<PrepCatalogState>((set, get) => ({
  courses: [],
  summary: null,
  loaded: false,
  loading: false,
  loadCatalog: async (force = false) => {
    const state = get();
    if (state.loading) return;
    if (state.loaded && !force) return;
    set({ loading: true });
    try {
      const [coursesData, summaryData] = await Promise.all([
        prepService.getCoursesMeta(),
        prepService.getDashboardSummary(),
      ]);
      const resolvedCourses =
        coursesData.length > 0
          ? coursesData
          : Array.isArray(summaryData?.courses)
          ? summaryData.courses
          : [];
      set({
        courses: resolvedCourses,
        summary: summaryData,
        loaded: true,
        loading: false,
      });
    } catch {
      set({ loading: false });
    }
  },
}));
