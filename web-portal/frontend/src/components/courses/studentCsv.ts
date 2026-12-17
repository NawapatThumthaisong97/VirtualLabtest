/** อ่านรายชื่อนักศึกษาจาก CSV — ดูจากเนื้อหา ไม่บังคับลำดับคอลัมน์ เพราะไฟล์แต่ละที่ไม่เหมือนกัน */
import type { StudentInput } from '../../services/courses';

export interface CsvStudents {
  students: StudentInput[];
  /** บรรทัดในไฟล์ของ students แต่ละคน เริ่มที่ 1 */
  lines: number[];
  /** บรรทัดที่ไม่มีทั้งรหัสและอีเมล (ไม่นับหัวตาราง) */
  skipped: number[];
}

/** Excel ภาษาไทยบันทึก CSV เป็น windows-874 ได้ */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-874').decode(bytes);
  }
}

function splitRows(text: string): { cells: string[]; line: number }[] {
  // ไม่นับตัวคั่นที่อยู่ในเครื่องหมายคำพูด
  const first = text.replace(/"[^"]*("|$)/g, '').split(/\r|\n/, 1)[0];
  const separator = [',', ';', '\t'].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cells.push(cell.trim());
    if (cells.some(Boolean)) rows.push({ cells, line: start });
    cells = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\n') line += 1;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[(i += 1)];
      else quoted = false;
    } else if (ch === '"' && !cell.trim()) quoted = true;
    else if (ch === separator) {
      cells.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      endRow();
      start = line;
    } else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

const isEmail = (cell: string) => /^\S+@\S+$/.test(cell);
// เลขลำดับ "1", "2" ในคอลัมน์แรกไม่ใช่รหัสนักศึกษา
const isStudentId = (cell: string) => /^\d{6,}$/.test(cell);

export function parseStudents(text: string): CsvStudents {
  const rows = splitRows(text.replace(/^﻿/, ''));
  const result: CsvStudents = { students: [], lines: [], skipped: [] };
  const hasHeader = rows.length > 0 && !rows[0].cells.some((c) => isEmail(c) || isStudentId(c));
  const nameColumns = hasHeader ? rows[0].cells.flatMap((c, i) => (/name|ชื่อ|สกุล/i.test(c) ? [i] : [])) : [];

  for (const { cells, line } of hasHeader ? rows.slice(1) : rows) {
    const studentId = cells.find(isStudentId) ?? '';
    const email = cells.find(isEmail) ?? '';
    if (!studentId && !email) {
      result.skipped.push(line);
      continue;
    }
    const names = nameColumns.length ? nameColumns.map((i) => cells[i] ?? '') : cells.filter((c) => /\p{L}/u.test(c) && !isEmail(c));
    result.students.push({ studentId, email, name: names.filter(Boolean).join(' ') });
    result.lines.push(line);
  }
  return result;
}
