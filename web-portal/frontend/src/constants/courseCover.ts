/** รูปหัวการ์ดวิชา: รูปที่อาจารย์อัปเอง ไม่มีก็ใช้ภาพประกอบตามไอคอนที่เลือกไว้ */
import database from '../assets/student/course-database.jpg';
import programming from '../assets/student/course-programming.jpg';
import software from '../assets/student/course-software-engineering.jpg';
import type { Courses } from '../services/courses';
import type { IconKey } from './coursePresets';

const ILLUSTRATIONS: Record<IconKey, string> = { database, layers: software, cloud: programming };

export function courseCover(course: Pick<Courses, 'imageUrl' | 'iconKey'>): { src: string; uploaded: boolean } {
  if (course.imageUrl) return { src: course.imageUrl, uploaded: true };
  // วิชาเก่าที่ยังไม่ได้เลือกไอคอนใช้รูปกลาง ๆ ไม่สุ่ม เพราะรูปบอกเนื้อหาวิชา (สุ่มแล้วได้รูป SQL บนวิชาที่ไม่ใช่)
  return { src: ILLUSTRATIONS[course.iconKey ?? 'layers'], uploaded: false };
}
