/**
 * เมนูใน sidebar แยกตาม role — ใส่เฉพาะหน้าที่เปิดได้จริง
 * หน้าใหม่ของ re-design (docs/UI_REDESIGN.md) เพิ่มที่นี่พร้อม PR ที่สร้างหน้านั้น
 */
import type { UserRole } from '../../services/auth';

export type NavItem = {
  label: string;
  to: string;
  /** path ที่ถือว่าอยู่ในเมนูนี้ รวมหน้าลูก */
  match: RegExp;
};

export type NavSection = { id: string; label: string; items: NavItem[] };

const SENSOR: NavSection = {
  id: 'sensor-service',
  label: 'Sensor service',
  items: [
    // หน้าแรก Sensorstream แล้วกด Let's start เข้า designer จึงนับ designer เป็นเมนูนี้ด้วย
    { label: 'Stream Design', to: '/sensorstream', match: /^\/sensorstream(\/?$|\/designer(\/|$))/ },
    // หน้ารายละเอียด stack เปิดมาจากรายการ จึงนับเป็น Your stack
    { label: 'Your stack', to: '/sensorstream/stacks', match: /^\/sensorstream\/stacks(\/|$)/ },
  ],
};

const STUDENT: NavSection[] = [
  {
    id: 'lab-service',
    label: 'Lab Service',
    items: [
      { label: 'Get start', to: '/', match: /^\/$/ },
      // หน้าแลปเปิดมาจากหน้าวิชา จึงนับเป็น Lab list
      { label: 'Lab list', to: '/courses', match: /^\/(courses|labs)(\/|$)/ },
    ],
  },
  SENSOR,
  {
    id: 'guide',
    label: 'Document Guide',
    items: [{ label: 'Student guide', to: '/guide', match: /^\/guide\/?$/ }],
  },
];

const STAFF: NavSection[] = [
  {
    id: 'lab-service',
    label: 'Lab Service',
    items: [
      { label: 'Building Lab', to: '/instructor/build', match: /^\/instructor\/build(\/|$)/ },
      { label: 'Lab list', to: '/instructor/labs', match: /^\/instructor\/labs(\/|$)/ },
      { label: 'Schedule Lab', to: '/instructor/schedule', match: /^\/instructor\/schedule\/?$/ },
      { label: 'Courses management', to: '/instructor/courses', match: /^\/instructor\/courses(\/|$)/ },
    ],
  },
  SENSOR,
  {
    id: 'guide',
    label: 'Document Guide',
    items: [{ label: 'Building Docs', to: '/instructor/docs', match: /^\/instructor\/docs\/?$/ }],
  },
];

export function navFor(role: UserRole | undefined): NavSection[] {
  if (role === 'student') return STUDENT;
  if (role === 'instructor' || role === 'admin') return STAFF;
  return [];
}
