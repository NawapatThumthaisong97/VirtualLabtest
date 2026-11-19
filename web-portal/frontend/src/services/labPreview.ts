/**
 * Lab Preview API: ผู้สอน / admin ทดลองเปิด lab บน AWS ก่อน publish (docs/LAB_IMAGE_UPLOAD_PLAN.md ข้อ 7)
 *
 * - เปิดได้แม้ lab ยังเป็น draft แต่ image ต้องสแกนผ่าน (approved) แล้ว
 * - เปิดบน AWS เสมอ อายุสั้น (`minutes` จาก backend) แล้วเครื่องถูกลบเอง
 * - POST รอจนเครื่องพร้อม (~3 นาที) เหมือนการกด Start ของนักศึกษา ระหว่างนั้น GET จะเห็น status = pending
 * - schema เป็น camelCase (ต่างจาก /sessions ที่เป็น snake_case)
 */
import apiClient from './api';
import type { ApiResponse } from './lab';

export interface PreviewSession {
  sessionId: string;
  /** pending = กำลังเปิดเครื่อง / running = พร้อม */
  status: 'pending' | 'running' | string;
  /** port -> ลิงก์ (มีเฉพาะตอน running) */
  endpoints: Record<string, string> | null;
  startedAt: string | null;
  expiresAt: string | null;
}

export interface LabPreview {
  labId: string;
  imageId: string | null;
  /** preview ที่ยังไม่จบของคนที่ถาม */
  active: PreviewSession | null;
  /** ครั้งล่าสุดที่ image ปัจจุบันของ lab นี้ preview สำเร็จ (null = ยังไม่เคย) */
  lastSuccessAt: string | null;
  /** อายุของ preview (นาที) */
  minutes: number;
}

const unwrap = (response: unknown): LabPreview => (response as ApiResponse<LabPreview>).data;

export const labPreviewService = {
  get: async (labId: string): Promise<LabPreview> => unwrap(await apiClient.get(`/labs/${labId}/preview`)),
  /** รอจนเครื่องพร้อม (~3 นาที) หรือ error พร้อมเหตุผล (เช่น app ไม่ตอบที่ port) */
  start: async (labId: string): Promise<LabPreview> => unwrap(await apiClient.post(`/labs/${labId}/preview`)),
  stop: async (labId: string): Promise<LabPreview> => unwrap(await apiClient.delete(`/labs/${labId}/preview`)),
};
