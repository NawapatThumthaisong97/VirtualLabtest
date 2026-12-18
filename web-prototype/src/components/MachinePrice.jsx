import React from 'react';
import { MACHINE } from '../pricing.js';

// ราคามาจากระบบ อาจารย์แก้เองไม่ได้
export default function MachinePrice() {
  return (
    <dl style={{ margin: 0, display: 'flex', flexWrap: 'wrap', gap: '12px 28px' }}>
      {[['Machine', `${MACHINE.type} (On-Demand)`], ['USD per machine-hour', `$${MACHINE.usdPerHour}`]].map(([label, value]) => (
        <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <dt style={{ fontSize: 13, fontWeight: 600 }}>{label}</dt>
          <dd style={{ margin: 0, minHeight: 40, display: 'flex', alignItems: 'center', fontSize: 15 }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
