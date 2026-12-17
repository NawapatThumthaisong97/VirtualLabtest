// Generated from design-reference/SchedulePage.dc.html by dc2react.py — edit freely.
import React from 'react';
import '../styles/SchedulePage.css';

class SchedulePage extends React.Component {
  constructor(props) {
    super(props);
    this.courses = [
      { code: 'CS261', enrolled: 42, labs: ['Software Engineering Fundamentals', 'Team Project Sandbox'] },
      { code: 'CS251', enrolled: 35, labs: ['Database Systems', 'SQL Practice'] },
      { code: 'CS223', enrolled: 60, labs: ['Intro to Data Science with Python', 'Kata Containers on Kubernetes'] }
    ];
    this.rooms = [{ name: 'Lab Room 1', seats: 40 }, { name: 'Lab Room 2', seats: 30 }, { name: 'Lab Room 3', seats: 60 }];
    this.SLOTS = [['08:00', '10:00'], ['10:00', '12:00'], ['13:00', '15:00'], ['15:00', '17:00']];
    this.others = [
      { room: 0, date: '2026-12-18', slot: 0, who: 'CS213 · Data Structures' },
      { room: 0, date: '2026-12-18', slot: 1, who: 'CS213 · Data Structures' },
      { room: 0, date: '2026-12-21', slot: 2, who: 'CS284 · Computer Networks' },
      { room: 0, date: '2026-12-21', slot: 3, who: 'CS284 · Computer Networks' },
      { room: 0, date: '2026-12-22', slot: 1, who: 'CS211 · Web Programming' },
      { room: 0, date: '2026-12-22', slot: 2, who: 'CS211 · Web Programming' },
      { room: 0, date: '2026-12-22', slot: 3, who: 'CS102 · Intro to Programming' },
      { room: 0, date: '2026-12-23', slot: 1, who: 'CS211 · Web Programming' },
      { room: 0, date: '2026-12-24', slot: 0, who: 'CS341 · Operating Systems' },
      { room: 0, date: '2026-12-24', slot: 1, who: 'CS341 · Operating Systems' },
      { room: 0, date: '2026-12-24', slot: 2, who: 'CS213 · Data Structures' },
      { room: 0, date: '2026-12-24', slot: 3, who: 'CS213 · Data Structures' },
      { room: 0, date: '2026-12-28', slot: 0, who: 'CS213 · Data Structures' },
      { room: 0, date: '2026-12-30', slot: 2, who: 'CS284 · Computer Networks' },
      { room: 1, date: '2026-12-21', slot: 0, who: 'CS102 · Intro to Programming' },
      { room: 1, date: '2026-12-21', slot: 1, who: 'CS102 · Intro to Programming' },
      { room: 1, date: '2026-12-22', slot: 2, who: 'CS284 · Computer Networks' },
      { room: 1, date: '2026-12-24', slot: 0, who: 'CS102 · Intro to Programming' },
      { room: 2, date: '2026-12-21', slot: 1, who: 'CS341 · Operating Systems' },
      { room: 2, date: '2026-12-30', slot: 2, who: 'CS341 · Operating Systems' },
      { room: 2, date: '2026-12-30', slot: 3, who: 'CS341 · Operating Systems' }
    ];
    this.state = {
      booking: false, course: -1, lab: 0, mode: -1, date: '2026-12-21', start: '10:00', end: '12:00', students: 30,
      repeat: true, prewarm: true, toast: '', priceKind: 'ondemand', rate: '0.0416', weeks: '16', dur: 120, viewY: 2026, viewM: 11, bStep: 0, allStudents: true, slot: -1, dayView: '', findFree: false, zoom: '50% 50%',
      room: 0,
      bookings: ['01','08','15','22','29'].map((d) => ({ code: 'CS261', lab: 'Software Engineering Fundamentals', mode: 0, room: 0, start: '08:00', end: '10:00', date: '2026-12-' + d, repeat: false }))
        .concat(['03','10','17','24','31'].map((d) => ({ code: 'CS251', lab: 'Database Systems', mode: 1, start: '13:00', end: '15:00', date: '2026-12-' + d, repeat: false })))
    };
  }
  componentWillUnmount() { clearTimeout(this.t); }
  setTime(startMin, dur) {
    const st = Math.min(Math.max(startMin, 6 * 60), 22 * 60);
    const f = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    this.setState({ start: f(st), end: f(st + dur), dur });
  }
  startMin() { const m = /^(\d{1,2}):(\d{2})/.exec(this.state.start || ''); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 600; }
  top() { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {} }
  confirm() {
    const s = this.state;
    if (s.course < 0 || s.mode < 0) return;
    const c = this.courses[s.course];
    const b = { code: c.code, lab: c.labs[s.lab] || c.labs[0], mode: s.mode, room: s.mode === 0 ? s.room : -1, start: s.start, end: s.end, date: s.date, repeat: false, pending: true };
    this.setState({ bookings: s.bookings.concat([b]), booking: false, toast: 'Request sent: ' + c.code + ' on ' + s.date + ', ' + s.start + '\u2013' + s.end + (s.mode === 0 ? ' in ' + this.rooms[s.room].name : ' (online)') + '. Waiting for admin approval.', course: -1, mode: -1, lab: 0, bStep: 0, allStudents: true, slot: -1, dayView: '' });
    this.top();
    clearTimeout(this.t);
    this.t = setTimeout(() => this.setState({ toast: '' }), 8000);
  }
  navTo(k) {
    return (e) => { if (this.props.go) { if (e && e.preventDefault) e.preventDefault(); this.props.go(k); } };
  }
  renderVals() {
    const s = this.state;
    const bk = s.booking;
    const hidden = '36px 40px auto 40px';
    const ring = (on) => on ? '3px solid #111111' : '3px solid transparent';
    const first = new Date(2026, 10, 30);
    const cells = [];
    for (let k = 0; k < 35; k++) {
      const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + k);
      const inMonth = d.getMonth() === 11;
      const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const events = !inMonth ? [] : s.bookings.filter((b) => {
        const bd = new Date(b.date + 'T00:00:00');
        if (isNaN(bd)) return false;
        if (b.repeat) return d >= bd && d.getDay() === bd.getDay();
        return iso === b.date;
      }).map((b) => ({
        text: b.start + ' ' + b.code + ' \u00b7 ' + b.lab,
        title: b.code + ' \u00b7 ' + b.lab + ', ' + b.start + '\u2013' + b.end + (b.pending ? ' (waiting for approval)' : ''),
        outline: b.pending ? '1px dashed #B45309' : 'none',
        edge: b.pending ? '#B45309' : b.mode === 0 ? '#1F4E8C' : '#6D28D9',
        bg: b.pending ? '#FFFBEB' : b.mode === 0 ? '#E8EEF7' : '#F1EBFD'
      }));
      const today = iso === '2026-12-17';
      cells.push({ label: String(d.getDate()), events, bg: inMonth ? '#FFFFFF' : '#FAFAFA', color: inMonth ? (today ? '#0A6CC2' : '#111111') : '#6B6B6B', weight: today ? '700' : '500' });
    }
    const course = s.course >= 0 ? this.courses[s.course] : null;
    const enrolled = s.course >= 0 ? this.courses[s.course].enrolled : 30;
    const n = s.allStudents ? enrolled : Math.max(0, parseInt(s.students, 10) || 0);
    const CAMPUS = 18;
    const campus = s.mode === 0 ? n : 0;
    const cloud = n - campus;
    const ready = s.course >= 0 && s.mode >= 0;
    const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 0; };
    const mins = Math.max(0, toMin(s.end) - toMin(s.start)) + (s.prewarm ? 10 : 0);
    const hrs = mins / 60;
    const rate = Math.max(0, parseFloat(s.rate) || 0);
    const weeks = s.repeat ? Math.max(1, parseInt(s.weeks, 10) || 1) : 1;
    const mh = cloud * hrs;
    const usd = (v) => '$' + v.toFixed(2);
    const onsite = s.mode === 0;
    const slotOf = (st) => this.SLOTS.findIndex((x) => x[0] === st);
    const roomBook = this.others.concat(s.bookings.filter((x) => x.mode === 0 && x.room >= 0).map((x) => ({ room: x.room, date: x.date, slot: slotOf(x.start), who: x.code + ' \u00b7 ' + x.lab, mine: true, pending: x.pending })));
    const clash = [];
    const busyDays = new Set(onsite ? roomBook.filter((x) => x.room === s.room).map((x) => x.date) : []);
    const fmtDay = (iso) => { const d = new Date(iso + 'T00:00:00'); return isNaN(d) ? iso : ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()] + ' ' + d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]; };
    const roomName = this.rooms[s.room].name;
    return {
      showChrome: !this.props.embedded,
      goBuild: this.navTo('build'), goSchedule: this.navTo('schedule'), goList: this.navTo('list'), goDocs: this.navTo('docs'),
      
      calOp: bk ? 0 : 1, calShift: bk ? 'translateY(-16px)' : 'translateY(0)', calPointer: bk ? 'none' : 'inherit',
      calHidden: bk ? 'true' : 'false', calPos: bk ? 'absolute' : 'relative', calInset: bk ? hidden : 'inherit',
      calVis: bk ? 'hidden' : 'inherit', calVisDelay: bk ? '450ms' : '0ms', calDelay: bk ? '0ms' : '250ms',
      bookOp: bk ? 1 : 0, bookShift: bk ? 'translateY(0)' : 'translateY(16px)', bookPointer: bk ? 'inherit' : 'none',
      bookHidden: bk ? 'false' : 'true', bookPos: bk ? 'relative' : 'absolute', bookInset: bk ? 'inherit' : hidden,
      bookVis: bk ? 'inherit' : 'hidden', bookVisDelay: bk ? '0ms' : '450ms', bookDelay: bk ? '250ms' : '0ms',
      openBooking: () => { this.setState({ booking: true, toast: '', bStep: 0, slot: -1, dayView: '', findFree: false }); this.top(); },
      closeBooking: () => { this.setState({ booking: false }); this.top(); },
      showToast: !!s.toast && !bk, toastText: s.toast,
      cells,
      pickCourse0: () => this.setState({ course: 0, lab: 0 }), pickCourse1: () => this.setState({ course: 1, lab: 0 }), pickCourse2: () => this.setState({ course: 2, lab: 0 }),
      course0Ring: ring(s.course === 0), course1Ring: ring(s.course === 1), course2Ring: ring(s.course === 2),
      course0Pressed: String(s.course === 0), course1Pressed: String(s.course === 1), course2Pressed: String(s.course === 2),
      courseCode: course ? course.code : 'the course you pick',
      labOptions: (course ? course.labs : ['Pick a course first']).map((l, i) => ({ value: String(i), label: l })),
      labValue: String(s.lab),
      onLab: (e) => this.setState({ lab: parseInt(e.target.value, 10) || 0 }),
      pickMode0: () => this.setState({ mode: 0 }), pickMode1: () => this.setState({ mode: 1 }),
      mode0Ring: ring(s.mode === 0), mode1Ring: ring(s.mode === 1),
      mode0Pressed: String(s.mode === 0), mode1Pressed: String(s.mode === 1),
      date: s.date, start: s.start, end: s.end, students: String(s.students), repeat: s.repeat, prewarm: s.prewarm,
      onDate: (e) => this.setState({ date: e.target.value }),
      onStart: (e) => this.setState({ start: e.target.value }),
      onEnd: (e) => this.setState({ end: e.target.value }),
      onStudents: (e) => this.setState({ students: e.target.value }),
      onRepeat: (e) => this.setState({ repeat: e.target.checked }),
      onPrewarm: (e) => this.setState({ prewarm: e.target.checked }),
      summaryLine: !ready ? 'Pick a course and a class session to see where your students\u2019 labs will run.'
        : n + ' students ' + (s.mode === 0 ? 'in ' + roomName : 'online') + ', ' + fmtDay(s.date) + ', ' + s.start + '\u2013' + s.end + (s.prewarm ? ', machines ready 10 minutes early' : ''),
      campusPct: n ? (campus / n * 100) + '%' : '0%',
      cloudPct: n ? (cloud / n * 100) + '%' : '0%',
      campusText: campus + ' on campus machines',
      cloudText: cloud + ' in the cloud',
      priceKind: s.priceKind, rate: s.rate, weeks: s.weeks,
      monthLabel: ['January','February','March','April','May','June','July','August','September','October','November','December'][s.viewM] + ' ' + s.viewY,
      prevMonth: () => { const m = s.viewM - 1; this.setState(m < 0 ? { viewM: 11, viewY: s.viewY - 1 } : { viewM: m }); },
      nextMonth: () => { const m = s.viewM + 1; this.setState(m > 11 ? { viewM: 0, viewY: s.viewY + 1 } : { viewM: m }); },
      pickDays: (() => {
        const out = []; const firstDow = (new Date(s.viewY, s.viewM, 1).getDay() + 6) % 7; const days = new Date(s.viewY, s.viewM + 1, 0).getDate();
        const todayIso = '2026-12-17';
        for (let k = 0; k < 42; k++) {
          const dnum = k - firstDow + 1; const valid = dnum >= 1 && dnum <= days;
          if (!valid && k >= 35 && k - firstDow + 1 > days) continue;
          const iso = s.viewY + '-' + String(s.viewM + 1).padStart(2, '0') + '-' + String(Math.max(dnum, 1)).padStart(2, '0');
          const past = valid && iso < todayIso; const sel = valid && iso === s.date;
          out.push({ dot: valid && busyDays.has(iso) && !sel ? 'radial-gradient(circle at 50% 86%, #D97706 2.5px, transparent 3px)' : 'none', label: valid ? String(dnum) : '', vis: valid ? 'inherit' : 'hidden', pressed: String(sel), aria: valid ? iso : 'empty',
            bg: sel ? '#000000' : (iso === todayIso && valid ? '#F4F4F5' : 'transparent'), fg: sel ? '#FFFFFF' : past ? '#A3A3A3' : '#111111',
            weight: sel ? '700' : '500', cursor: past || !valid ? 'default' : 'pointer',
            pick: () => { if (valid && !past) this.setState({ date: iso }); } });
        }
        return out;
      })(),
      dateLine: (() => { const d = new Date(s.date + 'T00:00:00'); if (isNaN(d)) return 'Pick a day'; const wd = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getDay()]; return 'Class on ' + wd + ' ' + d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] ; })(),
      toggleFind: () => this.setState({ findFree: !s.findFree }),
      findPressed: String(s.findFree), findLabel: s.findFree ? 'Showing free days' : 'Find available slot',
      findBg: s.findFree ? '#15803D' : '#FFFFFF', findFg: s.findFree ? '#FFFFFF' : '#111111', findBorder: s.findFree ? '#15803D' : '#111111',
      slotCells: (() => {
        const out = []; const firstDow = (new Date(s.viewY, s.viewM, 1).getDay() + 6) % 7; const days = new Date(s.viewY, s.viewM + 1, 0).getDate();
        const total = Math.ceil((firstDow + days) / 7) * 7; const todayIso = '2026-12-17';
        for (let k = 0; k < total; k++) {
          const dnum = k - firstDow + 1; const valid = dnum >= 1 && dnum <= days;
          const iso = s.viewY + '-' + String(s.viewM + 1).padStart(2, '0') + '-' + String(Math.max(dnum, 1)).padStart(2, '0');
          const past = !valid || iso < todayIso;
          const bk = valid && onsite ? roomBook.filter((x) => x.room === s.room && x.date === iso).sort((p, q) => p.slot - q.slot) : [];
          const mineSel = valid && s.slot >= 0 && s.date === iso;
          const free = past ? 0 : 4 - bk.length - (mineSel ? 1 : 0);
          const chips = bk.map((x) => ({ text: this.SLOTS[x.slot][0] + ' ' + x.who.split(' \u00b7 ')[0], bg: x.mine ? '#E8EEF7' : '#FFF1E6', fg: '#111111', edge: x.mine ? '#1F4E8C' : '#D97706' }));
          if (mineSel) chips.push({ text: this.SLOTS[s.slot][0] + ' Your class', bg: '#111111', fg: '#FFFFFF', edge: '#111111' });
          const col = k % 7, row = Math.floor(k / 7);
          out.push({ label: valid ? String(dnum) : '', aria: valid ? iso + ', ' + free + ' free slots' : 'empty',
            color: !valid ? 'transparent' : past ? '#8A8A8A' : (iso === todayIso ? '#0A6CC2' : '#111111'), weight: iso === todayIso ? '700' : '500',
            bg: !valid ? '#FAFAFA' : past ? '#FAFAFA' : (s.findFree ? (free > 0 ? '#DCFCE7' : '#F4F4F5') : '#FFFFFF'),
            freeShow: s.findFree && valid && !past && free > 0 ? 'inline-block' : 'none', freeText: free + ' free',
            ring: mineSel ? '3px solid #111111' : '3px solid transparent', cursor: past ? 'default' : 'pointer', chips,
            open: () => { if (!past) this.setState({ dayView: iso, zoom: (col * 14.28 + 7) + '% ' + (row * 18 + 10) + '%' }); } });
        }
        return out;
      })(),
      monthHint: s.findFree ? 'Green days still have free slots \u2014 click one to see them.' : 'Each day has 4 slots. Click a day to zoom in and pick a free slot.',
      zoomOrigin: s.zoom,
      monthOp: s.dayView ? 0 : 1, monthScale: s.dayView ? 'scale(1.06)' : 'scale(1)', monthPointer: s.dayView ? 'none' : 'inherit', monthHidden: s.dayView ? 'true' : 'false',
      monthPos: s.dayView ? 'absolute' : 'relative', monthVis: s.dayView ? 'hidden' : 'inherit', monthVisDelay: s.dayView ? '420ms' : '0ms',
      dayOp: s.dayView ? 1 : 0, dayScale: s.dayView ? 'scale(1)' : 'scale(0.9)', dayPointer: s.dayView ? 'inherit' : 'none', dayHidden: s.dayView ? 'false' : 'true',
      dayPos: s.dayView ? 'relative' : 'absolute', dayVis: s.dayView ? 'inherit' : 'hidden', dayVisDelay: s.dayView ? '0ms' : '420ms',
      closeDay: () => this.setState({ dayView: '' }),
      dayTitle2: s.dayView ? fmtDay(s.dayView) + (onsite ? ' \u00b7 ' + roomName : ' \u00b7 Online') : '',
      daySlots: this.SLOTS.map((t, i) => {
        const b = s.dayView && onsite ? roomBook.find((x) => x.room === s.room && x.date === s.dayView && x.slot === i) : null;
        const sel = s.slot === i && s.date === s.dayView;
        if (b) return { time: t[0] + '\u2013' + t[1], status: (b.pending ? 'Waiting for approval \u00b7 ' : 'Booked \u00b7 ') + b.who, bg: '#F4F4F5', border: '#E5E5E5', fg: '#555555', ring: '3px solid transparent', btnShow: 'none', btnBg: '#111111', btnLabel: '', pick: () => {} };
        return { time: t[0] + '\u2013' + t[1], status: sel ? 'Your class' : 'Available', bg: sel ? '#FFFFFF' : '#F0FDF4', border: sel ? '#111111' : '#86EFAC', fg: sel ? '#111111' : '#14532D',
          ring: sel ? '3px solid #111111' : '3px solid transparent', btnShow: 'inline-flex', btnBg: sel ? '#111111' : '#15803D', btnLabel: sel ? 'Selected' : 'Select',
          pick: () => this.setState({ date: s.dayView, slot: i, start: t[0], end: t[1], dur: 120 }) };
      }),
      chosenLine: s.slot >= 0 ? 'Selected: ' + fmtDay(s.date) + ', ' + s.start + '\u2013' + s.end + (onsite ? ' in ' + roomName : ' (online)') : 'No slot selected yet \u2014 pick a day, then a free slot.',
      isOnsite: onsite, isOnline: s.mode === 1,
      rooms: this.rooms.map((r, k) => { const cnt = roomBook.filter((x) => x.room === k && x.date.slice(0, 7) === s.date.slice(0, 7)).length; const fits = n <= r.seats;
        return { name: r.name, seats: String(r.seats), monthCount: String(cnt), fit: fits ? 'Fits all ' + n + ' students' : 'Only ' + r.seats + ' seats for ' + n + ' students', fitColor: fits ? '#15803D' : '#B45309',
          pressed: String(s.room === k), ring: s.room === k ? '3px solid #111111' : '3px solid transparent', pick: () => this.setState({ room: k, slot: -1 }) }; }),
      minus15: () => this.setTime(this.startMin() - 15, s.dur),
      plus15: () => this.setTime(this.startMin() + 15, s.dur),
      minusStudents: () => this.setState({ students: Math.max(1, (parseInt(s.students, 10) || 0) - 1) }),
      plusStudents: () => this.setState({ students: Math.min(200, (parseInt(s.students, 10) || 0) + 1) }),
      onPriceKind: (e) => this.setState({ priceKind: e.target.value, rate: e.target.value === 'spot' ? '0.0160' : '0.0416' }),
      onRate: (e) => this.setState({ rate: e.target.value }),
      onWeeks: (e) => this.setState({ weeks: e.target.value }),
      machineHours: (Math.round(mh * 10) / 10) + ' h',
      perClass: usd(mh * rate),
      totalLabel: s.repeat ? 'Whole semester (' + weeks + ' weeks)' : 'This class',
      total: usd(mh * rate * weeks),
      costNote: !ready ? 'Pick a class session to see the cost.' : (s.mode === 0 ? 'On-site classes run on the lab room machines, so there is no AWS cost.' : cloud + ' students \u00d7 ' + (Math.round(hrs * 100) / 100) + ' h' + (s.prewarm ? ' (incl. 10 min prewarm)' : '') + ' \u00d7 $' + rate + ' per hour. Estimate only: compute in us-east-1, Linux, excluding storage and data transfer. Spot prices change and can be interrupted \u2014 check the AWS pricing page before you rely on it.'),
      confirm: () => this.confirm(),
      useAll: s.allStudents, editing: !s.allStudents, enrolled: String(enrolled),
      courseCodeShort: s.course >= 0 ? this.courses[s.course].code : 'this course',
      editStudents: () => this.setState({ allStudents: false, students: String(enrolled) }),
      useAllStudents: () => this.setState({ allStudents: true }),
      b0Op: s.bStep === 0 ? 1 : 0, b0Pos: s.bStep === 0 ? 'relative' : 'absolute', b0Pointer: s.bStep === 0 ? 'inherit' : 'none',
      b0Hidden: s.bStep === 0 ? 'false' : 'true', b0Vis: s.bStep === 0 ? 'inherit' : 'hidden', b0VisDelay: s.bStep === 0 ? '0ms' : '400ms',
      b0Delay: s.bStep === 0 ? '220ms' : '0ms', b0Shift: s.bStep === 0 ? 'translateX(0)' : (s.bStep > 0 ? 'translateX(-24px)' : 'translateX(24px)'),
      b1Op: s.bStep === 1 ? 1 : 0, b1Pos: s.bStep === 1 ? 'relative' : 'absolute', b1Pointer: s.bStep === 1 ? 'inherit' : 'none',
      b1Hidden: s.bStep === 1 ? 'false' : 'true', b1Vis: s.bStep === 1 ? 'inherit' : 'hidden', b1VisDelay: s.bStep === 1 ? '0ms' : '400ms',
      b1Delay: s.bStep === 1 ? '220ms' : '0ms', b1Shift: s.bStep === 1 ? 'translateX(0)' : (s.bStep > 1 ? 'translateX(-24px)' : 'translateX(24px)'),
      b2Op: s.bStep === 2 ? 1 : 0, b2Pos: s.bStep === 2 ? 'relative' : 'absolute', b2Pointer: s.bStep === 2 ? 'inherit' : 'none',
      b2Hidden: s.bStep === 2 ? 'false' : 'true', b2Vis: s.bStep === 2 ? 'inherit' : 'hidden', b2VisDelay: s.bStep === 2 ? '0ms' : '400ms',
      b2Delay: s.bStep === 2 ? '220ms' : '0ms', b2Shift: s.bStep === 2 ? 'translateX(0)' : (s.bStep > 2 ? 'translateX(-24px)' : 'translateX(24px)'),
      steps: [['Course & session'], ['Date & time'], ['AWS cost & send']].map(([l], k) => ({ n: String(k + 1), label: l, dot: k <= s.bStep ? '#000000' : '#C8C8C8', fg: k <= s.bStep ? '#111111' : '#737373', sep: k < 2 ? 'inline-block' : 'none' })),
      backLabel: s.bStep === 0 ? 'Cancel' : '\u2190 Back',
      backStep: () => { if (s.bStep === 0) { this.setState({ booking: false }); } else { this.setState({ bStep: s.bStep - 1 }); } this.top(); },
      fwdLabel: s.bStep < 2 ? 'Continue' : 'Send request',
      forward: () => { if ((s.bStep === 0 && !ready) || (s.bStep === 1 && s.slot < 0)) return; if (s.bStep < 2) { this.setState({ bStep: s.bStep + 1 }); this.top(); } else { this.confirm(); } },
      fwdDisabled: ((s.bStep === 0 && !ready) || (s.bStep === 1 && s.slot < 0)) ? 'true' : 'false',
      fwdDim: ((s.bStep === 0 && !ready) || (s.bStep === 1 && s.slot < 0)) ? 0.4 : 1,
      fwdCursor: ((s.bStep === 0 && !ready) || (s.bStep === 1 && s.slot < 0)) ? 'not-allowed' : 'pointer',
      confirmDisabled: ready ? 'false' : 'true', confirmDim: ready ? 1 : 0.4, confirmCursor: ready ? 'pointer' : 'not-allowed'
    };
  }

  render() {
    const v = this.renderVals();
    return (
      <>
      <div style={{ minHeight: "900px", display: "flex", flexDirection: "column", fontFamily: "'Noto Sans', system-ui, sans-serif", color: "#111", background: "#FFFFFF" }}>
        {v.showChrome ? (
          <>
            <header style={{ height: "56px", flex: "none", background: "#0B0B0B", borderBottom: "1px solid #2A2A2A", display: "flex", alignItems: "center", gap: "16px", padding: "0 20px" }}>
              <button type="button" aria-label="Open menu" style={{ width: "44px", height: "44px", flex: "none", border: "0", background: "transparent", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16"></path>
                  <path d="M4 12h16"></path>
                  <path d="M4 17h16"></path>
                </svg>
              </button>
              <div style={{ flex: "1", display: "flex", justifyContent: "center", minWidth: "0" }}>
                <label style={{ width: "100%", maxWidth: "368px", height: "32px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: "8px", padding: "0 8px 0 12px", background: "#1E1E1E", border: "1px solid #2E2E2E", borderRadius: "8px" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9A9A9A" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="7"></circle>
                    <path d="M20 20l-3.5-3.5"></path>
                  </svg>
                  <input type="search" placeholder="Search labs, courses..." aria-label="Search labs and courses" style={{ flex: "1", minWidth: "0", border: "0", outline: "none", background: "transparent", color: "#FFFFFF", font: "inherit", fontSize: "13px" }} />
                  <span style={{ flex: "none", fontSize: "11px", color: "#9A9A9A", border: "1px solid #444", borderRadius: "4px", padding: "1px 5px" }}>
                    ⌘K
                  </span>
                </label>
              </div>
              <button type="button" aria-label="Account" style={{ width: "36px", height: "36px", flex: "none", borderRadius: "50%", border: "1px solid #555", background: "transparent", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <circle cx="12" cy="9" r="3.5"></circle>
                  <path d="M5.5 19c1.2-3 3.7-4.5 6.5-4.5s5.3 1.5 6.5 4.5"></path>
                </svg>
              </button>
            </header>
          </>
        ) : null}
        <div style={{ flex: "1", display: "flex", flexWrap: "wrap" }}>
          {v.showChrome ? (
            <>
              <div style={{ flex: "1 1 220px", maxWidth: "100%", boxSizing: "border-box", background: "#FFFFFF", borderRight: "10px solid #DADADA" }}>
                <nav aria-label="Main" style={{ position: "sticky", top: "0", boxSizing: "border-box", padding: "28px 24px", display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span style={{ fontSize: "14px", fontWeight: "700", padding: "6px 0" }}>
                    Lab Service
                  </span>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Building Lab
                  </a>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Lab list
                  </a>
                  <a href="#scheduling" aria-current="page" style={{ fontSize: "14px", fontWeight: "500", color: "#0A6CC2", padding: "6px 0" }}>
                    Schedule Lab
                  </a>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Market place
                  </a>
                  <span style={{ fontSize: "14px", fontWeight: "700", padding: "6px 0", marginTop: "10px" }}>
                    Document Guide
                  </span>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Building Docs
                  </a>
                </nav>
              </div>
            </>
          ) : null}
          <main id="scheduling" style={{ flex: "999 1 560px", minWidth: "0", display: "flex", flexDirection: "column", overflowX: "clip" }}>
            <section style={{ position: "relative", padding: "36px 40px 56px", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", overflow: "clip" }}>
              <div aria-hidden={v.calHidden} style={{ gridArea: "1 / 1", position: `${v.calPos}`, inset: `${v.calInset}`, display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.calOp}`, transform: `${v.calShift}`, pointerEvents: `${v.calPointer}`, visibility: `${v.calVis}`, transition: `opacity 400ms ease ${v.calDelay}, transform 560ms cubic-bezier(0.65, 0, 0.35, 1) ${v.calDelay}, visibility 0s linear ${v.calVisDelay}` }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "16px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <h1 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      Scheduling
                    </h1>
                    <p style={{ margin: "0", fontSize: "17px" }}>
                      Book class time for lab service
                    </p>
                  </div>
                  <button type="button" onClick={v.openBooking} style={{ minHeight: "44px", padding: "0 22px", border: "0", borderRadius: "6px", background: "#000000", color: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "16px", fontWeight: "600", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                      <path d="M12 5v14"></path>
                      <path d="M5 12h14"></path>
                    </svg>
                    Book a lab session
                  </button>
                </div>
                {v.showToast ? (
                  <>
                    <div role="status" style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 16px", borderRadius: "6px", background: "#ECFDF3", border: "1px solid #86EFAC", color: "#14532D", fontSize: "15px" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#15803D" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12l5 5 9-10"></path>
                      </svg>
                      {v.toastText}
                    </div>
                  </>
                ) : null}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "8px" }}>
                  <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                    Your classes
                  </h2>
                  <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "13px", color: "#333" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "12px", height: "12px", borderRadius: "3px", background: "#1F4E8C" }}></span>
                      On-site
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "12px", height: "12px", borderRadius: "3px", background: "#6D28D9" }}></span>
                      Online
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "12px", height: "12px", boxSizing: "border-box", borderRadius: "3px", background: "#FFFBEB", border: "1px dashed #B45309" }}></span>
                      Waiting for approval
                    </span>
                    <span style={{ fontSize: "15px", fontWeight: "600", color: "#111", marginLeft: "8px" }}>
                      December 2026
                    </span>
                  </div>
                </div>
                <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", overflow: "hidden" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", background: "#000000", color: "#FFFFFF", fontSize: "13px", fontWeight: "600" }}>
                    <span style={{ padding: "10px 8px" }}>
                      Mon
                    </span>
                    <span style={{ padding: "10px 8px" }}>
                      Tue
                    </span>
                    <span style={{ padding: "10px 8px" }}>
                      Wed
                    </span>
                    <span style={{ padding: "10px 8px" }}>
                      Thu
                    </span>
                    <span style={{ padding: "10px 8px" }}>
                      Fri
                    </span>
                    <span style={{ padding: "10px 8px" }}>
                      Sat
                    </span>
                    <span style={{ padding: "10px 8px" }}>
                      Sun
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
                    {(v.cells || []).map((cell, i0) => (
                      <React.Fragment key={i0}>
                        <div style={{ minHeight: "96px", boxSizing: "border-box", padding: "6px", borderRight: "1px solid #EEEEEE", borderBottom: "1px solid #EEEEEE", background: `${cell.bg}`, display: "flex", flexDirection: "column", gap: "4px" }}>
                          <span style={{ fontSize: "12px", fontWeight: `${cell.weight}`, color: `${cell.color}` }}>
                            {cell.label}
                          </span>
                          {(cell.events || []).map((ev, i1) => (
                            <React.Fragment key={i1}>
                              <span title={ev.title} style={{ outline: ev.outline, outlineOffset: "-1px", display: "block", fontSize: "11px", lineHeight: "1.35", padding: "3px 6px", borderRadius: "3px", borderLeft: `3px solid ${ev.edge}`, background: `${ev.bg}`, color: "#111", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {ev.text}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>
              <div aria-hidden={v.bookHidden} style={{ gridArea: "1 / 1", position: `${v.bookPos}`, inset: `${v.bookInset}`, display: "flex", flexDirection: "column", gap: "28px", maxWidth: "880px", opacity: `${v.bookOp}`, transform: `${v.bookShift}`, pointerEvents: `${v.bookPointer}`, visibility: `${v.bookVis}`, transition: `opacity 400ms ease ${v.bookDelay}, transform 560ms cubic-bezier(0.65, 0, 0.35, 1) ${v.bookDelay}, visibility 0s linear ${v.bookVisDelay}` }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <button type="button" onClick={v.closeBooking} style={{ alignSelf: "flex-start", minHeight: "32px", padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", fontSize: "14px", color: "#555" }}>
                    ← Back to schedule
                  </button>
                  <h1 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                    Book a lab session
                  </h1>
                  <p style={{ margin: "0", fontSize: "17px" }}>
                    Choose the course, how the class meets, and when
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }} aria-label="Booking progress">
                  {(v.steps || []).map((st, i0) => (
                    <React.Fragment key={i0}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: "600", color: `${st.fg}` }}>
                        <span style={{ display: "inline-flex", width: "26px", height: "26px", borderRadius: "50%", alignItems: "center", justifyContent: "center", fontSize: "13px", background: `${st.dot}`, color: "#FFFFFF", transition: "background-color 250ms ease" }}>
                          {st.n}
                        </span>
                        {st.label}
                        <span style={{ display: `${st.sep}`, width: "40px", height: "2px", background: "#D4D4D4", marginLeft: "4px" }}></span>
                      </div>
                    </React.Fragment>
                  ))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", position: "relative", overflow: "clip" }}>
                  <div aria-hidden={v.b0Hidden} style={{ gridArea: "1 / 1", position: `${v.b0Pos}`, inset: "0 0 auto 0", display: "flex", flexDirection: "column", gap: "28px", opacity: `${v.b0Op}`, transform: `${v.b0Shift}`, pointerEvents: `${v.b0Pointer}`, visibility: `${v.b0Vis}`, transition: `opacity 380ms ease ${v.b0Delay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.b0Delay}, visibility 0s linear ${v.b0VisDelay}` }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      <h2 style={{ fontSize: "18px", fontWeight: "700", margin: "0", display: "flex", alignItems: "center", gap: "10px" }}>
                        Select your course
                      </h2>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "24px" }}>
                        <button type="button" onClick={v.pickCourse0} aria-pressed={v.course0Pressed} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", outline: `${v.course0Ring}`, outlineOffset: "-3px", boxShadow: "0 1px 2px rgba(0,0,0,0.08)", transition: "outline-color 150ms ease" }}>
                          <span style={{ display: "block", background: "#000000", color: "#FFFFFF", fontSize: "16px", fontWeight: "700", padding: "10px 12px" }}>
                            CS261
                          </span>
                          <img src="/images/course-software-engineering.jpg" alt="" style={{ display: "block", width: "100%", height: "120px", objectFit: "contain", background: "#252D3A" }} />
                          <span style={{ display: "block", padding: "8px 10px", fontSize: "13px", color: "#333", background: "#F4F4F5" }}>
                            Software Engineering
                          </span>
                        </button>
                        <button type="button" onClick={v.pickCourse1} aria-pressed={v.course1Pressed} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", outline: `${v.course1Ring}`, outlineOffset: "-3px", boxShadow: "0 1px 2px rgba(0,0,0,0.08)", transition: "outline-color 150ms ease" }}>
                          <span style={{ display: "block", background: "#000000", color: "#FFFFFF", fontSize: "16px", fontWeight: "700", padding: "10px 12px" }}>
                            CS251
                          </span>
                          <img src="/images/course-database.jpg" alt="" style={{ display: "block", width: "100%", height: "120px", objectFit: "contain", background: "#252D3A" }} />
                          <span style={{ display: "block", padding: "8px 10px", fontSize: "13px", color: "#333", background: "#F4F4F5" }}>
                            Database Systems
                          </span>
                        </button>
                        <button type="button" onClick={v.pickCourse2} aria-pressed={v.course2Pressed} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", outline: `${v.course2Ring}`, outlineOffset: "-3px", boxShadow: "0 1px 2px rgba(0,0,0,0.08)", transition: "outline-color 150ms ease" }}>
                          <span style={{ display: "block", background: "#000000", color: "#FFFFFF", fontSize: "16px", fontWeight: "700", padding: "10px 12px" }}>
                            CS223
                          </span>
                          <img src="/images/course-programming.jpg" alt="" style={{ display: "block", width: "100%", height: "120px", objectFit: "contain", background: "#252D3A" }} />
                          <span style={{ display: "block", padding: "8px 10px", fontSize: "13px", color: "#333", background: "#F4F4F5" }}>
                            Programming
                          </span>
                        </button>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      <h2 style={{ fontSize: "18px", fontWeight: "700", margin: "0", display: "flex", alignItems: "center", gap: "10px" }}>
                        Select the lab
                      </h2>
                      <label htmlFor="lab-select" style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                        Labs associated with {v.courseCode}
                      </label>
                      <select id="lab-select" onChange={v.onLab} value={v.labValue} style={{ height: "40px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#FFFFFF", color: "#111", maxWidth: "420px" }}>
                        {(v.labOptions || []).map((lo, i0) => (
                          <React.Fragment key={i0}>
                            <option value={lo.value}>
                              {lo.label}
                            </option>
                          </React.Fragment>
                        ))}
                      </select>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      <h2 style={{ fontSize: "18px", fontWeight: "700", margin: "0", display: "flex", alignItems: "center", gap: "10px" }}>
                        Class session
                      </h2>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "24px" }}>
                        <button type="button" onClick={v.pickMode0} aria-pressed={v.mode0Pressed} style={{ padding: "0", border: "1px solid #D4D4D4", background: "#FFFFFF", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", paddingBottom: "16px", borderRadius: "6px", overflow: "hidden", outline: `${v.mode0Ring}`, outlineOffset: "-3px", boxShadow: "0 1px 2px rgba(0,0,0,0.08)", transition: "outline-color 150ms ease" }}>
                          <img src="/images/session-onsite.jpg" alt="" style={{ display: "block", width: "200px", height: "200px", objectFit: "contain" }} />
                          <span style={{ fontSize: "18px", fontWeight: "700", color: "#111" }}>
                            On-site session
                          </span>
                          <span style={{ fontSize: "13px", color: "#555", padding: "0 16px" }}>
                            Everyone uses the lab room machines on campus
                          </span>
                        </button>
                        <button type="button" onClick={v.pickMode1} aria-pressed={v.mode1Pressed} style={{ padding: "0", border: "1px solid #D4D4D4", background: "#FFFFFF", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", paddingBottom: "16px", borderRadius: "6px", overflow: "hidden", outline: `${v.mode1Ring}`, outlineOffset: "-3px", boxShadow: "0 1px 2px rgba(0,0,0,0.08)", transition: "outline-color 150ms ease" }}>
                          <img src="/images/session-online.jpg" alt="" style={{ display: "block", width: "200px", height: "200px", objectFit: "contain" }} />
                          <span style={{ fontSize: "18px", fontWeight: "700", color: "#111" }}>
                            Online session
                          </span>
                          <span style={{ fontSize: "13px", color: "#555", padding: "0 16px" }}>
                            Every student joins from home; the lab runs in the cloud
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div aria-hidden={v.b1Hidden} style={{ gridArea: "1 / 1", position: `${v.b1Pos}`, inset: "0 0 auto 0", display: "flex", flexDirection: "column", gap: "28px", opacity: `${v.b1Op}`, transform: `${v.b1Shift}`, pointerEvents: `${v.b1Pointer}`, visibility: `${v.b1Vis}`, transition: `opacity 380ms ease ${v.b1Delay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.b1Delay}, visibility 0s linear ${v.b1VisDelay}` }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      <h2 style={{ fontSize: "18px", fontWeight: "700", margin: "0", display: "flex", alignItems: "center", gap: "10px" }}>
                        Date and time
                      </h2>
                      {v.isOnsite ? (
                        <>
                          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                            <span style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                              Lab room
                            </span>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "12px" }}>
                              {(v.rooms || []).map((rm, i0) => (
                                <React.Fragment key={i0}>
                                  <button type="button" onClick={rm.pick} aria-pressed={rm.pressed} style={{ padding: "12px 14px", border: "1px solid #D4D4D4", borderRadius: "6px", background: "#FFFFFF", cursor: "pointer", font: "inherit", textAlign: "left", display: "flex", flexDirection: "column", gap: "4px", outline: `${rm.ring}`, outlineOffset: "-3px" }}>
                                    <span style={{ fontSize: "16px", fontWeight: "700", color: "#111" }}>
                                      {rm.name}
                                    </span>
                                    <span style={{ fontSize: "13px", color: "#555" }}>
                                      {rm.seats} seats · {rm.monthCount} bookings this month
                                    </span>
                                    <span style={{ fontSize: "12px", fontWeight: "600", color: `${rm.fitColor}` }}>
                                      {rm.fit}
                                    </span>
                                  </button>
                                </React.Fragment>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : null}
                      {v.isOnline ? (
                        <>
                          <div style={{ padding: "12px 14px", borderRadius: "6px", background: "#F1EBFD", fontSize: "14px", color: "#3B1A7A" }}>
                            Online class — it runs in the cloud, so you don’t need a lab room and any free time works.
                          </div>
                        </>
                      ) : null}
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <button type="button" onClick={v.prevMonth} aria-label="Previous month" style={{ width: "36px", height: "36px", border: "1px solid #D4D4D4", borderRadius: "50%", background: "#FFFFFF", cursor: "pointer", fontSize: "16px" }}>
                            ‹
                          </button>
                          <span style={{ minWidth: "150px", textAlign: "center", fontSize: "17px", fontWeight: "700" }}>
                            {v.monthLabel}
                          </span>
                          <button type="button" onClick={v.nextMonth} aria-label="Next month" style={{ width: "36px", height: "36px", border: "1px solid #D4D4D4", borderRadius: "50%", background: "#FFFFFF", cursor: "pointer", fontSize: "16px" }}>
                            ›
                          </button>
                        </div>
                        <button type="button" onClick={v.toggleFind} aria-pressed={v.findPressed} style={{ minHeight: "40px", padding: "0 18px", borderRadius: "6px", border: `1px solid ${v.findBorder}`, background: `${v.findBg}`, color: `${v.findFg}`, cursor: "pointer", font: "inherit", fontSize: "15px", fontWeight: "600", display: "inline-flex", alignItems: "center", gap: "8px", transition: "background-color 200ms ease, color 200ms ease" }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                            <circle cx="11" cy="11" r="7"></circle>
                            <path d="M20 20l-3.5-3.5"></path>
                          </svg>
                          {v.findLabel}
                        </button>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", position: "relative", overflow: "clip" }}>
                        <div aria-hidden={v.monthHidden} style={{ gridArea: "1 / 1", position: `${v.monthPos}`, inset: "0 0 auto 0", opacity: `${v.monthOp}`, transform: `${v.monthScale}`, transformOrigin: `${v.zoomOrigin}`, pointerEvents: `${v.monthPointer}`, visibility: `${v.monthVis}`, transition: `opacity 320ms ease, transform 420ms cubic-bezier(0.65, 0, 0.35, 1), visibility 0s linear ${v.monthVisDelay}` }}>
                          <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", overflow: "hidden" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", background: "#000000", color: "#FFFFFF", fontSize: "13px", fontWeight: "600" }}>
                              <span style={{ padding: "9px 8px" }}>
                                Mon
                              </span>
                              <span style={{ padding: "9px 8px" }}>
                                Tue
                              </span>
                              <span style={{ padding: "9px 8px" }}>
                                Wed
                              </span>
                              <span style={{ padding: "9px 8px" }}>
                                Thu
                              </span>
                              <span style={{ padding: "9px 8px" }}>
                                Fri
                              </span>
                              <span style={{ padding: "9px 8px" }}>
                                Sat
                              </span>
                              <span style={{ padding: "9px 8px" }}>
                                Sun
                              </span>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
                              {(v.slotCells || []).map((sc, i0) => (
                                <React.Fragment key={i0}>
                                  <button type="button" onClick={sc.open} aria-label={sc.aria} style={{ minHeight: "104px", boxSizing: "border-box", padding: "6px", border: "0", borderRight: "1px solid #EEEEEE", borderBottom: "1px solid #EEEEEE", background: `${sc.bg}`, outline: `${sc.ring}`, outlineOffset: "-3px", cursor: `${sc.cursor}`, font: "inherit", textAlign: "left", display: "flex", flexDirection: "column", gap: "3px", transition: "background-color 250ms ease" }}>
                                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4px" }}>
                                      <span style={{ fontSize: "12px", fontWeight: `${sc.weight}`, color: `${sc.color}` }}>
                                        {sc.label}
                                      </span>
                                      <span style={{ display: `${sc.freeShow}`, fontSize: "10px", fontWeight: "700", color: "#FFFFFF", background: "#15803D", borderRadius: "8px", padding: "1px 6px" }}>
                                        {sc.freeText}
                                      </span>
                                    </span>
                                    {(sc.chips || []).map((ck, i1) => (
                                      <React.Fragment key={i1}>
                                        <span style={{ display: "block", fontSize: "10px", lineHeight: "1.35", padding: "2px 5px", borderRadius: "3px", background: `${ck.bg}`, color: `${ck.fg}`, borderLeft: `3px solid ${ck.edge}`, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                          {ck.text}
                                        </span>
                                      </React.Fragment>
                                    ))}
                                  </button>
                                </React.Fragment>
                              ))}
                            </div>
                          </div>
                          <span style={{ display: "block", marginTop: "8px", fontSize: "13px", color: "#555" }}>
                            {v.monthHint}
                          </span>
                        </div>
                        <div aria-hidden={v.dayHidden} style={{ gridArea: "1 / 1", position: `${v.dayPos}`, inset: "0 0 auto 0", display: "flex", flexDirection: "column", gap: "12px", opacity: `${v.dayOp}`, transform: `${v.dayScale}`, transformOrigin: `${v.zoomOrigin}`, pointerEvents: `${v.dayPointer}`, visibility: `${v.dayVis}`, transition: `opacity 320ms ease 120ms, transform 420ms cubic-bezier(0.65, 0, 0.35, 1), visibility 0s linear ${v.dayVisDelay}` }}>
                          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
                            <button type="button" onClick={v.closeDay} style={{ minHeight: "36px", padding: "0 14px", border: "1px solid #C8C8C8", borderRadius: "6px", background: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "14px", fontWeight: "600" }}>
                              ← Back to month
                            </button>
                            <span style={{ fontSize: "18px", fontWeight: "700" }}>
                              {v.dayTitle2}
                            </span>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                            {(v.daySlots || []).map((sl, i0) => (
                              <React.Fragment key={i0}>
                                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "14px", minHeight: "64px", boxSizing: "border-box", padding: "10px 16px", borderRadius: "6px", border: `1px solid ${sl.border}`, background: `${sl.bg}`, outline: `${sl.ring}`, outlineOffset: "-3px" }}>
                                  <span style={{ minWidth: "120px", fontSize: "17px", fontWeight: "700", fontVariantNumeric: "tabular-nums", color: "#111" }}>
                                    {sl.time}
                                  </span>
                                  <span style={{ flex: "1", minWidth: "0", fontSize: "14px", color: `${sl.fg}` }}>
                                    {sl.status}
                                  </span>
                                  <button type="button" onClick={sl.pick} style={{ display: `${sl.btnShow}`, alignItems: "center", minHeight: "38px", padding: "0 18px", border: "0", borderRadius: "6px", background: `${sl.btnBg}`, color: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "14px", fontWeight: "600" }}>
                                    {sl.btnLabel}
                                  </button>
                                </div>
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      </div>
                      <span style={{ fontSize: "15px", color: "#111" }}>
                        {v.chosenLine}
                      </span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                        Students
                      </span>
                      {v.useAll ? (
                        <>
                          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", padding: "12px 14px", border: "1px solid #DDDDDD", borderRadius: "6px", background: "#F4F4F5" }}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <circle cx="9" cy="8" r="3.2"></circle>
                              <path d="M3.5 19c.8-3 3-4.6 5.5-4.6s4.7 1.6 5.5 4.6"></path>
                              <circle cx="17" cy="9" r="2.5"></circle>
                              <path d="M16 14.6c2.1.1 3.7 1.5 4.4 4.4"></path>
                            </svg>
                            <span style={{ flex: "1", minWidth: "0", fontSize: "15px", color: "#111" }}>
                              Allocated to all students in{" "}
                              <strong>
                                {v.courseCodeShort}
                              </strong>
                              {" "}· {v.enrolled} students
                            </span>
                            <button type="button" onClick={v.editStudents} style={{ minHeight: "36px", padding: "0 16px", border: "1px solid #C8C8C8", borderRadius: "6px", background: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "14px", fontWeight: "600" }}>
                              Edit
                            </button>
                          </div>
                        </>
                      ) : null}
                      {v.editing ? (
                        <>
                          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                            <button type="button" onClick={v.minusStudents} aria-label="Fewer students" style={{ width: "40px", height: "40px", border: "1px solid #C8C8C8", borderRadius: "50%", background: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "18px", lineHeight: "1", color: "#111" }}>
                              −
                            </button>
                            <input type="number" min="1" max="200" value={v.students} onChange={v.onStudents} aria-label="Number of students" style={{ width: "80px", height: "40px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", textAlign: "center", font: "inherit", fontSize: "16px", fontWeight: "600" }} />
                            <button type="button" onClick={v.plusStudents} aria-label="More students" style={{ width: "40px", height: "40px", border: "1px solid #C8C8C8", borderRadius: "50%", background: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "18px", lineHeight: "1", color: "#111" }}>
                              +
                            </button>
                            <button type="button" onClick={v.useAllStudents} style={{ minHeight: "36px", padding: "0 12px", border: "0", background: "transparent", cursor: "pointer", font: "inherit", fontSize: "14px", color: "#0A6CC2", textDecoration: "underline" }}>
                              Allocate to all {v.enrolled} students
                            </button>
                          </div>
                        </>
                      ) : null}
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", cursor: "pointer", minHeight: "32px" }}>
                      <input type="checkbox" checked={v.prewarm} onChange={v.onPrewarm} style={{ width: "18px", height: "18px" }} />
                      Prepare lab machines 10 minutes before class starts
                    </label>
                  </div>
                  <div aria-hidden={v.b2Hidden} style={{ gridArea: "1 / 1", position: `${v.b2Pos}`, inset: "0 0 auto 0", display: "flex", flexDirection: "column", gap: "28px", opacity: `${v.b2Op}`, transform: `${v.b2Shift}`, pointerEvents: `${v.b2Pointer}`, visibility: `${v.b2Vis}`, transition: `opacity 380ms ease ${v.b2Delay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.b2Delay}, visibility 0s linear ${v.b2VisDelay}` }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      <h2 style={{ fontSize: "18px", fontWeight: "700", margin: "0", display: "flex", alignItems: "center", gap: "10px" }}>
                        Calculate AWS cost
                      </h2>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "stretch", border: "1px solid #DDDDDD", borderRadius: "6px", padding: "20px" }}>
                        <img src="/images/calculator.jpg" alt="" style={{ width: "130px", height: "144px", objectFit: "contain", flex: "none", alignSelf: "center" }} />
                        <div style={{ flex: "1 1 360px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px 20px", alignItems: "flex-end" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                              <label htmlFor="aws-type" style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                                Pricing
                              </label>
                              <select id="aws-type" value={v.priceKind} onChange={v.onPriceKind} style={{ height: "40px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#FFFFFF", color: "#111" }}>
                                <option value="ondemand">
                                  On-Demand · t3.medium
                                </option>
                                <option value="spot">
                                  Spot · t3.medium
                                </option>
                              </select>
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                              <label htmlFor="aws-rate" style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                                USD per machine-hour
                              </label>
                              <input id="aws-rate" type="number" step="0.0001" min="0" value={v.rate} onChange={v.onRate} style={{ height: "40px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#FFFFFF", color: "#111", width: "140px" }} />
                            </div>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
                            <div style={{ background: "#F4F4F5", borderRadius: "6px", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "4px" }}>
                              <span style={{ fontSize: "12px", color: "#555" }}>
                                Cloud machine-hours per class
                              </span>
                              <span style={{ fontSize: "20px", fontWeight: "700" }}>
                                {v.machineHours}
                              </span>
                            </div>
                            <div style={{ background: "#111111", color: "#FFFFFF", borderRadius: "6px", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "4px" }}>
                              <span style={{ fontSize: "12px", color: "#D4D4D4" }}>
                                Cost per class
                              </span>
                              <span style={{ fontSize: "20px", fontWeight: "700" }}>
                                {v.perClass}
                              </span>
                            </div>
                          </div>
                          <span style={{ fontSize: "13px", lineHeight: "1.5", color: "#555" }}>
                            {v.costNote}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", overflow: "hidden" }}>
                      <div style={{ background: "#000000", color: "#FFFFFF", padding: "12px 20px", fontSize: "16px", fontWeight: "600" }}>
                        Summary
                      </div>
                      <div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "14px" }}>
                        <span style={{ fontSize: "15px", color: "#111" }}>
                          {v.summaryLine}
                        </span>
                        <span style={{ fontSize: "14px", color: "#555" }}>
                          An admin reviews every request. You get an email when it is approved or rejected.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}>
                  <button type="button" onClick={v.backStep} style={{ minHeight: "44px", padding: "0 22px", border: "1px solid #C8C8C8", borderRadius: "6px", background: "#FFFFFF", color: "#111", cursor: "pointer", font: "inherit", fontSize: "16px", fontWeight: "600" }}>
                    {v.backLabel}
                  </button>
                  <button type="button" onClick={v.forward} aria-disabled={v.fwdDisabled} style={{ minHeight: "44px", padding: "0 26px", border: "0", borderRadius: "6px", background: "#000000", color: "#FFFFFF", cursor: `${v.fwdCursor}`, opacity: `${v.fwdDim}`, font: "inherit", fontSize: "16px", fontWeight: "600", transition: "opacity 200ms ease" }}>
                    {v.fwdLabel}
                  </button>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>
      </>
    );
  }
}

export default SchedulePage;
