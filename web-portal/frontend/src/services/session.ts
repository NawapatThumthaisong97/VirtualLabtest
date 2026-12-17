/**
 * Session API Service
 *
 * session หนึ่งตัว = pod หนึ่งตัวบน Kubernetes ที่ SkyPilot สร้างให้จาก image
 * ของ lab นั้น การสร้างจึงใช้เวลาเป็นนาที (ต้อง schedule pod + pull image)
 * ไม่ใช่ request ที่ตอบกลับทันทีเหมือน endpoint อื่น
 */
import apiClient from './api';
import type { ApiResponse } from './lab';

/** พอร์ต -> URL ที่เปิดเข้าได้จริง เช่น { "8443": "http://100.73.174.96:8443" } */
export type SessionEndpoints = Record<string, string>;

/**
 * schema ฝั่ง backend ของ session ใช้ BaseModel ธรรมดา ไม่ใช่ CamelModel
 * เหมือน endpoint อื่น ๆ คีย์ที่ส่งกลับมาจึงเป็น snake_case ทั้งหมด
 * อย่าเผลอเขียนเป็น camelCase เพราะจะได้ undefined เงียบ ๆ
 */
export interface LabSession {
  session_id: string;
  cluster_name: string;
  lab_id: string;
  lab_title: string;
  image_repository: string;
  image_tag: string;
  endpoints: SessionEndpoints;
  status: string;
  started_at: string;
  expires_at: string | null;
  run_target: string | null;
  node_name: string | null;
}

/** `GET /sessions` — SessionResponse เท่าที่หน้า lab ใช้ */
interface SessionRow {
  id: string;
  lab_id: string | null;
  status: 'pending' | 'running' | 'stopped' | 'failed';
  endpoints: SessionEndpoints | null;
  is_cloud: boolean;
  node_name: string | null;
  sky_cluster_name: string | null;
  sky_job_id: number | null;
  started_at: string | null;
  expires_at: string | null;
  prelaunched_at: string | null;
  claimed_at: string | null;
  is_preview: boolean;
}

/** lab ที่นักศึกษาเปิดอยู่ — หน้าตาเดียวกันทั้งจาก POST และจากการกู้หลัง reload */
export interface ActiveLab {
  sessionId: string;
  ready: boolean;
  /** เครื่องพร้อมแล้ว กำลังโหลด image (ยังไม่ ready) */
  loading: boolean;
  startedAt: string | null;
  endpoints: SessionEndpoints;
  cloud: boolean;
  nodeName: string | null;
  expiresAt: string | null;
}

/** เครื่องที่ scheduler เปิดรอไว้แต่นักศึกษายังไม่กด Start และ preview ไม่นับว่าเปิด lab อยู่ */
export function findActiveLab(rows: SessionRow[], labId: string): ActiveLab | null {
  const mine = rows.filter(
    (s) =>
      s.lab_id === labId &&
      (s.status === 'running' || s.status === 'pending') &&
      !s.is_preview &&
      !(s.prelaunched_at && !s.claimed_at),
  );
  const row = mine.find((s) => s.status === 'running') ?? mine[0];
  if (!row) return null;
  return {
    sessionId: row.id,
    ready: row.status === 'running',
    // SkyPilot ได้เลข job เมื่อเครื่องเปิดเสร็จ ส่วน pod ในห้องแลปใช้เครื่องที่นั่งอยู่ ไม่ต้องรอจองเครื่อง
    loading: row.status === 'pending' && (row.sky_job_id !== null || !row.sky_cluster_name),
    startedAt: row.started_at,
    endpoints: row.endpoints ?? {},
    cloud: row.is_cloud,
    nodeName: row.node_name,
    expiresAt: row.expires_at,
  };
}

export const sessionService = {
  /**
   * สร้าง session ใหม่ — ใช้เวลาราว 1-2 นาที เพราะรอ pod พร้อมก่อนถึงจะตอบกลับ
   * ไม่ได้ตอบทันทีแล้วให้ poll เอา ฉะนั้นฝั่ง UI ต้องมี loader คั่นไว้
   */
  // backend ใช้ user ที่ login (cookie) ไม่รับ user_id ใน body (schema extra=forbid → 422)
  create: async (labId: string): Promise<ActiveLab> => {
    const response = await apiClient.post<ApiResponse<LabSession>>('/sessions', {
      labId,
    });
    const session = (response as unknown as ApiResponse<LabSession>).data;
    return {
      sessionId: session.session_id,
      ready: true,
      loading: false,
      startedAt: session.started_at,
      endpoints: session.endpoints,
      cloud: session.run_target === 'aws',
      nodeName: session.node_name,
      expiresAt: session.expires_at,
    };
  },

  /** lab นี้เปิดค้างอยู่ไหม — reload หรือปิดแท็บแล้วกลับมาต้องเจอ lab เดิม */
  getActive: async (labId: string): Promise<ActiveLab | null> => {
    const response = await apiClient.get<ApiResponse<SessionRow[]>>('/sessions');
    return findActiveLab((response as unknown as ApiResponse<SessionRow[]>).data ?? [], labId);
  },

  /** ปิด session และสั่งลบ pod ทิ้ง */
  remove: async (sessionId: string): Promise<void> => {
    await apiClient.delete(`/sessions/${sessionId}`);
  },
};
