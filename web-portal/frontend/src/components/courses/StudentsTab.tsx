/** รายชื่อนักศึกษา: ค้นหา / นำเข้า CSV / เพิ่มทีละคน / เอาออก */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';
import { coursesService, type EnrolledStudent } from '../../services/courses';
import { apiErrorMessage } from '../../services/labImage';
import ConfirmModal from '../ConfirmModal';
import { ErrorNotice, focusRing, ghostButton, Notice, primaryButton } from '../student/ui';
import { studentsQuery } from './queries';
import { AddStudentDialog, ImportStudentsDialog } from './StudentDialogs';
import { cell, headCell, tableBox, tableHead, tableRow } from './table';

const badge = 'inline-block rounded-xl px-2.5 py-0.5 text-xs leading-[18px] font-bold whitespace-nowrap';

export default function StudentsTab({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: students = [], isPending, isError } = useQuery(studentsQuery(courseId));
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<'add' | 'import' | null>(null);
  const [removing, setRemoving] = useState<EnrolledStudent | null>(null);

  const remove = useMutation({
    mutationFn: (student: EnrolledStudent) => coursesService.removeStudent(courseId, student.id),
    onSuccess: async (_, student) => {
      await Promise.all(['course-students', 'course-overview', 'staff-labs'].map((key) => queryClient.invalidateQueries({ queryKey: [key, courseId] })));
      toast.success(`${student.name} removed from the course`);
    },
    onError: (e) => toast.error('Could not remove the student', apiErrorMessage(e)),
    onSettled: () => setRemoving(null),
  });

  const wanted = search.trim().toLowerCase();
  const rows = students.filter((s) => `${s.name}\n${s.studentId ?? ''}`.toLowerCase().includes(wanted));

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-0 flex-[1_1_260px]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute top-3 left-3">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            type="search"
            aria-label="Search by name or student ID"
            placeholder="Search by name or student ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn('h-10 w-full rounded-md border border-[#C8C8C8] bg-white pr-3 pl-[37px] text-sm placeholder:text-[#666]', focusRing)}
          />
        </div>
        <button type="button" onClick={() => setDialog('import')} className={cn(ghostButton, 'h-10 gap-2 px-3.5 text-sm')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 15V4" />
            <path d="M8 8l4-4 4 4" />
            <path d="M4 20h16" />
          </svg>
          Import CSV
        </button>
        <button type="button" onClick={() => setDialog('add')} className={cn(primaryButton, 'h-10 px-4 text-sm')}>
          Add student
        </button>
      </div>
      {isError ? (
        <ErrorNotice>Could not load the students. Refresh the page to try again.</ErrorNotice>
      ) : isPending ? (
        <Notice>Loading students…</Notice>
      ) : rows.length === 0 ? (
        <Notice>{students.length ? 'No students match this search.' : 'No students yet. Add them one by one, or import a CSV file.'}</Notice>
      ) : (
        <div className={tableBox}>
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className={tableHead}>
              <tr>
                <th className={cn(headCell, 'w-[16.3%]')}>Student ID</th>
                <th className={cn(headCell, 'w-[17%]')}>Name</th>
                <th className={headCell}>Last lab</th>
                <th className={cn(headCell, 'w-[24%]')}>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className={tableRow}>
                  <td className={cn(cell, 'text-[13px]')}>{s.studentId ?? '—'}</td>
                  <td className={cn(cell, 'font-medium whitespace-nowrap')} title={s.email}>
                    {s.name}
                    {s.roleInCourse === 'ta' && <span className="font-normal text-[#555]"> (TA)</span>}
                  </td>
                  <td className={cn(cell, 'text-[#333]')}>{s.lastLab ?? '—'}</td>
                  <td className={cell}>
                    <span className="flex items-center justify-between gap-3">
                      <span className={cn(badge, s.signedIn ? 'bg-[#E6F4EA] text-[#1E6B34]' : 'bg-[#FDEFC8] text-[#8A3B12]')}>{s.signedIn ? 'Active' : 'Not signed in yet'}</span>
                      <button type="button" aria-label={`Remove ${s.name}`} onClick={() => setRemoving(s)} className={cn('rounded px-1.5 py-0.5 text-[13px] text-[#555] hover:bg-[#FDF5F5] hover:text-[#B42318]', focusRing)}>
                        Remove
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialog === 'add' && <AddStudentDialog courseId={courseId} onClose={() => setDialog(null)} onDone={(m) => toast.success(m)} />}
      {dialog === 'import' && <ImportStudentsDialog courseId={courseId} onClose={() => setDialog(null)} onDone={(m) => toast.success(m)} />}
      <ConfirmModal
        isOpen={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
        title="Remove this student?"
        message={`${removing?.name} will no longer see this course or its labs. Their account is not deleted, and you can add them again.`}
        confirmText="Remove"
        isLoading={remove.isPending}
      />
    </div>
  );
}
