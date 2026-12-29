// หน้า Infrastructure key ตาม prototype (docs/key-management.zip) ข้อความจากเครื่องใส่ด้วย textContent เท่านั้น
'use strict';
const $ = (id) => document.getElementById(id);
const ZOOM = 1.2;
const HERE = ''; // เครื่องที่รัน vlab อยู่
const KNOWN = {
  master: ['Master node', 'Control plane'],
  register: ['Register node', 'Image registry'],
  webserver: ['Webserver', 'Public site'],
  [HERE]: ['Developer Workstation', 'Your machine'],
};
const CIRCLE = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z';
const STATUS = {
  Active: { css: 'active', icon: `${CIRCLE} M8 12.5l2.7 2.7L16 9.5` },
  Deprecated: { css: 'old', word: 'deprecated', icon: 'M12 3.5L2.5 20h19z M12 10v4.5 M12 17.5h.01' },
  Dead: { css: 'dead', word: 'dead', icon: `${CIRCLE} M9 9l6 6 M15 9l-6 6` },
  "Can't check": { css: 'unknown', word: "can't check", icon: `${CIRCLE} M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5 M12 16.5h.01` },
};
const WORST = ['Dead', 'Deprecated', "Can't check"];

let state = { nodes: [], checking: true, error: '' };
let chosen = null;
let shape = '';

function el(tag, css, ...children) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  node.append(...children);
  return node;
}

function icon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', 16); svg.setAttribute('height', 16); svg.setAttribute('viewBox', '0 0 24 24');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
}

// 3 เครื่อง = ตำแหน่งเดียวกับ prototype จำนวนอื่นกระจายรอบกลาง
function layout() {
  const order = Object.keys(KNOWN);
  const rank = (id) => (order.includes(id) ? order.indexOf(id) : order.length);
  const machines = state.nodes.filter((n) => n.id !== HERE).sort((a, b) => rank(a.id) - rank(b.id));
  const gap = machines.length > 1 ? Math.min(21, 76 / (machines.length - 1)) : 0;
  const placed = machines.map((n, i) => ({ ...n, x: 50 + (i - (machines.length - 1) / 2) * gap, y: 34 }));
  const here = state.nodes.find((n) => n.id === HERE);
  return here ? [...placed, { ...here, x: 50, y: 76 }] : placed;
}

function routeOf(node, all) {
  if (node.id !== HERE) return `M${node.x} 34 V56 H50 V76`;
  const machines = all.filter((n) => n.id !== HERE);
  if (!machines.length) return '';
  return `M50 76 V56 M${machines[0].x} 56 H${machines[machines.length - 1].x} ` + machines.map((n) => `M${n.x} 34 V56`).join(' ');
}

function draw() {
  const nodes = layout();
  const node = nodes.find((n) => n.id === chosen) || null;
  if (!node) chosen = null;
  const focused = document.activeElement?.dataset?.id;
  $('map').classList.toggle('chosen', !!node);
  $('layer').style.transform = node
    ? `translate(${34 - ZOOM * node.x}%, ${(node.y > 50 ? 74 : 34) - ZOOM * node.y}%) scale(${ZOOM})` : 'none';
  $('base').setAttribute('d', nodes.length > 1 ? routeOf({ id: HERE }, nodes) : '');
  $('route').setAttribute('d', node ? routeOf(node, nodes) : '');
  $('nodes').replaceChildren(...nodes.map((n) => drawNode(n)));
  if (focused !== undefined) [...$('nodes').children].find((b) => b.dataset.id === focused)?.focus();
  $('card').replaceChildren(...(node ? [drawCard(node)] : []));
  $('hint').textContent = node ? 'Press Esc or click the map to zoom out' : nodes.length ? 'Click a node to view its keys' : '';
  drawStatus();
}

function drawNode(n) {
  const [title, sub] = KNOWN[n.id] || [n.id, 'Your node'];
  const worst = WORST.find((s) => n.keys.some((k) => k.status === s));
  const first = n.waiting && !n.keys.length; // ยังไม่เคยมีผล ห้ามขึ้นว่า 0 keys
  const small = el('small', '', `${sub} · ${first ? 'checking...' : `${n.keys.length} ${n.keys.length === 1 ? 'key' : 'keys'}`}`);
  if (worst) {
    const total = n.keys.filter((k) => k.status === worst).length;
    small.append(' · ', el('em', `on-map-${STATUS[worst].css}`, `${total} ${STATUS[worst].word}`));
  }
  const img = el('img');
  img.src = n.id === HERE ? '/node-workstation.png' : '/node-server.png';
  img.alt = '';
  const button = el('button', `node${n.id === HERE ? ' here' : ''}${n.id === chosen ? ' on' : ''}`, el('span', 'tag', el('b', '', title), small), img);
  button.type = 'button';
  button.dataset.id = n.id;
  button.style.left = `${n.x}%`;
  button.style.top = `${n.y}%`;
  button.setAttribute('aria-pressed', n.id === chosen);
  button.onclick = (event) => { event.stopPropagation(); chosen = chosen === n.id ? null : n.id; draw(); };
  return button;
}

let shown = null; // การ์ดใบเดิมไม่เล่น animation ซ้ำตอนข้อมูลใหม่มา
function drawCard(n) {
  const close = el('button', '', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close key list');
  close.onclick = () => { chosen = null; draw(); };
  const rows = n.keys.map((key) => {
    const status = STATUS[key.status];
    const detail = [key.use, key.tail && `…${key.tail}`, key.note].filter(Boolean).join(' · ');
    return el('div', 'row', el('div', '', el('b', '', key.name), el('small', '', detail)), el('span', `state ${status.css}`, icon(status.icon), key.status));
  });
  if (n.waiting && !rows.length) rows.push(el('div', 'row', el('div', '', el('small', '', 'Checking this machine...'))));
  const card = el('section', `card${shown === n.id ? ' still' : ''}`,
    el('div', 'card-head', el('div', '', el('b', '', 'Key list'), el('small', '', (KNOWN[n.id] || [n.id])[0])), close), el('div', 'rows', ...rows));
  card.onclick = (event) => event.stopPropagation();
  shown = n.id;
  return card;
}

function drawStatus() {
  if (chosen === null) shown = null;
  const minutes = state.checkedAt ? Math.max(0, Math.floor((Date.now() - Date.parse(state.checkedAt)) / 60000)) : 0;
  const ago = minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
  $('status').textContent = state.checking ? 'Checking your machines...' : state.error || (state.checkedAt ? `Checked ${ago}` : '');
  $('status').classList.toggle('problem', !state.checking && !!state.error);
  $('again').disabled = state.checking;
}

async function load() {
  try {
    const response = await fetch('/api/state');
    state = await response.json();
  } catch {
    state = { ...state, checking: false, error: 'vlab console has stopped. Start it again in the terminal.' };
  }
  const now = JSON.stringify(state.nodes);
  if (now !== shape) { shape = now; draw(); } else drawStatus();
}

async function check() {
  state.checking = true;
  drawStatus();
  try { await fetch('/api/check', { method: 'POST', headers: { 'X-Vlab': '1' } }); } catch { /* load() บอกเอง */ }
  load();
}

$('map').onclick = () => { if (chosen !== null) { chosen = null; draw(); } };
$('again').onclick = (event) => { event.stopPropagation(); check(); };
$('section').onclick = () => {
  const open = $('section').getAttribute('aria-expanded') !== 'true';
  $('section').setAttribute('aria-expanded', open);
  $('link').hidden = !open;
};
window.addEventListener('keydown', (event) => { if (event.key === 'Escape' && chosen !== null) { chosen = null; draw(); } });
setInterval(load, 2000);
check();
