/** image ทั้งหมดของวิชา รวมตัวที่ไม่มี lab ใช้แล้ว — ที่เดียวที่ลบ image ออกจากที่เก็บจริงได้ */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';
import { apiErrorMessage, labImageService, type LabImage } from '../../services/labImage';
import ConfirmModal from '../ConfirmModal';
import type { CourseLabs } from '../labs/staffLabs';
import { focusRing, ghostButton } from '../student/ui';
import ScanBadge from './ScanBadge';

const size = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`);

export default function CourseImages({ group }: { group: CourseLabs }) {
  const { course, images, labs } = group;
  const queryClient = useQueryClient();
  const toast = useToast();
  const [deleting, setDeleting] = useState<LabImage | null>(null);
  const usedBy = (image: LabImage) => labs.filter((l) => l.imageId === image.id).map((l) => l.title);

  const remove = useMutation({
    mutationFn: (image: LabImage) => labImageService.remove(image.id),
    onSuccess: async (_, image) => {
      await queryClient.invalidateQueries({ queryKey: ['staff-labs', course.id] });
      toast.success(`${image.repository}:${image.tag} deleted`);
    },
    onError: (e) => toast.error('Could not delete the image', apiErrorMessage(e)),
    onSettled: () => setDeleting(null),
  });

  if (images.length === 0) return null;
  const labsLosingIt = deleting ? usedBy(deleting) : [];
  return (
    <details className="mt-3">
      <summary className={cn('w-fit cursor-pointer rounded text-[15px] font-semibold', focusRing)}>Images in this course ({images.length})</summary>
      <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
        {images.map((image) => {
          const name = `${image.repository}:${image.tag}`;
          const users = usedBy(image);
          return (
            <li key={image.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-[#DDD] px-[18px] py-2.5">
              <div className="flex min-w-0 flex-[1_1_220px] flex-col">
                <span className="text-sm font-medium [overflow-wrap:anywhere]">{name}</span>
                <span className="text-[13px] text-[#555] [overflow-wrap:anywhere]">
                  {size(image.sizeMb)} · {users.length ? `Used by ${users.join(', ')}` : 'Not used by any lab'}
                </span>
              </div>
              <ScanBadge image={image} />
              <button type="button" onClick={() => setDeleting(image)} aria-label={`Delete ${name}`} className={cn(ghostButton, 'min-h-[34px] border-[#E3B4B4] px-3.5 text-sm text-[#B42318]')}>
                Delete
              </button>
            </li>
          );
        })}
      </ul>
      <ConfirmModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
        title="Delete this image?"
        message={`${deleting?.repository}:${deleting?.tag} is permanently removed from storage. You can't undo this.${labsLosingIt.length ? ` These labs will have no image and can't start: ${labsLosingIt.join(', ')}.` : ''}`}
        confirmText="Delete image"
        isLoading={remove.isPending}
      />
    </details>
  );
}
