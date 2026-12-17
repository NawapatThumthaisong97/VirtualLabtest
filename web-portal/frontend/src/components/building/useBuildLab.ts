/** สถานะจริงของ lab ที่กำลังสร้าง: lab + image + การอัป + ผลสแกน (ถาม backend ทุก 5 วิจนกว่าจะรู้ผล) */
import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { labService } from '../../services/lab';
import { labImageService, type LabImage } from '../../services/labImage';
import { setWatchedUpload, useUploadStore } from '../../services/labImageUploads';
import { scanPhase, type ScanPhase } from './scanView';

const POLL_MS = 5_000;

const isSettled = (image: LabImage | undefined) =>
  !image || image.status !== 'pending' || image.scanStatus === 'failed' || image.scanStatus === 'error';

/** startedImageId = image ที่เพิ่งเริ่มอัปจากหน้านี้ รู้ก่อนที่ backend จะตอบรายละเอียด lab */
export function useBuildLab(labId: string | undefined, startedImageId: string | undefined) {
  const queryClient = useQueryClient();
  const lab = useQuery({
    queryKey: ['build-lab', labId],
    queryFn: () => labService.getDetail(labId!),
    enabled: Boolean(labId),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const courseId = lab.data?.course.id ?? '';
  const imageId = startedImageId ?? lab.data?.imageId ?? undefined;
  const images = useQuery({
    queryKey: ['build-images', courseId],
    queryFn: () => labImageService.listByCourse(courseId),
    enabled: Boolean(courseId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) => (isSettled(query.state.data?.find((i) => i.id === imageId)) ? false : POLL_MS),
  });
  const image = images.data?.find((i) => i.id === imageId);
  const upload = useUploadStore((s) => s.uploads.find((u) => u.id === imageId));

  // หน้านี้แสดงการอัปเองแล้ว ไม่ให้ถาดมุมจอเด้งซ้ำ ออกจากหน้าไปกลางทางถาดจึงกลับมา
  useEffect(() => {
    setWatchedUpload(imageId ?? null);
    return () => setWatchedUpload(null);
  }, [imageId]);

  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey: ['build-lab', labId] });
    await queryClient.invalidateQueries({ queryKey: ['build-images', courseId] });
  };

  const loading = Boolean(labId) && !(lab.data && images.data);
  let phase: ScanPhase = scanPhase(image, upload);
  if (!image && upload) phase = upload.status === 'uploading' ? 'uploading' : upload.status === 'done' ? 'waiting' : 'upload_failed';

  // ไฟล์อยู่ใน R2 แล้วแต่ backend ยังไม่รู้ (ปิดแท็บตอนอัปเพิ่งจบ): แจ้งให้หนึ่งครั้ง 409 = ไฟล์ไม่เคยถึง
  const confirm = useMutation({ mutationFn: labImageService.confirmUpload, onSettled: reload });
  const asked = useRef('');
  const { mutate } = confirm;
  const unconfirmed = phase === 'waiting' ? image?.id : undefined;
  useEffect(() => {
    if (!unconfirmed || asked.current === unconfirmed) return;
    asked.current = unconfirmed;
    mutate(unconfirmed);
  }, [unconfirmed, mutate]);
  const rescan = useMutation({ mutationFn: labImageService.rescan, onSuccess: reload });

  return {
    lab: lab.data,
    image,
    upload,
    phase,
    loading,
    // โหลดได้แล้วแต่ถามรอบหลังพลาด: ใช้ข้อมูลเดิมต่อ รอบหน้าถามใหม่เอง
    error: (lab.data ? null : lab.error) ?? (images.data ? null : images.error),
    /** อัปครั้งก่อนไม่จบ ต้องเลือกไฟล์ใหม่ */
    lost: phase === 'waiting' && confirm.isError && confirm.variables === imageId,
    rescan,
    reload,
  };
}
