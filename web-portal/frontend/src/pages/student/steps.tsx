/** 4 ขั้นเข้า lab — หน้า Get start และ Student guide ใช้ชุดเดียวกัน */
import type { ReactNode } from 'react';
import books from '../../assets/student/student-step1-books.jpg';
import atom from '../../assets/student/student-step2-atom.jpg';
import scroll from '../../assets/student/icon-scroll.jpg';
import computer from '../../assets/student/student-step4-computer.jpg';

export const LAB_STEPS: { title: string; image: string; detail: ReactNode }[] = [
  {
    title: 'Choose your course',
    image: books,
    detail: <>Open <strong>Lab list</strong> and pick a course. A green badge means a class is on right now.</>,
  },
  {
    title: 'Pick a lab',
    image: atom,
    detail: 'Each lab shows its next class, and whether the class is online or in a lab room.',
  },
  {
    title: 'Read the instruction',
    image: scroll,
    detail: "The lab page has your lecturer's lab sheet. Read it before you start.",
  },
  {
    title: 'Start your lab',
    image: computer,
    detail: <>Press <strong>Start lab</strong>. When it says ready, open a link under <strong>Container ports</strong> to use your tools.</>,
  },
];
