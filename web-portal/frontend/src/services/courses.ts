/** Course API Service */
import apiClient from './api';
import type { BackgroundKey, IconKey } from '../constants/coursePresets';

export interface Courses {
  id: string;
  code: string;
  name: string;
  lecturerName: string;
  /** "1/2026" */
  semester?: string | null;
  imageUrl: string | null;
  backgroundKey: BackgroundKey | null;
  iconKey: IconKey | null;
}

export interface Announcement {
  id: string;
  message: string;
  createdAt: string;
  authorName: string;
}

export interface CreateAnnouncementPayload {
  message: string;
}

export interface UpdateAnnouncementPayload {
  message: string;
}

export interface CourseDetail extends Courses {
  announcementIds: string[] | null;
  announcements: Announcement[];
}

export interface CreateCoursePayload {
  code: string;
  name: string;
  lecturerName: string;
  semester?: string | null;
  imageUrl?: string | null;
  backgroundKey?: BackgroundKey | null;
  iconKey?: IconKey | null;
  // createdBy จะถูกดึงจาก JWT token ใน backend แทน
}

interface CoursesApiResponse {
  id: string;
  code: string;
  name: string;
  lecturer_name?: string;
  semester?: string | null;
  image_url?: string | null;
  lecturerName?: string;
  imageUrl?: string | null;
  background_key?: BackgroundKey | null;
  icon_key?: IconKey | null;
  backgroundKey?: BackgroundKey | null;
  iconKey?: IconKey | null;
  announcement_ids?: string[] | null;
  announcementIds?: string[] | null;
  announcements?: {
    id: string;
    message: string;
    created_at?: string;
    createdAt?: string;
    author_name?: string;
    authorName?: string;
  }[];
}

/** `GET /api/courses/{id}/students` — EnrolledStudentResponse */
export interface EnrolledStudent {
  id: string;
  name: string;
  email: string;
  studentId: string | null;
  roleInCourse: 'student' | 'ta';
  enrolledAt: string;
  /** lab ล่าสุดของวิชานี้ที่เคยเปิด */
  lastLab: string | null;
  /** เคย login แล้ว (false = อาจารย์เพิ่มรอไว้) */
  signedIn: boolean;
}

/** คนที่มีบัญชีแล้วใส่แค่ studentId หรือ email ก็พอ */
export interface StudentInput {
  studentId: string;
  name: string;
  email: string;
}

export interface StudentsAdded {
  added: number;
  alreadyEnrolled: number;
  /** index = ลำดับที่ส่งไป เริ่มที่ 0 */
  errors: { index: number; message: string }[];
}

/** คาบที่อนุมัติแล้ว */
export interface CourseSession {
  id: string;
  startsAt: string;
  endsAt: string;
  labId: string | null;
  labTitle: string | null;
  labImageId: string;
  room: string | null;
  online: boolean;
}

/** `GET /api/courses/{id}/overview` */
export interface CourseOverview {
  students: number;
  labs: number;
  sessions: CourseSession[];
  awsCostUsd: number;
}

const listCourses = async (archived: boolean): Promise<Courses[]> => {
  const response = await apiClient.get<CoursesApiResponse[]>('/courses', { params: archived ? { archived } : {} });
  return (response as unknown as CoursesApiResponse[]).map((course) => ({
    id: course.id,
    code: course.code,
    name: course.name,
    lecturerName: course.lecturerName ?? course.lecturer_name ?? '',
    semester: course.semester ?? null,
    imageUrl: course.imageUrl ?? course.image_url ?? null,
    backgroundKey: course.backgroundKey ?? course.background_key ?? null,
    iconKey: course.iconKey ?? course.icon_key ?? null,
  }));
};

export const coursesService = {
  getAll: () => listCourses(false),
  /** วิชาที่ archive ไว้ ของผู้สอน */
  getArchived: () => listCourses(true),

  getById: async (id: string): Promise<CourseDetail> => {
    const response = await apiClient.get<CoursesApiResponse>(`/courses/${id}`);
    const course = response as unknown as CoursesApiResponse;
    
    return {
      id: course.id,
      code: course.code,
      name: course.name,
      lecturerName: course.lecturerName ?? course.lecturer_name ?? '',
      semester: course.semester ?? null,
      imageUrl: course.imageUrl ?? course.image_url ?? null,
      backgroundKey: course.backgroundKey ?? course.background_key ?? null,
      iconKey: course.iconKey ?? course.icon_key ?? null,
      announcementIds: course.announcementIds ?? course.announcement_ids ?? null,
      announcements: (course.announcements || []).map((ann) => ({
        id: ann.id,
        message: ann.message,
        createdAt: ann.createdAt ?? ann.created_at ?? '',
        authorName: ann.authorName ?? ann.author_name ?? '',
      })),
    };
  },

  create: async (payload: CreateCoursePayload): Promise<Courses> => {
    // Transform camelCase to snake_case for API
    const apiPayload = {
      code: payload.code,
      name: payload.name,
      lecturer_name: payload.lecturerName,
      semester: payload.semester || null,
      image_url: payload.imageUrl || null,
      background_key: payload.backgroundKey || null,
      icon_key: payload.iconKey || null,
      // created_by will be set from JWT token in backend
    };

    const response = await apiClient.post<CoursesApiResponse>('/courses', apiPayload);
    const course = response as unknown as CoursesApiResponse;
    
    return {
      id: course.id,
      code: course.code,
      name: course.name,
      lecturerName: course.lecturerName ?? course.lecturer_name ?? '',
      semester: course.semester ?? null,
      imageUrl: course.imageUrl ?? course.image_url ?? null,
      backgroundKey: course.backgroundKey ?? course.background_key ?? null,
      iconKey: course.iconKey ?? course.icon_key ?? null,
    };
  },

  update: async (id: string, payload: Partial<CreateCoursePayload>): Promise<CourseDetail> => {
    // Transform camelCase to snake_case for API
    const apiPayload: Record<string, any> = {};
    if (payload.code !== undefined) apiPayload.code = payload.code;
    if (payload.name !== undefined) apiPayload.name = payload.name;
    if (payload.lecturerName !== undefined) apiPayload.lecturer_name = payload.lecturerName;
    if (payload.semester !== undefined) apiPayload.semester = payload.semester;
    if (payload.imageUrl !== undefined) apiPayload.image_url = payload.imageUrl;
    if (payload.backgroundKey !== undefined) apiPayload.background_key = payload.backgroundKey;
    if (payload.iconKey !== undefined) apiPayload.icon_key = payload.iconKey;

    const response = await apiClient.patch<CoursesApiResponse>(`/courses/${id}`, apiPayload);
    const course = response as unknown as CoursesApiResponse;
    
    return {
      id: course.id,
      code: course.code,
      name: course.name,
      lecturerName: course.lecturerName ?? course.lecturer_name ?? '',
      semester: course.semester ?? null,
      imageUrl: course.imageUrl ?? course.image_url ?? null,
      backgroundKey: course.backgroundKey ?? course.background_key ?? null,
      iconKey: course.iconKey ?? course.icon_key ?? null,
      announcementIds: course.announcementIds ?? course.announcement_ids ?? null,
      announcements: (course.announcements || []).map((ann) => ({
        id: ann.id,
        message: ann.message,
        createdAt: ann.createdAt ?? ann.created_at ?? '',
        authorName: ann.authorName ?? ann.author_name ?? '',
      })),
    };
  },

  // Announcement APIs
  createAnnouncement: async (courseId: string, payload: CreateAnnouncementPayload): Promise<Announcement> => {
    const response = await apiClient.post<any>(`/courses/${courseId}/announcements`, {
      message: payload.message,
    });
    const announcement = response as any;
    
    return {
      id: announcement.id,
      message: announcement.message,
      createdAt: announcement.createdAt ?? announcement.created_at ?? '',
      authorName: announcement.authorName ?? announcement.author_name ?? '',
    };
  },

  updateAnnouncement: async (courseId: string, announcementId: string, payload: UpdateAnnouncementPayload): Promise<Announcement> => {
    const response = await apiClient.patch<any>(`/courses/${courseId}/announcements/${announcementId}`, {
      message: payload.message,
    });
    const announcement = response as any;
    
    return {
      id: announcement.id,
      message: announcement.message,
      createdAt: announcement.createdAt ?? announcement.created_at ?? '',
      authorName: announcement.authorName ?? announcement.author_name ?? '',
    };
  },

  deleteAnnouncement: async (courseId: string, announcementId: string): Promise<void> => {
    await apiClient.delete(`/courses/${courseId}/announcements/${announcementId}`);
  },

  // Enrolled students (instructor / admin)
  getStudents: async (courseId: string): Promise<EnrolledStudent[]> => {
    const response = await apiClient.get<EnrolledStudent[]>(`/courses/${courseId}/students`);
    return response as unknown as EnrolledStudent[];
  },

  addStudents: async (courseId: string, students: StudentInput[]): Promise<StudentsAdded> => {
    const response = await apiClient.post(`/courses/${courseId}/students`, { students });
    return response as unknown as StudentsAdded;
  },

  removeStudent: async (courseId: string, userId: string): Promise<void> => {
    await apiClient.delete(`/courses/${courseId}/students/${userId}`);
  },

  getOverview: async (courseId: string): Promise<CourseOverview> => {
    const response = await apiClient.get(`/courses/${courseId}/overview`);
    return response as unknown as CourseOverview;
  },

  /** ซ่อนจากทุกคน ข้อมูลไม่ถูกลบ */
  archive: async (courseId: string): Promise<void> => {
    await apiClient.post(`/courses/${courseId}/archive`);
  },

  restore: async (courseId: string): Promise<void> => {
    await apiClient.post(`/courses/${courseId}/restore`);
  },

  // Delete course
  deleteCourse: async (courseId: string): Promise<void> => {
    await apiClient.delete(`/courses/${courseId}`);
  },
};
