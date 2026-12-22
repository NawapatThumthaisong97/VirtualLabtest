/**
 * Mission brief ก่อน Data flow quiz (ตาม data-flow-quiz.zip: react/InstructionPage.jsx)
 * ปุ่มย้อนกลับเป็น slot ให้หน้าแม่ใส่ Link ของตัวเอง (หน้า designer มี animation ตอนกลับหน้าแรก)
 */
import type { ReactNode } from 'react';
import mapImage from '../../../assets/sensorstream/capybara-map.jpg';

export default function InstructionPage({ onStart, back }: { onStart: () => void; back?: ReactNode }) {
  return (
    <section aria-label="Instruction" style={{ padding: '24px 32px 48px', display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 980, fontFamily: "'Noto Sans', system-ui, sans-serif", color: '#111' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {back}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#555' }}>Sensorstream lab</span>
          <h2 style={{ margin: 0, fontFamily: "'Lora', Georgia, serif", fontSize: 40, fontWeight: 600, color: '#222' }}>Instruction</h2>
        </div>
      </div>

      <img
        src={mapImage}
        alt="Illustrated map: cameras in the western forest send data to a Raspberry Pi station at the forest edge, which connects to the AWS cloud with towers, servers and village homes"
        style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '1600 / 817', objectFit: 'cover', borderRadius: 14, border: '1px solid #DDDDDD' }}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 18, lineHeight: 1.6, color: '#333' }}>
        <h3 style={{ margin: 0, fontSize: 24, fontWeight: 600, color: '#111' }}>Mission: The Capybara Watch</h3>
        <p style={{ margin: 0 }}>A herd of capybaras keeps wandering out of the western forest and into the village gardens. Researchers placed cameras across the forest to warn villagers before the capybaras arrive.</p>
        <p style={{ margin: 0 }}>But the forest has limits:</p>
        <ul style={{ margin: 0, paddingLeft: 24, display: 'flex', flexDirection: 'column', gap: 8, listStyle: 'disc' }}>
          <li><strong style={{ color: '#111' }}>No internet in the forest.</strong> Only the station at the forest edge (Raspberry Pi) can reach the cloud.</li>
          <li><strong style={{ color: '#111' }}>Cameras run on batteries.</strong> They can send short messages, not photos.</li>
          <li><strong style={{ color: '#111' }}>Alerts must be fast,</strong> even when the internet is down.</li>
          <li><strong style={{ color: '#111' }}>Every evening, researchers want a report</strong> of how often the capybaras came out.</li>
        </ul>
        <span aria-hidden="true" style={{ height: 1, background: '#8A8A8A', margin: '6px 0' }} />
        <p style={{ margin: 0 }}><strong style={{ color: '#111' }}>Your mission:</strong> design a system that carries data from the forest cameras, through the station, up to the cloud, so villagers get alerts and researchers get their report.</p>
      </div>

      <button type="button" onClick={onStart} style={{ alignSelf: 'flex-start', minHeight: 44, padding: '0 28px', border: 0, borderRadius: 6, background: '#000', color: '#fff', font: 'inherit', fontSize: 17, fontWeight: 600, cursor: 'pointer' }}>
        Let’s start!
      </button>
    </section>
  );
}
