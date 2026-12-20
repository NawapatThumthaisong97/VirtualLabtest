// ราคาเครื่องที่ระบบใช้จริง — ตอนเชื่อม backend ให้ดึงจาก API แทนไฟล์นี้
// ค่าตรงกับ settings.py: AWS_INSTANCE_TYPE, AWS_REGION, AWS_HOURLY_PRICE_USD (รวมดิสก์ 30 GB แล้ว)
export const MACHINE = { type: 'm7i-flex.large', region: 'ap-southeast-1', usdPerHour: 0.1236 };
