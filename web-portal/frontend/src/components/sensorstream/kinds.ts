/**
 * การ์ดแต่ละชนิดในหน้า Stream designer (ตาม prototype Main.dc.html)
 * function = การ์ด openwhisk / lambda / github ชื่อการ์ด = ชื่อฟังก์ชันใน catalog (backend sensorstream_faasr.py)
 */
import type { Graph, GraphNode, NodeKind, Platform } from '../../services/sensorstream';

export type KindMeta = { title: string; sub: string; color: string; tint: string; logo: string; server?: Platform };

const IMG = '/sensorstream';

export const KINDS: Record<NodeKind, KindMeta> = {
  trigger: { title: 'Trigger', sub: 'Schedule', color: '#2B2F3B', tint: '#2B2F3B', logo: `${IMG}/icon-trigger-clock.png` },
  lambda: { title: 'R function', sub: 'AWS Lambda', color: '#D86613', tint: '#D86613', logo: `${IMG}/logo-aws-lambda.png`, server: 'AWS' },
  github: { title: 'R function', sub: 'GitHub Actions', color: '#2088FF', tint: '#FFFFFF', logo: `${IMG}/logo-github-actions.png`, server: 'GH' },
  openwhisk: { title: 'R function', sub: 'OpenWhisk', color: '#00876F', tint: '#FFFFFF', logo: `${IMG}/logo-openwhisk.png`, server: 'OW' },
  device: { title: 'IoT Device', sub: 'Webcam / sensor', color: '#2B2F3B', tint: '#2B2F3B', logo: `${IMG}/icon-iot-device.png` },
  broker: { title: 'MQTT Broker', sub: 'Mosquitto', color: '#3C5280', tint: '#FFFFFF', logo: `${IMG}/logo-mosquitto.png` },
  bridge: { title: 'Bridge', sub: 'MQTT → workflow', color: '#2B2F3B', tint: '#2B2F3B', logo: `${IMG}/icon-bridge.png` },
  datastore: { title: 'Datastore', sub: 'Virtual Lab S3', color: '#3F8624', tint: '#3F8624', logo: `${IMG}/logo-s3-bucket.png` },
};

export const FN_KINDS: NodeKind[] = ['lambda', 'github', 'openwhisk'];
export const KIND_OF_SERVER: Record<Platform, NodeKind> = { OW: 'openwhisk', AWS: 'lambda', GH: 'github' };
export const isFn = (n?: GraphNode | null) => !!n && FN_KINDS.includes(n.kind);

/** เหมือน backend (stack_service): ตัวเล็ก, อักษรอื่นเป็น -, ยาวสุด 20 */
export function slugOf(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20).replace(/-+$/, '') || 'stack';
}

export const BRIDGE_MINUTES = ['5', '15', '30', '60'];

/** bridge เก็บเป็น interval_seconds (backend ขั้นต่ำ 300) หน้าเว็บแสดงเป็นนาที */
export function bridgeMinutes(n?: GraphNode) {
  const raw = Number(n?.props?.interval_seconds ?? 300);
  return String(Math.round((Number.isFinite(raw) ? raw : 300) / 60));
}

export function intervalOf(graph: Graph) {
  return bridgeMinutes(graph.nodes.find((n) => n.kind === 'bridge'));
}

/** stack ใหม่เริ่มจากรูปของ Phase 3 (รันผ่านจริง) */
export function defaultGraph(): Graph {
  const n = (id: string, kind: NodeKind, x: number, y: number, name: string, props: Record<string, unknown> = {}): GraphNode =>
    ({ id, kind, x, y, name, props });
  return {
    nodes: [
      n('n1', 'device', 20, 30, 'home-cam', { detect: 'teddy bear', every: '5' }),
      n('n2', 'broker', 260, 30, 'mosquitto'),
      n('n3', 'bridge', 500, 30, 'bridge', { interval_seconds: 300 }),
      n('n4', 'openwhisk', 260, 230, 'fetch_data'),
      n('n5', 'lambda', 500, 230, 'summarize'),
      n('n6', 'github', 760, 150, 'report'),
      n('n7', 'datastore', 760, 330, 'sensor-data'),
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2' },
      { id: 'e2', from: 'n2', to: 'n3' },
      { id: 'e3', from: 'n3', to: 'n4' },
      { id: 'e4', from: 'n4', to: 'n5' },
      { id: 'e5', from: 'n5', to: 'n6' },
      { id: 'e6', from: 'n5', to: 'n7' },
    ],
  };
}
