/**
 * ต้องเตือนก่อน publish ไหม (docs/LAB_IMAGE_UPLOAD.md P5-7: เตือนแต่ไม่ห้าม)
 * เตือนเมื่อ lab กำลังจะ published พร้อม image และยังไม่มีใคร preview image นั้นสำเร็จ
 * ไม่เตือน: lab อ่านอย่างเดียว (ไม่มี image), ไม่ได้ publish, หรือ published อยู่แล้วด้วย image เดิม
 */
export function needsPublishWarning(
  next: { status: string; imageId: string | null },
  saved: { status: string; imageId: string | null } | null,
  previewed: { imageId: string | null; lastSuccessAt: string | null } | null,
): boolean {
  if (next.status !== 'published' || !next.imageId) return false;
  if (saved && saved.status === 'published' && saved.imageId === next.imageId) return false;
  return !(previewed && previewed.lastSuccessAt && previewed.imageId === next.imageId);
}
