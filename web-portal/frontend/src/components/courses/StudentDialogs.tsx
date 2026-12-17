/** เพิ่มนักศึกษาทีละคน / ทั้งไฟล์ CSV */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { coursesService, type StudentInput, type StudentsAdded } from '../../services/courses';
import { apiErrorMessage } from '../../services/labImage';
import { fieldInput, fieldLabel } from '../building/styles';
import { ErrorNotice } from '../student/ui';
import Dialog from './Dialog';
import { decodeCsv, parseStudents, type CsvStudents } from './studentCsv';

const MAX_ROWS = 1000;
const plural = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;

function useAddStudents(courseId: string, onSuccess: (result: StudentsAdded) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (students: StudentInput[]) => coursesService.addStudents(courseId, students),
    onSuccess: async (result) => {
      // Lab list / Schedule Lab คิดค่า AWS จากจำนวนนักศึกษา
      await Promise.all(['course-students', 'course-overview', 'staff-labs'].map((key) => queryClient.invalidateQueries({ queryKey: [key, courseId] })));
      onSuccess(result);
    },
  });
}

interface Props {
  courseId: string;
  onClose: () => void;
  onDone: (message: string) => void;
}

export function AddStudentDialog({ courseId, onClose, onDone }: Props) {
  const [values, setValues] = useState<StudentInput>({ studentId: '', name: '', email: '' });
  const set = (key: keyof StudentInput) => (e: { target: { value: string } }) => setValues({ ...values, [key]: e.target.value });
  const add = useAddStudents(courseId, (r) => {
    if (r.errors.length) return;
    onDone(r.added ? 'Student added' : 'This student is already in the course');
    onClose();
  });
  const error = add.isError ? apiErrorMessage(add.error) : add.data?.errors[0]?.message;
  return (
    <Dialog
      title="Add student"
      submit={{ label: add.isPending ? 'Adding…' : 'Add student', busy: add.isPending, disabled: !values.studentId.trim() && !values.email.trim(), onSubmit: () => add.mutate([values]) }}
      onClose={onClose}
    >
      <p className="m-0 text-sm text-[#555]">A student who already has an account needs only the student ID or the email. For anyone else, fill in all three.</p>
      <label className={fieldLabel}>
        Student ID
        <input maxLength={50} inputMode="numeric" placeholder="6609610100" value={values.studentId} onChange={set('studentId')} className={fieldInput} />
      </label>
      <label className={fieldLabel}>
        Name
        <input maxLength={255} value={values.name} onChange={set('name')} className={fieldInput} />
      </label>
      <label className={fieldLabel}>
        University email
        <input type="email" maxLength={255} placeholder="name.sur@dome.tu.ac.th" value={values.email} onChange={set('email')} className={fieldInput} />
      </label>
      {error && <ErrorNotice>{error}</ErrorNotice>}
    </Dialog>
  );
}

export function ImportStudentsDialog({ courseId, onClose, onDone }: Props) {
  const [csv, setCsv] = useState<CsvStudents | null>(null);
  const [problem, setProblem] = useState('');
  const add = useAddStudents(courseId, (r) => {
    if (r.errors.length) return;
    onDone(r.alreadyEnrolled ? `${plural(r.added)} added. ${r.alreadyEnrolled} already in the course.` : `${plural(r.added)} added`);
    onClose();
  });

  const read = async (file: File | undefined) => {
    add.reset();
    setCsv(null);
    setProblem('');
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) return setProblem('This is an Excel file. In Excel, choose Save As and pick CSV, then choose that file.');
    const parsed = parseStudents(decodeCsv(await file.arrayBuffer()));
    if (parsed.students.length === 0) return setProblem('No student IDs or emails were found in this file.');
    if (parsed.students.length > MAX_ROWS) return setProblem(`This file has ${parsed.students.length} students. Import up to ${MAX_ROWS} at a time.`);
    setCsv(parsed);
  };

  const result = add.data;
  return (
    <Dialog
      title="Import students from CSV"
      closeLabel={result ? 'Close' : 'Cancel'}
      submit={
        result
          ? undefined
          : { label: add.isPending ? 'Importing…' : csv ? `Import ${plural(csv.students.length)}` : 'Import', busy: add.isPending, disabled: !csv, onSubmit: () => csv && add.mutate(csv.students) }
      }
      onClose={onClose}
    >
      {!result && (
        <label className={fieldLabel}>
          CSV file
          <input type="file" accept=".csv,text/csv" disabled={add.isPending} onChange={(e) => void read(e.target.files?.[0])} className="text-sm font-normal" />
          <span className="font-normal text-[#555]">One student per row with a student ID, name and university email, in any order.</span>
        </label>
      )}
      {problem && <ErrorNotice>{problem}</ErrorNotice>}
      {add.isError && <ErrorNotice>{apiErrorMessage(add.error)}</ErrorNotice>}
      {csv && !result && (
        <div className="flex flex-col gap-2">
          <div className="overflow-x-auto rounded-md border border-[#DDD]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#F4F4F5]">
                <tr>
                  {['Student ID', 'Name', 'Email'].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {csv.students.slice(0, 4).map((s, i) => (
                  <tr key={csv.lines[i]} className="border-t border-[#EEE]">
                    {[s.studentId, s.name, s.email].map((v, k) => (
                      <td key={k} className="px-3 py-1.5">{v || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="m-0 text-[13px] text-[#555]">
            {csv.students.length > 4 && `And ${csv.students.length - 4} more. `}
            {csv.skipped.length > 0 && `Skipping row ${csv.skipped.slice(0, 10).join(', ')}${csv.skipped.length > 10 ? '…' : ''}: no student ID or email.`}
          </p>
        </div>
      )}
      {result && csv && (
        <div className="flex flex-col gap-3" role="status">
          <p className="m-0 text-[15px]">
            {plural(result.added)} added{result.alreadyEnrolled > 0 && `, ${result.alreadyEnrolled} already in the course`}. These rows were not added:
          </p>
          <ul className="m-0 flex max-h-60 list-none flex-col gap-1.5 overflow-y-auto rounded-md border border-[#E3B4B4] bg-[#FDF5F5] p-3 text-[13px]">
            {result.errors.map((e) => (
              <li key={e.index}>
                <strong>Row {csv.lines[e.index]}:</strong> {e.message}
              </li>
            ))}
          </ul>
          <p className="m-0 text-[13px] text-[#555]">Fix these rows in the file and import it again. Students already added are not added twice.</p>
        </div>
      )}
    </Dialog>
  );
}
