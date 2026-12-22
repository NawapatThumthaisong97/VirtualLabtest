/**
 * Sensorstream API (docs/SENSORSTREAM_API.md) ใต้ /v1/sensorstream
 * ชื่อฟิลด์ตาม app/schemas/sensorstream_schema.py (camelCase) ยกเว้น results/* ที่ส่ง summary.json จาก R ตรง ๆ
 */
import { isAxiosError } from 'axios';
import apiClient, { API_URL } from './api';

const BASE = '/v1/sensorstream';

type Envelope<T> = { success: boolean; message: string; data: T };
const unwrap = <T>(response: unknown): T => (response as Envelope<T>).data;

export type Platform = 'OW' | 'AWS' | 'GH';
export type NodeKind = 'device' | 'broker' | 'bridge' | 'trigger' | 'github' | 'lambda' | 'openwhisk' | 'datastore';
export type StackStatus = 'draft' | 'deploying' | 'running' | 'paused' | 'stopped' | 'deleting' | 'deleted' | 'failed';

export interface CatalogArgument {
  name: string;
  type: 'string' | 'integer';
  required: boolean;
  default?: unknown;
  description: string;
}

export interface CatalogFunction {
  name: string;
  actionName: string;
  title: string;
  description: string;
  platforms: Platform[];
  arguments: CatalogArgument[];
  reads: string[];
  writes: string[];
}

export interface CatalogDevice {
  type: string;
  title: string;
  description: string;
  topic: string;
  messageFields: string[];
}

export interface Catalog {
  functions: CatalogFunction[];
  devices: CatalogDevice[];
}

export interface GraphNode {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  name: string;
  props: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface StackItem {
  id: string;
  name: string;
  slug: string;
  status: StackStatus;
  latestRevision: number;
  deployedRevision: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StackDetail extends StackItem {
  ownerId: string;
  graph: Graph;
}

export interface ValidationIssue {
  code: string;
  message: string;
  nodeId?: string | null;
  edgeId?: string | null;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  intervalSeconds: number | null;
  faasrJson: Record<string, unknown> | null;
}

export type JobStepStatus = 'pending' | 'running' | 'done' | 'failed';

export interface JobStep {
  name: string;
  status: JobStepStatus;
  error?: string | null;
  [key: string]: unknown;
}

export interface JobItem {
  id: string;
  stackId: string;
  kind: 'deploy' | 'delete' | string;
  revision: number | null;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  steps: JobStep[];
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface RunAction {
  name: string;
  done: boolean;
  log?: string | null;
}

export interface RunItem {
  invocationId: string;
  startedAt: string | null;
  status: 'succeeded' | 'running' | 'failed';
  actions: RunAction[];
}

export interface Period {
  start: string;
  end: string;
  seconds: number;
  ongoing?: boolean;
}

/** summary.json จาก summarize.R (snake_case ตามไฟล์) */
export interface Summary {
  date: string;
  device: string;
  first_ts: string | null;
  last_ts: string | null;
  observed_seconds: number;
  present_pct: number | null;
  moves: number;
  missing: Period[];
  no_data: Period[];
}

export interface DeviceCredentials {
  device: string;
  mqttUser: string;
  password: string;
  topic: string;
}

/** error ของ backend: { error: { code, message } } */
export function apiError(error: unknown): { status: number; code: string; message: string } {
  if (isAxiosError(error)) {
    const body = error.response?.data as { error?: { code?: string; message?: string }; message?: string } | undefined;
    return {
      status: error.response?.status ?? 0,
      code: body?.error?.code ?? 'network_error',
      message: body?.error?.message ?? body?.message ?? error.message,
    };
  }
  return { status: 0, code: 'unknown', message: error instanceof Error ? error.message : String(error) };
}

const stack = (id: string) => `${BASE}/stacks/${id}`;

export const sensorstream = {
  catalog: async () => unwrap<Catalog>(await apiClient.get(`${BASE}/catalog`)),

  listStacks: async () => unwrap<StackItem[]>(await apiClient.get(`${BASE}/stacks`)),
  getStack: async (id: string) => unwrap<StackDetail>(await apiClient.get(stack(id))),
  createStack: async (body: { name: string; graph: Graph }) =>
    unwrap<StackDetail>(await apiClient.post(`${BASE}/stacks`, body)),
  saveStack: async (id: string, body: { name: string; graph: Graph; baseRevision: number }) =>
    unwrap<StackDetail>(await apiClient.put(stack(id), body)),

  validateGraph: async (graph: Graph, slug?: string) =>
    unwrap<ValidationResult>(await apiClient.post(`${BASE}/validate`, { graph, slug })),

  deploy: async (id: string) => unwrap<JobItem>(await apiClient.post(`${stack(id)}/deploy`)),
  job: async (id: string, jobId: string) => unwrap<JobItem>(await apiClient.get(`${stack(id)}/jobs/${jobId}`)),

  pause: async (id: string) => unwrap<StackItem>(await apiClient.post(`${stack(id)}/pause`)),
  resume: async (id: string) => unwrap<StackItem>(await apiClient.post(`${stack(id)}/resume`)),
  stop: async (id: string) => unwrap<StackItem>(await apiClient.post(`${stack(id)}/stop`)),
  remove: async (id: string, confirmName: string) =>
    unwrap<JobItem>(await apiClient.delete(stack(id), { data: { confirmName } })),

  runs: async (id: string, limit = 20) =>
    unwrap<RunItem[]>(await apiClient.get(`${stack(id)}/runs`, { params: { limit } })),
  run: async (id: string, invocationId: string) =>
    unwrap<RunItem>(await apiClient.get(`${stack(id)}/runs/${encodeURIComponent(invocationId)}`)),

  summary: async (id: string) => unwrap<Summary>(await apiClient.get(`${stack(id)}/results/summary`)),
  history: async (id: string, date: string) =>
    unwrap<Summary>(await apiClient.get(`${stack(id)}/results/history`, { params: { date } })),
  /** เปิดในแท็บใหม่ server ตอบพร้อม CSP sandbox (ไม่มีสคริปต์) */
  reportUrl: (id: string) => `${API_URL}${stack(id)}/results/report`,

  issueCredentials: async (id: string, device: string) =>
    unwrap<DeviceCredentials>(await apiClient.post(`${stack(id)}/devices/${encodeURIComponent(device)}/credentials`)),
};
