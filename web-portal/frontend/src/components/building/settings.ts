/** ค่าที่ใช้เปิด lab — เติมให้หมดแล้ว อาจารย์แก้ในหัวข้อ Advanced เฉพาะตอนที่ไม่พอ */
import type { CreateLabImagePayload, LabImage } from '../../services/labImage';

export interface LabSettings {
  cpu: string;
  memory: string;
  disk: string;
  lifespan: string;
  ports: string;
  workdir: string;
  entrypoint: string;
  env: string;
}

/** ports / workdir / entrypoint ว่าง = ใช้ค่าที่ตั้งไว้ใน image (เติมหลังสแกนผ่าน) */
export const LAB_DEFAULTS: LabSettings = { cpu: '2', memory: '4', disk: '50', lifespan: '120', ports: '', workdir: '', entrypoint: '', env: '' };

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** "8080, 5173 8443" เป็น [8080, 5173, 8443] หรือข้อความ error */
function parsePorts(raw: string): number[] | string {
  const ports: number[] = [];
  for (const part of raw.split(/[\s,]+/).filter(Boolean)) {
    if (!/^\d+$/.test(part)) return `"${part}" is not a port number`;
    const port = Number(part);
    if (port < 1 || port > 65535) return `${port} is out of range (1-65535)`;
    if (ports.includes(port)) return `${port} is listed twice`;
    ports.push(port);
  }
  return ports;
}

type ImageConfig = Omit<CreateLabImagePayload, 'courseId' | 'repository' | 'tag' | 'fileSizeBytes' | 'description'>;

const NUMBERS = [
  ['cpu', 'CPU', 64],
  ['memory', 'Memory', 512],
  ['disk', 'Disk', 1000],
  ['lifespan', 'Time limit', 1440],
] as const;

/** คืนข้อความ error ถ้ากรอกผิด ไม่งั้นคืนส่วนตั้งค่าของ POST /lab-image */
export function toImageConfig(values: LabSettings): ImageConfig | string {
  for (const [key, name, max] of NUMBERS) {
    const n = Number(values[key]);
    if (!Number.isInteger(n) || n < 1 || n > max) return `${name} must be a whole number from 1 to ${max}.`;
  }
  const ports = parsePorts(values.ports);
  if (typeof ports === 'string') return ports;

  const envVars: Record<string, string> = {};
  for (const line of values.env.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const at = line.indexOf('=');
    const key = line.slice(0, at).trim();
    if (at < 1 || !ENV_KEY_PATTERN.test(key)) return `Environment variable "${line}" must look like NAME=value.`;
    envVars[key] = line.slice(at + 1).trim();
  }
  return {
    cpuRequirement: `${Number(values.cpu)}+`,
    memoryRequirement: `${Number(values.memory)}+`,
    diskSize: Number(values.disk),
    lifespanMinutes: Number(values.lifespan),
    exposedPorts: ports,
    entrypointScript: values.entrypoint.trim() || null,
    workdir: values.workdir.trim() || null,
    envVars: Object.keys(envVars).length ? envVars : null,
  };
}

/** ค่าที่ image ตัวนี้ใช้อยู่ — แสดงตอนกลับมาทำต่อ และเป็นค่าตั้งต้นตอนอัปตัวใหม่แทน */
export function settingsOf(image: LabImage): LabSettings {
  return {
    cpu: image.cpuRequirement.replace('+', ''),
    memory: image.memoryRequirement.replace('+', ''),
    disk: String(image.diskSize),
    lifespan: String(image.lifespanMinutes),
    ports: image.exposedPorts.join(', '),
    workdir: image.workdir ?? '',
    entrypoint: image.entrypointScript ?? '',
    env: Object.entries(image.envVars ?? {}).map(([k, v]) => `${k}=${v}`).join('\n'),
  };
}
