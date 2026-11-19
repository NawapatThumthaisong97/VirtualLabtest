/**
 * ทดลองเปิด lab (Preview) สำหรับผู้สอน / admin — docs/LAB_IMAGE_UPLOAD_PLAN.md ข้อ 7
 *
 * เปิดบน AWS เสมอ อายุสั้น แล้วเครื่องถูกลบเอง lab ที่ยังเป็น draft ก็ลองได้ แต่ image ต้องสแกนผ่านแล้ว
 * POST รอจนเครื่องพร้อม (~3 นาที) ปิด modal ระหว่างรอได้ เครื่องยังเปิดต่อ เปิด modal ใหม่จะเห็นสถานะเดิม
 * (GET คืน status = pending แล้ว modal ถามซ้ำทุก 5 วินาทีจนพร้อม)
 */
import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, Eye, Loader2, Square, X, XCircle } from 'lucide-react'
import { cn } from '../../lib/utils'
import { primary, secondary } from './styles'
import { apiErrorMessage, type LabImage } from '../../services/labImage'
import { labPreviewService, type LabPreview } from '../../services/labPreview'

const POLL_MS = 5_000

interface LabPreviewModalProps {
  labId: string
  labTitle: string
  /** image ที่ lab ผูกอยู่ (undefined = ไม่มี / ยังโหลดไม่เสร็จ) */
  image: LabImage | undefined
  onClose: () => void
}

/** เหลือเวลากี่วินาทีก่อนเครื่องถูกลบ (ติดลบ = หมดแล้ว) */
export const secondsLeft = (expiresAt: string | null, now: number): number | null =>
  expiresAt ? Math.floor((new Date(expiresAt).getTime() - now) / 1000) : null

export const formatCountdown = (seconds: number): string => {
  const s = Math.max(0, seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function LabPreviewModal({ labId, labTitle, image, onClose }: LabPreviewModalProps) {
  const [preview, setPreview] = useState<LabPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const refresh = useCallback(async () => {
    try {
      setPreview(await labPreviewService.get(labId))
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not load the preview status.'))
    } finally {
      setLoading(false)
    }
  }, [labId])

  useEffect(() => {
    refresh()
  }, [refresh])

  const active = preview?.active ?? null
  const pending = starting || active?.status === 'pending'
  const running = active?.status === 'running'

  // เปิดค้างไว้จากรอบก่อน (หรือแท็บอื่น) แล้วยัง pending: ถามซ้ำจนพร้อม
  useEffect(() => {
    if (!pending || starting) return
    const timer = window.setInterval(refresh, POLL_MS)
    return () => window.clearInterval(timer)
  }, [pending, starting, refresh])

  // นับถอยหลังตอน running ครบเวลาแล้วถามใหม่ (เครื่องถูกลบไปแล้ว)
  const left = running ? secondsLeft(active?.expiresAt ?? null, now) : null
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [running])
  useEffect(() => {
    if (left !== null && left <= 0) refresh()
  }, [left, refresh])

  const start = async () => {
    setError(null)
    setStarting(true)
    try {
      setPreview(await labPreviewService.start(labId))
    } catch (e) {
      setError(apiErrorMessage(e, 'The lab did not start.'))
      refresh()
    } finally {
      setStarting(false)
    }
  }

  const stop = async () => {
    setStopping(true)
    try {
      setPreview(await labPreviewService.stop(labId))
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not stop the preview.'))
    } finally {
      setStopping(false)
    }
  }

  const minutes = preview?.minutes ?? 10
  const blocked = !image
    ? 'Attach an image to this lab first.'
    : image.status !== 'approved'
      ? 'The image has not passed the security scan yet.'
      : null

  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="relative w-full max-w-lg rounded-xl bg-white shadow-lg"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-title"
        >
          <div className="flex items-start gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
              <Eye size={20} aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="preview-title" className="text-base font-bold text-slate-900">Preview lab</h2>
              <p className="truncate text-sm text-slate-600">{labTitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close preview"
            >
              <X size={20} aria-hidden />
            </button>
          </div>

          <div className="space-y-4 px-5 py-4 text-sm" aria-live="polite">
            <p className="text-xs text-slate-500">
              Opens this lab on a cloud machine for {minutes} minutes so you can try it before students do.
              The machine is removed automatically. Only you can see it, even if the lab is still a draft.
            </p>

            {image && (
              <p className="font-mono text-[11px] text-slate-500">
                {image.repository}:{image.tag}
              </p>
            )}

            {loading ? (
              <p className="flex items-center gap-2 text-slate-500">
                <Loader2 size={16} className="animate-spin" aria-hidden /> Loading…
              </p>
            ) : pending ? (
              <div className="rounded-lg bg-blue-50 px-3 py-3 text-blue-800">
                <p className="flex items-center gap-2 font-semibold">
                  <Loader2 size={16} className="animate-spin" aria-hidden /> Starting the lab…
                </p>
                <p className="mt-1 text-xs">
                  This usually takes about 3 minutes. You can close this window; the machine keeps starting.
                </p>
              </div>
            ) : running && active ? (
              <div className="rounded-lg bg-emerald-50 px-3 py-3 text-emerald-900">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 size={16} aria-hidden /> The lab is running
                  </p>
                  {left !== null && (
                    <span className="font-mono text-xs" aria-label="Time left">{formatCountdown(left)} left</span>
                  )}
                </div>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(active.endpoints ?? {}).map(([port, url]) => (
                    <li key={port}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Port {port} <ExternalLink size={12} aria-hidden />
                      </a>
                    </li>
                  ))}
                  {Object.keys(active.endpoints ?? {}).length === 0 && (
                    <li className="text-xs">No ports: this image exposes nothing to open.</li>
                  )}
                </ul>
              </div>
            ) : null}

            {error && (
              <div className="flex gap-2 rounded-lg bg-red-50 px-3 py-3 text-red-800" role="alert">
                <XCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="font-semibold">The preview did not work</p>
                  <p className="mt-0.5 break-words text-xs">{error}</p>
                  <p className="mt-1 text-xs text-red-700/80">
                    Common causes: the app exits right away, listens on 127.0.0.1 instead of 0.0.0.0, or uses a port
                    that is not in Exposed ports.
                  </p>
                </div>
              </div>
            )}

            {!loading && !pending && !running && (
              <p className={cn('text-xs', preview?.lastSuccessAt ? 'text-emerald-700' : 'text-amber-700')}>
                {preview?.lastSuccessAt
                  ? `Last successful preview of this image: ${new Date(preview.lastSuccessAt).toLocaleString('en-GB', {
                      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                    })}`
                  : 'This image has not been previewed yet.'}
              </p>
            )}

            {blocked && <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">{blocked}</p>}
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 px-5 py-4">
            <button type="button" className={secondary} onClick={onClose}>
              Close
            </button>
            {running ? (
              <button
                type="button"
                className={cn(secondary, 'text-red-600 hover:text-red-700')}
                onClick={stop}
                disabled={stopping}
              >
                {stopping ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Square size={14} aria-hidden />}
                Stop preview
              </button>
            ) : (
              <button
                type="button"
                className={cn(primary, 'disabled:cursor-not-allowed disabled:opacity-60')}
                onClick={start}
                disabled={loading || pending || !!blocked}
              >
                {pending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Eye size={15} aria-hidden />}
                {pending ? 'Starting…' : 'Start preview'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
