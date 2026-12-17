/** ชื่อ image ที่ registry ยอมรับ: vlab/<รหัสวิชา>-lab<ลำดับ> ตัวพิมพ์เล็ก a-z0-9 กับ - */
export function repositoryFor(courseCode: string, orderNo: number): string {
  const slug = courseCode.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'course';
  return `vlab/${slug}-lab${orderNo}`;
}

/** tag ใน registry เขียนทับไม่ได้ ใส่เวลาถึงวินาทีไว้ อัปซ้ำจะได้ไม่ชน */
export function tagNow(): string {
  return `v${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`;
}
