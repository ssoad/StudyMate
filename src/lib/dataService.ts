import { supabase } from './supabase';
import { uploadFile } from './uploads';

// Columns clients may read from profiles (password_hash / last_accessed_ip are server-only).
const PROFILE_COLUMNS = 'id, email, full_name, avatar_url, points, bio, last_accessed_at, created_at';

async function authHeader(): Promise<Record<string, string>> {
  try {
    const { data } = await supabase!.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
import { INITIAL_DEMO_COURSES } from './demoCourses';
import type { TranscriptCue, TranscriptMetadata } from './transcriptParser';

export interface StudyResource {
  id: string;
  title: string;
  description?: string;
  type: 'file' | 'link';
  url: string;
  uploader_id: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at?: string;
  uploader?: { full_name?: string; email: string }; // For joins
}
export interface CourseResource {
  id: string;
  course_id: string;
  lesson_id?: string | null;
  section_id?: string | null;
  title: string;
  description?: string;
  resource_type: 'pdf' | 'book' | 'document' | 'link' | 'code' | 'zip';
  file_url: string;
  file_size?: string;
  uploader_id?: string;
  created_at?: string;
}

export interface CourseLesson {
  id: string;
  section_id: string;
  course_id: string;
  title: string;
  description?: string;
  youtube_video_id?: string;
  youtube_video_url?: string;
  video_url?: string;
  transcript?: string | null;
  duration_seconds?: number;
  order_index: number;
  is_preview?: boolean;
  created_at?: string;
  resources?: CourseResource[];
}

export interface CourseSection {
  id: string;
  course_id: string;
  title: string;
  order_index: number;
  created_at?: string;
  lessons: CourseLesson[];
  resources?: CourseResource[];
}

export interface Course {
  id: string;
  title: string;
  slug?: string;
  description: string;
  instructor_name: string;
  instructor_title?: string;
  instructor_avatar?: string;
  thumbnail_url: string;
  category: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all_levels';
  youtube_playlist_url?: string;
  youtube_playlist_id?: string;
  duration: string;
  price?: number;
  currency?: string;
  payment_instructions?: string;
  rating: number;
  enrolled_count: number;
  is_published: boolean;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  sections?: CourseSection[];
  resources?: CourseResource[];
}

export interface CourseEnrollment {
  id: string;
  course_id: string;
  user_id: string;
  status: 'pending' | 'approved' | 'rejected';
  payment_method: string;
  transaction_id?: string;
  sender_number?: string;
  amount: number;
  proof_url?: string;
  admin_notes?: string;
  student_notes?: string;
  approved_at?: string;
  approved_by?: string;
  created_at: string;
  updated_at: string;
  user?: { id: string; email: string; full_name?: string; avatar_url?: string };
  course?: { id: string; title: string; thumbnail_url?: string; price?: number; currency?: string };
}

export interface UserCourseProgress {
  id?: string;
  user_id: string;
  course_id: string;
  completed_lessons: string[];
  last_lesson_id?: string;
  is_completed?: boolean;
  updated_at?: string;
}

/** Collect unique resources attached anywhere on a course (course, section, or lesson). */
export function getUniqueCourseResources(course?: Course | null): CourseResource[] {
  if (!course) return [];
  const byId = new Map<string, CourseResource>();
  (course.resources || []).forEach((r) => byId.set(r.id, r));
  (course.sections || []).forEach((sec) => {
    (sec.resources || []).forEach((r) => byId.set(r.id, r));
    (sec.lessons || []).forEach((les) => {
      (les.resources || []).forEach((r) => byId.set(r.id, r));
    });
  });
  return Array.from(byId.values());
}

/** Collect unique resources attached directly to a module/section (not scoped to a single lesson). */
export function getSectionDirectResources(
  course: Course | null | undefined,
  section: CourseSection
): CourseResource[] {
  const byId = new Map<string, CourseResource>();
  (section.resources || [])
    .filter((r) => !r.lesson_id)
    .forEach((r) => byId.set(r.id, r));
  (course?.resources || [])
    .filter((r) => r.section_id === section.id && !r.lesson_id)
    .forEach((r) => byId.set(r.id, r));
  return Array.from(byId.values());
}

/** Collect all unique resources belonging to a module/section (both section-level and lesson-level). */
export function getSectionAllResources(
  course: Course | null | undefined,
  section: CourseSection
): CourseResource[] {
  const byId = new Map<string, CourseResource>();
  getSectionDirectResources(course, section).forEach((r) => byId.set(r.id, r));
  const lessonIds = new Set((section.lessons || []).map((l) => l.id));
  (section.lessons || []).forEach((l) => {
    (l.resources || []).forEach((r) => byId.set(r.id, r));
  });
  (course?.resources || [])
    .filter((r) => r.section_id === section.id || (!!r.lesson_id && lessonIds.has(r.lesson_id)))
    .forEach((r) => byId.set(r.id, r));
  return Array.from(byId.values());
}

/** Format section titles consistently without duplicating an existing "Module N:" prefix. */
export function formatModuleHeading(title: string, index: number): string {
  const trimmed = (title || '').trim();
  if (/^module\s+\d+\b/i.test(trimmed)) return trimmed;
  return `Module ${index + 1}: ${trimmed}`;
}


export interface Exam {
  id: string;
  title: string;
  type: string;
  duration: number;
  questions: number;
  due_date: string | null;
}

export interface ExamQuestion {
  id: string;
  exam_id: string;
  type: 'mcq' | 'written';
  question_text: string;
  options?: string[];
  correct_option?: number;
  points: number;
  created_at?: string;
}

export interface ExamSubmission {
  id: string;
  exam_id: string;
  user_id: string;
  status: 'started' | 'submitted' | 'evaluating' | 'graded';
  score?: number;
  created_at?: string;
  
  // Joins
  user?: { full_name: string; email: string };
}

export interface ExamAnswer {
  id?: string;
  submission_id: string;
  question_id: string;
  selected_option?: number; // for mcq
  answer_file_url?: string; // for written
  is_correct?: boolean;
  points_awarded?: number;
  feedback?: string;
  created_at?: string;
}

export interface DiscussionPost {
  id: string;
  title: string;
  content: string;
  created_at: string;
  author_id: string;
}

export interface UserProfile {
  id: string;
  email: string;
  points: number;
  full_name?: string;
  avatar_url?: string;
  bio?: string;
  last_accessed_at?: string;
  last_accessed_ip?: string;
}

export interface SystemSetting {
  key: string;
  value: any;
  updated_at?: string;
}

/**
 * Full lesson rows (video, transcript, files) are only returned for lessons the
 * reader can open. The public outline fills in the rest so course pages still
 * list every lesson; those entries carry no video fields.
 */
async function withLessonOutline<T extends { id: string; sections?: any[] }>(courses: T[]): Promise<T[]> {
  if (!supabase || courses.length === 0) return courses;
  try {
    const { data: outline, error } = await supabase
      .from('course_lesson_outline')
      .select('*')
      .in('course_id', courses.map((c) => c.id));
    if (error || !outline) return courses;
    const bySection = new Map<string, any[]>();
    for (const row of outline as any[]) {
      const list = bySection.get(row.section_id) ?? [];
      list.push(row);
      bySection.set(row.section_id, list);
    }
    return courses.map((course) => ({
      ...course,
      sections: (course.sections || []).map((s: any) => {
        const have = new Set((s.lessons || []).map((l: any) => l.id));
        const missing = (bySection.get(s.id) ?? [])
          .filter((o) => !have.has(o.id))
          .map((o) => ({ ...o, youtube_video_id: null, youtube_video_url: null, video_url: null, transcript: null, resources: [], locked: true }));
        if (missing.length === 0) return s;
        return { ...s, lessons: [...(s.lessons || []), ...missing].sort((a: any, b: any) => a.order_index - b.order_index) };
      }),
    }));
  } catch (e) {
    console.warn('Lesson outline query failed:', e);
    return courses;
  }
}

/**
 * Playlist links live in course_playlists, which only returns rows for admins and
 * students who can open the course. Copy them onto the course objects.
 */
async function withPlaylists<T extends { id: string; youtube_playlist_url?: string; youtube_playlist_id?: string }>(courses: T[]): Promise<T[]> {
  if (!supabase || courses.length === 0) return courses;
  try {
    const { data, error } = await supabase
      .from('course_playlists')
      .select('course_id, youtube_playlist_url, youtube_playlist_id')
      .in('course_id', courses.map((c) => c.id));
    if (error || !data || data.length === 0) return courses;
    const byCourse = new Map((data as any[]).map((p) => [p.course_id, p]));
    return courses.map((c) => {
      const p = byCourse.get(c.id);
      return p
        ? { ...c, youtube_playlist_url: p.youtube_playlist_url ?? undefined, youtube_playlist_id: p.youtube_playlist_id ?? undefined }
        : c;
    });
  } catch (e) {
    console.warn('Course playlist query failed:', e);
    return courses;
  }
}

export const dataService = {
  // Stats
  getStats: async () => {
    const [
      { count: usersCount },
      { count: topicsCount },
      { count: discussionsCount }
    ] = await Promise.all([
      supabase!.from('profiles').select('id', { count: 'exact', head: true }),
      supabase!.from('study_plans').select('id', { count: 'exact', head: true }),
      supabase!.from('discussions').select('*', { count: 'exact', head: true }),
    ]);
    return {
      users: usersCount || 0,
      topics: topicsCount || 0,
      discussions: discussionsCount || 0
    };
  },

  getDashboardStats: async () => {
    const [
      { count: topicsCount },
      { count: pendingExamsCount }
    ] = await Promise.all([
      supabase!.from('study_plans').select('id', { count: 'exact', head: true }),
      supabase!.from('exams').select('*', { count: 'exact', head: true }),
      // For a real app, pending exams would join with submissions where user_id = userId
    ]);
    return {
      totalTopics: topicsCount || 0,
      pendingExams: pendingExamsCount || 0
    };
  },


  // Exams
  getExams: async () => {
    return await supabase!.from('exams').select('*').order('due_date', { ascending: true });
  },
  addExam: async (exam: { title: string; type: string; duration: number; questions: number; due_date: string | null }) => {
    return await supabase!.from('exams').insert(exam).select().single();
  },
  updateExam: async (id: string, updates: Partial<Exam>) => {
    return await supabase!.from('exams').update(updates).eq('id', id);
  },
  deleteExam: async (id: string) => {
    return await supabase!.from('exams').delete().eq('id', id);
  },

  // Discussions
  getDiscussions: async () => {
    return await supabase!.from('discussions').select('*').order('created_at', { ascending: false });
  },
  addDiscussion: async (discussion: { title: string; content: string; author_id: string }) => {
    return await supabase!.from('discussions').insert(discussion);
  },

  // Leaderboard / User Profile
  getLeaderboard: async () => {
    return await supabase!.from('profiles').select('id, email, points, full_name, avatar_url').order('points', { ascending: false }).limit(10);
  },
  getUserPoints: async (userId: string) => {
    return await supabase!.from('profiles').select('points').eq('id', userId).maybeSingle();
  },
  getAllUsers: async () => {
    return await supabase!.rpc('admin_list_users');
  },
  getUserProfile: async (userId: string) => {
    return await supabase!.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle();
  },
  updateProfile: async (userId: string, updates: Partial<UserProfile>) => {
    return await supabase!.from('profiles').update(updates).eq('id', userId);
  },
  uploadAvatar: async (_userId: string, file: File) => {
    if (!file.type.startsWith('image/')) return { url: null, error: new Error('Choose an image file') };
    return uploadFile(file);
  },

  // System Settings
  async getSystemSettings() {
    try {
      const { data, error } = await supabase!.from('system_settings').select('*');
      if (error) {
        console.warn('Settings load error:', error);
        return { data: [], error };
      }
      return { data: data || [], error: null };
    } catch (e) {
      console.warn('Settings exception:', e);
      return { data: [], error: e };
    }
  },

  async updateSystemSetting(key: string, value: any) {
    return await supabase!.from('system_settings').upsert({ key, value, updated_at: new Date().toISOString() });
  },

  // Exam Questions
  getExamQuestions: async (examId: string) => {
    return await supabase!.from('exam_questions').select('*').eq('exam_id', examId).order('created_at', { ascending: true });
  },
  addExamQuestions: async (questions: Omit<ExamQuestion, 'id' | 'created_at'>[]) => {
    return await supabase!.from('exam_questions').insert(questions);
  },

  // Exam Submissions
  startExamSubmission: async (examId: string, userId: string) => {
    return await supabase!.from('exam_submissions').insert({ exam_id: examId, user_id: userId, status: 'started' }).select().single();
  },
  submitExamSubmission: async (submissionId: string, score: number) => {
    return await supabase!.from('exam_submissions').update({ status: 'submitted', score }).eq('id', submissionId);
  },
  updateSubmissionStatus: async (submissionId: string, status: 'evaluating' | 'graded', score?: number) => {
    const updates: any = { status };
    if (score !== undefined) updates.score = score;
    return await supabase!.from('exam_submissions').update(updates).eq('id', submissionId);
  },
  queueExamEvaluations: async (examId: string) => {
    return await supabase!.from('exam_submissions').update({ status: 'evaluating' }).eq('exam_id', examId).eq('status', 'submitted').select();
  },
  getPendingEvaluations: async () => {
    return await supabase!.from('exam_submissions').select('*, exams(title, type)').eq('status', 'evaluating');
  },

  // Exam Answers
  saveExamAnswer: async (answer: Omit<ExamAnswer, 'id' | 'created_at'>) => {
    return await supabase!.from('exam_answers').insert(answer);
  },
  updateExamAnswer: async (id: string, updates: Partial<ExamAnswer>) => {
    return await supabase!.from('exam_answers').update(updates).eq('id', id);
  },
  getSubmissionAnswers: async (submissionId: string) => {
    return await supabase!.from('exam_answers').select('*, exam_questions(*)').eq('submission_id', submissionId);
  },
  uploadAnswerFile: async (file: File, _submissionId: string, _questionId: string) => {
    return uploadFile(file);
  },
  
  // Study Resources
  getApprovedResources: async () => {
    return await supabase!.from('study_resources').select('*, uploader:profiles(full_name, email)').eq('status', 'approved').order('created_at', { ascending: false });
  },
  
  getPendingResources: async () => {
    return await supabase!.from('study_resources').select('*, uploader:profiles(full_name, email)').eq('status', 'pending').order('created_at', { ascending: true });
  },
  
  getAllResources: async () => {
    return await supabase!.from('study_resources').select('*, uploader:profiles(full_name, email)').order('created_at', { ascending: false });
  },
  
  uploadStudyResourceFile: async (file: File) => {
    return uploadFile(file);
  },
  
  submitStudyResource: async (resource: Omit<StudyResource, 'id' | 'created_at' | 'status' | 'uploader'>) => {
    return await supabase!.from('study_resources').insert(resource);
  },
  
  updateResourceStatus: async (id: string, status: 'approved' | 'rejected') => {
    const { error } = await supabase!.from('study_resources').update({ status }).eq('id', id);
    if (error) return { error };
    
    // Reward points for approval
    if (status === 'approved') {
      const { data: resource } = await supabase!.from('study_resources').select('uploader_id').eq('id', id).single();
      if (resource?.uploader_id) {
        const { data: profile } = await supabase!.from('profiles').select('points').eq('id', resource.uploader_id).single();
        if (profile) {
          await supabase!.from('profiles').update({ points: (profile.points || 0) + 50 }).eq('id', resource.uploader_id);
        }
      }
    }
    return { error: null };
  },

  // Courses Module
  getLocalCourses: (): Course[] => {
    try {
      const stored = localStorage.getItem('study_mate_custom_courses');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  },

  saveLocalCourses: (courses: Course[]) => {
    try {
      localStorage.setItem('study_mate_custom_courses', JSON.stringify(courses));
    } catch (e) {
      console.warn('Failed to save to localStorage:', e);
    }
  },

  getCourses: async (): Promise<Course[]> => {
    try {
      if (supabase) {
        const { data, error } = await supabase
          .from('courses')
          .select('*, sections:course_sections(*, resources:course_resources(*), lessons:course_lessons(*, resources:course_resources(*))), resources:course_resources(*)')
          .order('created_at', { ascending: false });

        if (error) throw error;
        if (data) {
          const formatted = data.map((course: any) => ({
            ...course,
            sections: (course.sections || []).sort((a: any, b: any) => a.order_index - b.order_index).map((s: any) => ({
              ...s,
              lessons: (s.lessons || []).sort((la: any, lb: any) => la.order_index - lb.order_index)
            }))
          }));
          return withPlaylists(await withLessonOutline(formatted));
        }
      }
    } catch (e) {
      // With a real backend, never substitute demo content for real courses.
      console.warn('Courses query failed:', e);
      if (supabase) return [];
    }

    const custom = dataService.getLocalCourses();
    return [...custom, ...INITIAL_DEMO_COURSES];
  },

  getCourseById: async (id: string): Promise<Course | null> => {
    try {
      if (supabase) {
        const { data, error } = await supabase
          .from('courses')
          .select('*, sections:course_sections(*, resources:course_resources(*), lessons:course_lessons(*, resources:course_resources(*))), resources:course_resources(*)')
          .eq('id', id)
          .maybeSingle();

        if (!error && data) {
          const sortedSections = (data.sections || []).sort((a: any, b: any) => a.order_index - b.order_index).map((s: any) => ({
            ...s,
            lessons: (s.lessons || []).sort((la: any, lb: any) => la.order_index - lb.order_index)
          }));
          const [withOutline] = await withPlaylists(await withLessonOutline([{ ...data, sections: sortedSections }]));
          return withOutline;
        }
      }
    } catch (e) {
      console.warn('Failed to load course from Supabase:', e);
    }
    if (supabase) return null;

    const all = [...dataService.getLocalCourses(), ...INITIAL_DEMO_COURSES];
    return all.find((c) => c.id === id) || null;
  },

  /**
   * Creates or updates a course with its sections, lessons and newly added resources.
   * The editor gives new rows temporary ids (sec-…, les-…, res-…); those get real UUIDs here.
   * When editing, sections and lessons removed in the editor are deleted.
   */
  createCourse: async (courseData: Partial<Course>): Promise<{ data: Course | null; error: any }> => {
    const isUuid = (v?: string | null) => !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
    const isEdit = isUuid(courseData.id);
    const courseId = isEdit ? courseData.id! : crypto.randomUUID();
    const idMap = new Map<string, string>();
    const realId = (tmp?: string | null) => {
      if (tmp && isUuid(tmp)) return tmp;
      const key = tmp || `tmp-${idMap.size}`;
      if (!idMap.has(key)) idMap.set(key, crypto.randomUUID());
      return idMap.get(key)!;
    };

    const sections = (courseData.sections || []).map((sec, si) => {
      const secId = realId(sec.id);
      return {
        ...sec,
        id: secId,
        course_id: courseId,
        order_index: sec.order_index ?? si,
        lessons: (sec.lessons || []).map((les, li) => ({ ...les, id: realId(les.id), section_id: secId, course_id: courseId, order_index: les.order_index ?? li })),
      };
    });

    const course: Course = {
      ...(courseData as Course),
      id: courseId,
      title: courseData.title || 'Untitled Course',
      slug: courseData.slug || (courseData.title ? courseData.title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'course'),
      description: courseData.description || '',
      instructor_name: courseData.instructor_name || 'Instructor',
      instructor_title: courseData.instructor_title || 'Lead Educator',
      instructor_avatar: courseData.instructor_avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
      thumbnail_url: courseData.thumbnail_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80',
      category: courseData.category || 'General',
      level: courseData.level || 'all_levels',
      duration: courseData.duration || '3 hours',
      sections,
      resources: courseData.resources || [],
      updated_at: new Date().toISOString(),
    };

    if (!supabase) {
      const local = dataService.getLocalCourses().filter((c) => c.id !== courseId);
      dataService.saveLocalCourses([course, ...local]);
      return { data: course, error: null };
    }

    try {
      const row = {
        id: courseId,
        title: course.title,
        description: course.description,
        instructor_name: course.instructor_name,
        instructor_title: course.instructor_title,
        thumbnail_url: course.thumbnail_url,
        category: course.category,
        level: course.level,
        // Empty means "no change": the database keeps playlist links in course_playlists.
        youtube_playlist_url: courseData.youtube_playlist_url || null,
        youtube_playlist_id: courseData.youtube_playlist_id || null,
        duration: course.duration,
        updated_at: course.updated_at,
      };
      // Safety net: never wipe every lesson in one save (e.g. if the editor loaded empty).
      if (isEdit && sections.every((sec) => sec.lessons.length === 0)) {
        const { count } = await supabase.from('course_lessons').select('id', { count: 'exact', head: true }).eq('course_id', courseId);
        if ((count ?? 0) > 0) {
          throw new Error('This save would remove every lesson, so nothing was changed. Reopen the course and try again.');
        }
      }
      const { error: courseError } = isEdit
        ? await supabase.from('courses').update(row).eq('id', courseId)
        : await supabase.from('courses').insert({ ...row, slug: course.slug, instructor_avatar: course.instructor_avatar, is_published: true });
      if (courseError) throw courseError;

      if (sections.length > 0) {
        const { error } = await supabase.from('course_sections').upsert(
          sections.map((sec) => ({ id: sec.id, course_id: courseId, title: sec.title, order_index: sec.order_index }))
        );
        if (error) throw error;
      }
      const lessons = sections.flatMap((sec) => sec.lessons);
      if (lessons.length > 0) {
        const { error } = await supabase.from('course_lessons').upsert(
          lessons.map((les) => ({
            id: les.id,
            section_id: les.section_id,
            course_id: courseId,
            title: les.title,
            description: les.description ?? '',
            youtube_video_id: les.youtube_video_id || null,
            youtube_video_url: les.youtube_video_url || null,
            video_url: les.video_url || null,
            transcript: les.transcript || null,
            duration_seconds: les.duration_seconds ?? 0,
            order_index: les.order_index,
            is_preview: !!les.is_preview,
          }))
        );
        if (error) throw error;
      }

      if (isEdit) {
        // Remove lessons and sections that were deleted in the editor.
        const keepLessons = new Set(lessons.map((l) => l.id));
        const keepSections = new Set(sections.map((sec) => sec.id));
        const [{ data: dbLessons }, { data: dbSections }] = await Promise.all([
          supabase.from('course_lessons').select('id').eq('course_id', courseId),
          supabase.from('course_sections').select('id').eq('course_id', courseId),
        ]);
        const goneLessons = (dbLessons ?? []).map((r: { id: string }) => r.id).filter((id) => !keepLessons.has(id));
        const goneSections = (dbSections ?? []).map((r: { id: string }) => r.id).filter((id) => !keepSections.has(id));
        if (goneLessons.length) {
          const { error } = await supabase.from('course_lessons').delete().in('id', goneLessons);
          if (error) throw error;
        }
        if (goneSections.length) {
          const { error } = await supabase.from('course_sections').delete().in('id', goneSections);
          if (error) throw error;
        }
      }

      // Resources added in the editor (temporary ids) are inserted; existing ones are left as they are.
      const newResources = (courseData.resources || []).filter((r) => !isUuid(r.id) && r.file_url && !r.file_url.startsWith('blob:'));
      if (newResources.length) {
        const { error } = await supabase.from('course_resources').insert(
          newResources.map((r) => ({ course_id: courseId, title: r.title, resource_type: r.resource_type, file_url: r.file_url, file_size: r.file_size }))
        );
        if (error) throw error;
      }

      const saved = await dataService.getCourseById(courseId);
      return { data: saved ?? course, error: null };
    } catch (e) {
      console.warn('Course save failed:', e);
      return { data: null, error: e };
    }
  },

  updateLessonTranscript: async (lessonId: string, transcript: string): Promise<{ error: any }> => {
    try {
      // First try dedicated server endpoint
      const resp = await fetch('/api/transcripts/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ lessonId, transcript }),
      });
      if (resp.ok) {
        return { error: null };
      }
    } catch (apiErr) {
      console.warn('API /api/transcripts/save error, attempting direct PostgREST update:', apiErr);
    }

    try {
      if (supabase) {
        const { error } = await supabase
          .from('course_lessons')
          .update({ transcript: transcript && transcript.trim().length > 0 ? transcript.trim() : null })
          .eq('id', lessonId);
        if (error) throw error;
        return { error: null };
      }
    } catch (e: any) {
      console.warn('Supabase updateLessonTranscript error:', e);
      return { error: e };
    }
    return { error: null };
  },

  deleteLessonTranscript: async (lessonId: string): Promise<{ error: any }> => {
    try {
      const resp = await fetch('/api/transcripts/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ lessonId }),
      });
      if (resp.ok) {
        return { error: null };
      }
    } catch (apiErr) {
      console.warn('API /api/transcripts/delete error, attempting direct PostgREST update:', apiErr);
    }

    try {
      if (supabase) {
        const { error } = await supabase
          .from('course_lessons')
          .update({ transcript: null })
          .eq('id', lessonId);
        if (error) throw error;
        return { error: null };
      }
    } catch (e: any) {
      console.warn('Supabase deleteLessonTranscript error:', e);
      return { error: e };
    }
    return { error: null };
  },

  autoGenerateTranscript: async ({
    lessonId,
    videoId,
    videoUrl,
    title,
    courseTitle,
    durationSeconds,
    language = 'auto',
  }: {
    lessonId?: string;
    videoId?: string;
    videoUrl?: string;
    title?: string;
    courseTitle?: string;
    durationSeconds?: number;
    language?: string;
  }): Promise<{
    success: boolean;
    cues: TranscriptCue[];
    metadata: TranscriptMetadata;
    rawTranscript: string;
    error?: any;
  }> => {
    try {
      const res = await fetch('/api/transcripts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lessonId,
          videoId,
          videoUrl,
          title,
          courseTitle,
          durationSeconds,
          language,
        }),
      });

      if (!res.ok) {
        throw new Error(`Transcript generation failed with status ${res.status}`);
      }

      const data = await res.json();
      return {
        success: data.success,
        cues: data.cues || [],
        metadata: {
          isMachineGenerated: data.isMachineGenerated ?? true,
          engine: data.engine || 'studymate-asr',
          detectedLanguage: data.detectedLanguage || 'en',
          languageName: data.languageName || (data.detectedLanguage === 'bn' ? 'বাংলা (Bengali)' : 'English'),
          availableLanguages: data.availableLanguages || [],
          generatedAt: data.generatedAt,
        },
        rawTranscript: data.rawTranscript || JSON.stringify(data),
      };
    } catch (err: any) {
      console.error('[dataService.autoGenerateTranscript] Error:', err);
      return {
        success: false,
        cues: [],
        metadata: {
          isMachineGenerated: false,
          detectedLanguage: 'en',
          languageName: 'English',
        },
        rawTranscript: '',
        error: err.message,
      };
    }
  },

  getTranscriptLanguages: async (videoIdOrUrl?: string) => {
    try {
      const url = videoIdOrUrl
        ? `/api/transcripts/languages?videoId=${encodeURIComponent(videoIdOrUrl)}`
        : '/api/transcripts/languages';
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return data.availableLanguages || [];
    } catch {
      return [
        { code: 'bn', name: 'বাংলা (Bengali)', isAsr: true },
        { code: 'en', name: 'English', isAsr: true },
      ];
    }
  },

  deleteCourse: async (courseId: string) => {
    const local = dataService.getLocalCourses();
    dataService.saveLocalCourses(local.filter((c) => c.id !== courseId));

    try {
      if (supabase) {
        await supabase.from('courses').delete().eq('id', courseId);
      }
    } catch (e) {
      console.warn('Supabase delete error:', e);
    }
    return { error: null };
  },

  uploadCourseResourceFile: async (file: File) => {
    return uploadFile(file);
  },

  addCourseResource: async (resource: Omit<CourseResource, 'id' | 'created_at'>): Promise<{ data: CourseResource | null; error: any }> => {
    const newRes: CourseResource = {
      ...resource,
      id: `res-${Date.now()}`,
      created_at: new Date().toISOString()
    };

    // Update in local courses if found; clone from demo if needed
    let local = dataService.getLocalCourses();
    let courseMatch = local.find(c => c.id === resource.course_id);
    if (!courseMatch) {
      const demoMatch = INITIAL_DEMO_COURSES.find(c => c.id === resource.course_id);
      if (demoMatch) {
        courseMatch = JSON.parse(JSON.stringify(demoMatch));
        local = [...local, courseMatch!];
      }
    }

    if (courseMatch) {
      if (newRes.lesson_id && courseMatch.sections) {
        courseMatch.sections = courseMatch.sections.map(s => ({
          ...s,
          lessons: (s.lessons || []).map(l => {
            if (l.id === newRes.lesson_id) {
              return { ...l, resources: [...(l.resources || []), newRes] };
            }
            return l;
          })
        }));
      } else if (newRes.section_id && courseMatch.sections) {
        courseMatch.sections = courseMatch.sections.map(s => {
          if (s.id === newRes.section_id) {
            return { ...s, resources: [...(s.resources || []), newRes] };
          }
          return s;
        });
        courseMatch.resources = [...(courseMatch.resources || []), newRes];
      } else {
        courseMatch.resources = [...(courseMatch.resources || []), newRes];
      }
      const updatedAll = local.map(c => c.id === resource.course_id ? courseMatch! : c);
      dataService.saveLocalCourses(updatedAll);
    }

    try {
      if (supabase) {
        const payload: any = {
          id: newRes.id,
          course_id: newRes.course_id,
          lesson_id: newRes.lesson_id || null,
          title: newRes.title,
          description: newRes.description,
          resource_type: newRes.resource_type,
          file_url: newRes.file_url,
          file_size: newRes.file_size,
          uploader_id: newRes.uploader_id
        };
        if (newRes.section_id) {
          payload.section_id = newRes.section_id;
        }
        const { error } = await supabase.from('course_resources').insert(payload);
        if (error && newRes.section_id) {
          delete payload.section_id;
          await supabase.from('course_resources').insert(payload);
        }
      }
    } catch (e) {
      console.warn('Supabase course_resource insert warning:', e);
    }

    return { data: newRes, error: null };
  },

  updateCourseResource: async (
    courseId: string,
    resourceId: string,
    updates: Partial<CourseResource>
  ): Promise<{ data: CourseResource | null; error: any }> => {
    let local = dataService.getLocalCourses();
    let courseMatch = local.find(c => c.id === courseId);
    if (!courseMatch) {
      const demoMatch = INITIAL_DEMO_COURSES.find(c => c.id === courseId);
      if (demoMatch) {
        courseMatch = JSON.parse(JSON.stringify(demoMatch));
        local = [...local, courseMatch!];
      }
    }

    if (!courseMatch) {
      return { data: null, error: new Error('Course not found') };
    }

    // Find the resource anywhere in the course
    let targetResource: CourseResource | null = null;
    if (courseMatch.resources) {
      const found = courseMatch.resources.find(r => r.id === resourceId);
      if (found) targetResource = { ...found };
    }
    if (!targetResource && courseMatch.sections) {
      for (const s of courseMatch.sections) {
        if (s.resources) {
          const found = s.resources.find(r => r.id === resourceId);
          if (found) {
            targetResource = { ...found };
            break;
          }
        }
      }
    }
    if (!targetResource && courseMatch.sections) {
      for (const s of courseMatch.sections) {
        for (const l of s.lessons || []) {
          if (l.resources) {
            const found = l.resources.find(r => r.id === resourceId);
            if (found) {
              targetResource = { ...found };
              break;
            }
          }
        }
      }
    }

    if (!targetResource) {
      targetResource = {
        id: resourceId,
        course_id: courseId,
        title: updates.title || 'Updated Resource',
        file_url: updates.file_url || '',
        resource_type: updates.resource_type || 'pdf'
      };
    }

    // Merge updates
    const mergedResource: CourseResource = {
      ...targetResource,
      ...updates,
      id: resourceId,
      course_id: courseId
    };

    // Remove old resource from everywhere
    courseMatch.resources = (courseMatch.resources || []).filter(r => r.id !== resourceId);
    if (courseMatch.sections) {
      courseMatch.sections = courseMatch.sections.map(s => ({
        ...s,
        resources: (s.resources || []).filter(r => r.id !== resourceId),
        lessons: (s.lessons || []).map(l => ({
          ...l,
          resources: (l.resources || []).filter(r => r.id !== resourceId)
        }))
      }));
    }

    // Place into new destination:
    if (mergedResource.lesson_id) {
      if (courseMatch.sections) {
        courseMatch.sections = courseMatch.sections.map(s => ({
          ...s,
          lessons: (s.lessons || []).map(l => {
            if (l.id === mergedResource.lesson_id) {
              return { ...l, resources: [...(l.resources || []), mergedResource] };
            }
            return l;
          })
        }));
      }
    } else if (mergedResource.section_id) {
      if (courseMatch.sections) {
        courseMatch.sections = courseMatch.sections.map(s => {
          if (s.id === mergedResource.section_id) {
            return { ...s, resources: [...(s.resources || []), mergedResource] };
          }
          return s;
        });
      }
      courseMatch.resources = [...(courseMatch.resources || []), mergedResource];
    } else {
      courseMatch.resources = [...(courseMatch.resources || []), mergedResource];
    }

    const updatedAll = local.map(c => c.id === courseId ? courseMatch! : c);
    dataService.saveLocalCourses(updatedAll);

    try {
      if (supabase) {
        await supabase
          .from('course_resources')
          .update({
            title: mergedResource.title,
            description: mergedResource.description,
            resource_type: mergedResource.resource_type,
            section_id: mergedResource.section_id || null,
            lesson_id: mergedResource.lesson_id || null
          })
          .eq('id', resourceId);
      }
    } catch (e) {
      console.warn('Supabase update course_resource error:', e);
    }

    return { data: mergedResource, error: null };
  },

  deleteCourseResource: async (
    courseId: string,
    resourceId: string
  ): Promise<{ success: boolean; error: any }> => {
    let local = dataService.getLocalCourses();
    let courseMatch = local.find(c => c.id === courseId);
    if (!courseMatch) {
      const demoMatch = INITIAL_DEMO_COURSES.find(c => c.id === courseId);
      if (demoMatch) {
        courseMatch = JSON.parse(JSON.stringify(demoMatch));
        local = [...local, courseMatch!];
      }
    }

    if (courseMatch) {
      courseMatch.resources = (courseMatch.resources || []).filter(r => r.id !== resourceId);
      if (courseMatch.sections) {
        courseMatch.sections = courseMatch.sections.map(s => ({
          ...s,
          resources: (s.resources || []).filter(r => r.id !== resourceId),
          lessons: (s.lessons || []).map(l => ({
            ...l,
            resources: (l.resources || []).filter(r => r.id !== resourceId)
          }))
        }));
      }
      const updatedAll = local.map(c => c.id === courseId ? courseMatch! : c);
      dataService.saveLocalCourses(updatedAll);
    }

    try {
      if (supabase) {
        await supabase.from('course_resources').delete().eq('id', resourceId);
      }
    } catch (e) {
      console.warn('Supabase delete course_resource error:', e);
    }

    return { success: true, error: null };
  },

  getUserCourseProgress: async (userId: string, courseId: string): Promise<UserCourseProgress | null> => {
    const localKey = `study_mate_progress_${userId}_${courseId}`;
    try {
      if (supabase) {
        const { data, error } = await supabase
          .from('course_user_progress')
          .select('*')
          .eq('user_id', userId)
          .eq('course_id', courseId)
          .maybeSingle();

        if (!error && data) {
          return {
            ...data,
            completed_lessons: Array.isArray(data.completed_lessons) ? data.completed_lessons : [],
          };
        }
      }
    } catch (e) {
      console.warn('Progress fetch warning:', e);
    }

    try {
      const stored = localStorage.getItem(localKey);
      return stored ? JSON.parse(stored) : { user_id: userId, course_id: courseId, completed_lessons: [] };
    } catch {
      return { user_id: userId, course_id: courseId, completed_lessons: [] };
    }
  },

  toggleLessonProgress: async (userId: string, courseId: string, lessonId: string): Promise<UserCourseProgress> => {
    const current = (await dataService.getUserCourseProgress(userId, courseId)) || {
      user_id: userId,
      course_id: courseId,
      completed_lessons: [],
    };

    const isDone = current.completed_lessons.includes(lessonId);
    const updatedLessons = isDone
      ? current.completed_lessons.filter((id) => id !== lessonId)
      : [...current.completed_lessons, lessonId];

    const updated: UserCourseProgress = {
      ...current,
      user_id: userId,
      course_id: courseId,
      completed_lessons: updatedLessons,
      last_lesson_id: lessonId,
      updated_at: new Date().toISOString(),
    };

    const localKey = `study_mate_progress_${userId}_${courseId}`;
    try {
      localStorage.setItem(localKey, JSON.stringify(updated));
    } catch {}

    if (!isDone) {
      try {
        const { data: profile } = await supabase!.from('profiles').select('points').eq('id', userId).single();
        if (profile) {
          await supabase!.from('profiles').update({ points: (profile.points || 0) + 15 }).eq('id', userId);
        }
      } catch {}
    }

    try {
      if (supabase) {
        await supabase.from('course_user_progress').upsert({
          user_id: userId,
          course_id: courseId,
          completed_lessons: updatedLessons,
          last_lesson_id: lessonId,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,course_id' });
      }
    } catch (e) {
      console.warn('Supabase progress upsert warning:', e);
    }

    return updated;
  },

  getLessonNote: async (userId: string, lessonId: string): Promise<string> => {
    const localKey = `study_mate_note_${userId}_${lessonId}`;
    try {
      if (supabase) {
        const { data } = await supabase
          .from('course_lesson_notes')
          .select('note_text')
          .eq('user_id', userId)
          .eq('lesson_id', lessonId)
          .maybeSingle();
        if (data?.note_text) return data.note_text;
      }
    } catch {}

    return localStorage.getItem(localKey) || '';
  },

  saveLessonNote: async (userId: string, lessonId: string, noteText: string): Promise<void> => {
    const localKey = `study_mate_note_${userId}_${lessonId}`;
    try {
      localStorage.setItem(localKey, noteText);
    } catch {}

    try {
      if (supabase) {
        await supabase.from('course_lesson_notes').upsert({
          user_id: userId,
          lesson_id: lessonId,
          note_text: noteText,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,lesson_id' });
      }
    } catch {}
  },

  // --- COURSE ENROLLMENT METHODS ---
  getCourseEnrollment: async (courseId: string, userId: string): Promise<CourseEnrollment | null> => {
    try {
      if (supabase) {
        const { data, error } = await supabase
          .from('course_enrollments')
          .select('*')
          .eq('course_id', courseId)
          .eq('user_id', userId)
          .maybeSingle();
        if (!error && data) return data;
      }
    } catch (e) {
      console.warn('Failed to fetch course enrollment:', e);
    }
    try {
      const stored = localStorage.getItem(`study_mate_enrollment_${courseId}_${userId}`);
      if (stored) return JSON.parse(stored);
    } catch {}
    return null;
  },

  submitEnrollment: async (
    enrollmentData: Partial<CourseEnrollment>
  ): Promise<{ data: CourseEnrollment | null; error: any }> => {
    const payload: any = {
      course_id: enrollmentData.course_id!,
      user_id: enrollmentData.user_id!,
      status: 'pending',
      payment_method: enrollmentData.payment_method || 'bKash',
      transaction_id: enrollmentData.transaction_id || '',
      sender_number: enrollmentData.sender_number || '',
      amount: enrollmentData.amount || 0,
      proof_url: enrollmentData.proof_url || null,
      student_notes: enrollmentData.student_notes || null,
      updated_at: new Date().toISOString(),
    };

    // Only supply id if it is a valid UUID, otherwise allow PostgreSQL gen_random_uuid() to auto-generate
    if (enrollmentData.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(enrollmentData.id)) {
      payload.id = enrollmentData.id;
    }

    try {
      if (supabase) {
        let savedData: any = null;

        // Try standard upsert with onConflict
        const { data, error } = await supabase
          .from('course_enrollments')
          .upsert(payload, { onConflict: 'user_id,course_id' })
          .select()
          .single();

        if (!error && data) {
          savedData = data;
        } else {
          // If onConflict upsert failed, gracefully check existing record and update/insert
          console.warn('Upsert onConflict error, attempting fallback update/insert:', error);
          const { data: existing } = await supabase
            .from('course_enrollments')
            .select('id')
            .eq('user_id', payload.user_id)
            .eq('course_id', payload.course_id)
            .maybeSingle();

          if (existing?.id) {
            const updateRes = await supabase
              .from('course_enrollments')
              .update(payload)
              .eq('id', existing.id)
              .select()
              .single();
            if (updateRes.error) throw updateRes.error;
            savedData = updateRes.data;
          } else {
            const insertRes = await supabase
              .from('course_enrollments')
              .insert(payload)
              .select()
              .single();
            if (insertRes.error) throw insertRes.error;
            savedData = insertRes.data;
          }
        }

        try {
          localStorage.setItem(
            `study_mate_enrollment_${payload.course_id}_${payload.user_id}`,
            JSON.stringify(savedData)
          );
        } catch {}

        return { data: savedData as CourseEnrollment, error: null };
      }
    } catch (e: any) {
      console.error('Supabase enrollment submission failed:', e);
      return { data: null, error: e };
    }

    return { data: payload as CourseEnrollment, error: null };
  },

  getPendingEnrollmentCount: async (): Promise<number> => {
    try {
      if (supabase) {
        const { count, error } = await supabase
          .from('course_enrollments')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending');
        if (!error && typeof count === 'number') return count;
      }
    } catch {}
    return 0;
  },

  getAllEnrollments: async (statusFilter?: string): Promise<CourseEnrollment[]> => {
    try {
      if (supabase) {
        let query = supabase
          .from('course_enrollments')
          .select('*, user:profiles!course_enrollments_user_id_fkey(id, email, full_name, avatar_url), course:courses(id, title, thumbnail_url, price, currency)')
          .order('created_at', { ascending: false });

        if (statusFilter && statusFilter !== 'all') {
          query = query.eq('status', statusFilter);
        }

        const { data, error } = await query;
        if (!error && data) return data as CourseEnrollment[];

        // If join failed, fallback to plain select and manual enrichment
        console.warn('PostgREST relation join query returned error, falling back to manual enrichment:', error);
        let simpleQuery = supabase
          .from('course_enrollments')
          .select('*')
          .order('created_at', { ascending: false });

        if (statusFilter && statusFilter !== 'all') {
          simpleQuery = simpleQuery.eq('status', statusFilter);
        }

        const { data: rawEnrollments, error: rawError } = await simpleQuery;
        if (!rawError && rawEnrollments && rawEnrollments.length > 0) {
          const courseIds = Array.from(new Set(rawEnrollments.map((e: any) => e.course_id)));
          const userIds = Array.from(new Set(rawEnrollments.map((e: any) => e.user_id)));

          const [coursesRes, profilesRes] = await Promise.all([
            supabase.from('courses').select('id, title, thumbnail_url, price, currency').in('id', courseIds),
            supabase.from('profiles').select('id, email, full_name, avatar_url').in('id', userIds),
          ]);

          const courseMap = new Map((coursesRes.data || []).map((c: any) => [c.id, c]));
          const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));

          return rawEnrollments.map((e: any) => ({
            ...e,
            course: courseMap.get(e.course_id) || { id: e.course_id, title: 'Course' },
            user: profileMap.get(e.user_id) || { id: e.user_id, email: 'Student' },
          })) as CourseEnrollment[];
        }
        if (rawEnrollments) return rawEnrollments as CourseEnrollment[];
      }
    } catch (e) {
      console.warn('Failed to load enrollments from Supabase:', e);
    }
    return [];
  },

  uploadEnrollmentProof: async (file: File): Promise<{ url: string | null; error: any }> => {
    return dataService.uploadCourseResourceFile(file);
  },

  updateEnrollmentStatus: async (
    enrollmentId: string,
    status: 'approved' | 'rejected' | 'pending',
    adminNotes?: string,
    adminUserId?: string,
    courseId?: string
  ): Promise<{ success: boolean; error?: any }> => {
    const updates: any = {
      status,
      admin_notes: adminNotes || '',
      updated_at: new Date().toISOString(),
    };
    if (status === 'approved') {
      updates.approved_at = new Date().toISOString();
      if (adminUserId) updates.approved_by = adminUserId;
    }

    try {
      if (supabase) {
        const { error } = await supabase
          .from('course_enrollments')
          .update(updates)
          .eq('id', enrollmentId);
        if (error) throw error;

        // If approved and courseId provided, increment enrolled_count
        if (status === 'approved' && courseId) {
          try {
            const { data: c } = await supabase
              .from('courses')
              .select('enrolled_count')
              .eq('id', courseId)
              .single();
            if (c) {
              await supabase
                .from('courses')
                .update({ enrolled_count: (c.enrolled_count || 0) + 1 })
                .eq('id', courseId);
            }
          } catch {}
        }
        return { success: true };
      }
    } catch (e: any) {
      console.error('Failed to update enrollment status:', e);
      return { success: false, error: e };
    }
    return { success: true };
  },

  assignCourseToUser: async (
    userId: string,
    courseId: string,
    adminUserId?: string,
    adminNotes?: string
  ): Promise<{ data: CourseEnrollment | null; error: any }> => {
    const now = new Date().toISOString();
    const payload: any = {
      user_id: userId,
      course_id: courseId,
      status: 'approved',
      payment_method: 'Admin Assigned',
      transaction_id: `ADMIN-${Date.now().toString(36).toUpperCase()}`,
      sender_number: 'Admin',
      amount: 0,
      admin_notes: (adminNotes || '').trim() || 'Assigned directly by admin.',
      approved_at: now,
      approved_by: adminUserId || null,
      updated_at: now,
    };

    try {
      if (supabase) {
        const { data: existing } = await supabase
          .from('course_enrollments')
          .select('id, status')
          .eq('user_id', userId)
          .eq('course_id', courseId)
          .maybeSingle();

        let saved: any = null;
        if (existing?.id) {
          const { data, error } = await supabase
            .from('course_enrollments')
            .update({
              status: 'approved',
              admin_notes: payload.admin_notes,
              approved_at: now,
              approved_by: adminUserId || null,
              updated_at: now,
            })
            .eq('id', existing.id)
            .select()
            .single();
          if (error) throw error;
          saved = data;
        } else {
          const { data, error } = await supabase
            .from('course_enrollments')
            .insert(payload)
            .select()
            .single();
          if (error) throw error;
          saved = data;
        }

        return { data: saved as CourseEnrollment, error: null };
      }
    } catch (e: any) {
      console.error('Failed to assign course to user:', e);
      return { data: null, error: e };
    }
    return { data: null, error: null };
  },
};
