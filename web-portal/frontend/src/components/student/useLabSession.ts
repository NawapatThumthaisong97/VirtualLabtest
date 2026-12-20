/**
 * lab ที่นักศึกษาเปิดอยู่ — อ่านจาก backend ไม่ใช่ state ของหน้า
 * reload ระหว่างรอเครื่องหรือปิดแท็บแล้วกลับมาจึงเจอ lab เดิม ไม่ต้องกด Start ใหม่แล้วโดน 409
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sessionService, type ActiveLab } from '../../services/session';
import { parseUtc } from '../../utils/labTime';

/** ข้อความที่ backend ส่งมา ไม่ใช่ข้อความดิบของ axios */
export function readError(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { message?: string; detail?: unknown } } })?.response?.data;
  return data?.message ?? (typeof data?.detail === 'string' ? data.detail : fallback);
}

export function useLabSession(labId: string) {
  const client = useQueryClient();
  const key = ['lab-session', labId];

  // backend ตอบเมื่อเครื่องพร้อมใช้เท่านั้น (1-2 นาที) ระหว่างนั้น query ข้างล่างถามว่าถึงขั้นไหนแล้ว
  const start = useMutation({
    mutationFn: () => sessionService.create(labId),
    onMutate: () => client.cancelQueries({ queryKey: key }),
    onSuccess: async (lab) => {
      // คำตอบเก่าที่ยังค้างอยู่กลางทางต้องไม่มาทับ lab ที่พร้อมแล้ว
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<ActiveLab | null>(key, lab);
    },
    // เปิดค้างอยู่แล้ว (409) หรือสายหลุดระหว่างรอ — ถาม backend ว่าตอนนี้มีอะไรอยู่
    onError: () => client.invalidateQueries({ queryKey: key }),
  });

  const query = useQuery({
    queryKey: key,
    queryFn: () => sessionService.getActive(labId),
    enabled: !!labId,
    // เครื่องกำลังเปิด = ถามถี่ / เปิดอยู่ = ถามห่าง ๆ ให้รู้ว่าหมดเวลาแล้ว
    refetchInterval: ({ state }) => {
      if (start.isPending || (state.data && !state.data.ready)) return 3_000;
      return state.data ? 60_000 : false;
    },
  });

  const stop = useMutation({
    mutationFn: (sessionId: string) => sessionService.remove(sessionId),
    onMutate: () => client.cancelQueries({ queryKey: key }),
    onSuccess: () => {
      start.reset();
      client.setQueryData<ActiveLab | null>(key, null);
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });

  const active = query.data ?? null;
  const starting = start.isPending || (!!active && !active.ready);
  let error: string | null = null;
  if (stop.isError) error = readError(stop.error, 'Could not stop the lab. Try again.');
  else if (start.isError && !active) error = readError(start.error, 'Could not start the lab. Try again.');

  return {
    checking: query.isPending,
    running: active?.ready && !start.isPending ? active : null,
    starting,
    /** เครื่องของ lab ที่กำลังเปิด (null = เพิ่งกด ยังไม่ได้คำตอบแรกจาก backend) */
    pending: starting ? active : null,
    startedAt: start.isPending ? start.submittedAt : active?.startedAt ? parseUtc(active.startedAt).getTime() : null,
    stopping: stop.isPending,
    error,
    start: () => {
      stop.reset();
      start.mutate();
    },
    stop: () => active && stop.mutate(active.sessionId),
  };
}
