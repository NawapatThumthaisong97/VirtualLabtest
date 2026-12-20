/** สร้างวิชา / แก้วิชา */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { courseCover } from '../../constants/courseCover';
import { ICON_KEYS } from '../../constants/coursePresets';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../lib/utils';
import { coursesService, type Courses } from '../../services/courses';
import { apiErrorMessage } from '../../services/labImage';
import { fieldInput, fieldLabel } from '../building/styles';
import { ErrorNotice, focusRing } from '../student/ui';
import Dialog from './Dialog';

const PICTURES = { database: 'Database', layers: 'Software engineering', cloud: 'Programming' } as const;

interface Props {
  course?: Courses;
  onClose: () => void;
  onSaved: (course: Courses) => void;
}

export default function CourseDialog({ course, onClose, onSaved }: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [values, setValues] = useState({ code: course?.code ?? '', name: course?.name ?? '', semester: course?.semester ?? '' });
  // null = ใช้รูปที่อัปเองไว้ต่อ
  const [icon, setIcon] = useState(course?.imageUrl ? null : (course?.iconKey ?? 'layers'));
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues({ ...values, [key]: e.target.value });

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        code: values.code.trim(),
        name: values.name.trim(),
        semester: values.semester.trim() || null,
        ...(icon && { iconKey: icon, imageUrl: null }),
      };
      return course ? coursesService.update(course.id, payload) : coursesService.create({ ...payload, lecturerName: user?.name || user?.email || 'Lecturer' });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['courses'], refetchType: 'all' });
      onSaved(saved);
    },
  });

  return (
    <Dialog
      title={course ? 'Edit course' : 'New course'}
      submit={{
        label: save.isPending ? 'Saving…' : course ? 'Save' : 'Create course',
        busy: save.isPending,
        disabled: !values.code.trim() || !values.name.trim(),
        onSubmit: () => save.mutate(),
      }}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}>
          Course code
          <input required maxLength={50} placeholder="CS251" value={values.code} onChange={set('code')} className={fieldInput} />
        </label>
        <label className={fieldLabel}>
          Semester (optional)
          <input pattern="[1-3]/[0-9]{4}" title="Semester and year, such as 1/2026" placeholder="1/2026" value={values.semester} onChange={set('semester')} className={fieldInput} />
        </label>
      </div>
      <label className={fieldLabel}>
        Course name
        <input required maxLength={255} placeholder="Database Systems" value={values.name} onChange={set('name')} className={fieldInput} />
      </label>
      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[13px] font-semibold">Picture</legend>
        <div className="flex flex-wrap gap-3">
          {[...(course?.imageUrl ? [null] : []), ...ICON_KEYS].map((key) => (
            <button
              key={key ?? 'own'}
              type="button"
              aria-pressed={icon === key}
              aria-label={key ? PICTURES[key] : 'Current picture'}
              onClick={() => setIcon(key)}
              className={cn('size-[92px] overflow-hidden rounded-md bg-[#252D3A]', icon === key && 'outline-3 outline-offset-2 outline-[#111]', focusRing)}
            >
              <img src={courseCover({ imageUrl: key ? null : course!.imageUrl, iconKey: key }).src} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      </fieldset>
      {save.isError && <ErrorNotice>{apiErrorMessage(save.error)}</ErrorNotice>}
    </Dialog>
  );
}
