/**
 * เนื้อหาของ Data flow quiz 3 step (ตาม data-flow-quiz.zip: react/quizSteps.jsx)
 * พิกัดเป็น px ในกรอบ diagram ของแต่ละ step
 * groups = กล่องพื้นหลัง, slots = ช่องให้วางการ์ด, lines = เส้น SVG, chips = ป้ายบนเส้น
 */
import type { ReactNode } from 'react';

export type LineColor = { stroke: string; bg?: string; fg?: string };
export type Head = 'right' | 'left' | 'down';
export type QuizCard = { name: string; desc: string };
export type QuizStep = {
  id: string;
  label: string;
  prompt: ReactNode;
  size: { w: number; h: number };
  groups: { title: string; x: number; y: number; w: number; h: number; body?: string; inner?: { x: number; y: number; w: number; h: number; text: string } }[];
  slots: { id: string; x: number; y: number; w: number; h: number }[];
  lines: { d: string; color: LineColor; head: Head; at: [number, number] }[];
  chips: { text: string; x: number; y: number; color: LineColor }[];
  cards: Record<string, QuizCard>;
  answer: Record<string, string>;
  messages: { right: string; wrong: string; empty: string };
};

const LAMBDA: QuizCard = {
  name: 'AWS Lambda',
  desc: 'Runs functions in the cloud. Scales without limit and you pay only while it runs. Takes heavy or large jobs off the edge, but needs the internet to work.',
};

const PURPLE: LineColor = { stroke: '#B045C8', bg: '#F3E3F7', fg: '#9C2FB5' };
const ORANGE: LineColor = { stroke: '#E07A2F', bg: '#FBE6D8', fg: '#C4560F' };
const GREEN: LineColor = { stroke: '#12946B', bg: '#DDF1EA', fg: '#0E7A57' };
const BLACK: LineColor = { stroke: '#333333' };

export const QUIZ_STEPS: QuizStep[] = [
  {
    id: 'edge',
    label: 'Step 1 of 3 · At the forest edge',
    prompt: (
      <>
        Cameras in the forest send messages over <strong>Tailscale</strong> to the <strong>Raspberry Pi</strong>. Each message goes
        through 3 steps before it can be processed: <strong>receive the message → store it and start the workflow → process it</strong>.
        <br />Drag the cards into place in the order the data flows.
      </>
    ),
    size: { w: 760, h: 250 },
    groups: [
      { title: 'IoT Devices', x: 0, y: 84, w: 180, h: 76, body: 'Tailscale' },
      { title: 'Raspberry Pi or VMs', x: 260, y: 0, w: 500, h: 250 },
    ],
    slots: [
      { id: 's1', x: 284, y: 52, w: 150, h: 46 },
      { id: 's2', x: 284, y: 168, w: 150, h: 46 },
      { id: 's3', x: 578, y: 102, w: 150, h: 46 },
    ],
    lines: [
      { d: 'M180 122H254', color: BLACK, head: 'right', at: [260, 122] },
      { d: 'M359 98V162', color: BLACK, head: 'down', at: [359, 168] },
      { d: 'M434 191H512V125H572', color: BLACK, head: 'right', at: [578, 125] },
    ],
    chips: [],
    cards: {
      mosquitto: { name: 'Mosquitto', desc: 'Receives messages from IoT devices over MQTT and holds them for whoever is listening. It doesn’t think or calculate, it just receives and passes messages on, fast.' },
      bridge: { name: 'Bridge', desc: 'Collects messages from the other parts, then tells the workflow to start. It spreads the data on to other places.' },
      openwhisk: { name: 'OpenWhisk', desc: 'Runs functions on a local machine: opens a container to do the work and closes it when done, like Lambda, but close to the data and still working when the internet is down.' },
    },
    answer: { s1: 'mosquitto', s2: 'bridge', s3: 'openwhisk' },
    messages: {
      right: 'Correct! Mosquitto receives, the Bridge stores and starts the workflow, OpenWhisk processes.',
      wrong: 'Not quite. Which part hears the camera first?',
      empty: 'Place all three cards first.',
    },
  },
  {
    id: 'cloud',
    label: 'Step 2 of 3 · To the cloud',
    prompt: (
      <>
        The station did its part. Now the heavy work moves to the <strong>AWS Cloud</strong>: the station <strong>writes</strong> its files
        to cloud storage and <strong>passes the work</strong> to a cloud function, which <strong>writes</strong> its results to the same storage.
        <br />Drag the cards into place.
      </>
    ),
    size: { w: 640, h: 430 },
    groups: [
      { title: 'Raspberry Pi or VMs', x: 280, y: 0, w: 300, h: 130, inner: { x: 350, y: 60, w: 160, h: 44, text: 'Technology X' } },
      { title: 'AWS Cloud', x: 0, y: 210, w: 640, h: 220 },
    ],
    slots: [
      { id: 'c1', x: 40, y: 280, w: 150, h: 110 },
      { id: 'c2', x: 330, y: 330, w: 200, h: 56 },
    ],
    lines: [
      { d: 'M430 104V150H115V274', color: PURPLE, head: 'down', at: [115, 280] },
      { d: 'M430 104V324', color: ORANGE, head: 'down', at: [430, 330] },
      { d: 'M330 358H262V335H196', color: PURPLE, head: 'left', at: [190, 335] },
    ],
    chips: [
      { text: 'Write', x: 210, y: 137, color: PURPLE },
      { text: 'Pass work', x: 382, y: 168, color: ORANGE },
      { text: 'Write', x: 250, y: 345, color: PURPLE },
    ],
    cards: {
      s3: { name: 'Amazon S3', desc: 'File storage in the cloud that every function shares. Functions hand data to each other by leaving files here for the next one to pick up. It doesn’t calculate anything, it just keeps files safe.' },
      lambda: LAMBDA,
    },
    answer: { c1: 's3', c2: 'lambda' },
    messages: {
      right: 'Correct! Lambda does the heavy work, and both sides write their files to S3.',
      wrong: 'Not quite. Which one only stores files, and which one runs code?',
      empty: 'Place both cards first.',
    },
  },
  {
    id: 'report',
    label: 'Step 3 of 3 · The evening report',
    prompt: (
      <>
        Every evening the researchers want their report. A job <strong>outside the AWS Cloud</strong> <strong>reads</strong> the files from
        cloud storage and builds the report once a day.
        <br />Which one should run it? Drag one card into the box.
      </>
    ),
    size: { w: 400, h: 470 },
    groups: [
      { title: 'AWS Cloud', x: 0, y: 0, w: 400, h: 190, inner: { x: 50, y: 70, w: 220, h: 56, text: 'Technology X' } },
      { title: 'Outside the cloud', x: 0, y: 270, w: 400, h: 200 },
    ],
    slots: [{ id: 'o1', x: 50, y: 360, w: 220, h: 56 }],
    lines: [{ d: 'M270 98H320V388H278', color: GREEN, head: 'left', at: [270, 388] }],
    chips: [{ text: 'Read', x: 292, y: 216, color: GREEN }],
    cards: {
      jenkins: { name: 'Jenkins', desc: 'A CI/CD server you have to keep running all the time, waiting to test and deploy new code.' },
      lambda: LAMBDA,
      github: { name: 'GitHub Actions', desc: 'Runs a workflow on GitHub’s machines only when it is triggered, then shuts down. Nothing to keep running, and free for small jobs.' },
    },
    answer: { o1: 'github' },
    messages: {
      right: 'Correct! GitHub Actions wakes up each evening, reads the files from S3 and builds the report, with no server left running.',
      wrong: 'Not quite. The job runs outside the AWS Cloud, once a day. Which one doesn’t need to stay on?',
      empty: 'Place a card in the box first.',
    },
  },
];
