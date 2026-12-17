// Generated from design-reference/BuildingLabPage.dc.html by dc2react.py — edit freely.
import React from 'react';
import AdvancedSettings, { LAB_DEFAULTS } from '../components/AdvancedSettings.jsx';
import LabSheetStep from '../components/LabSheetStep.jsx';
import '../styles/BuildingLabPage.css';

const PORT_NAMES = { 5050: 'pgAdmin', 5173: 'Client Server', 8080: 'VS Code Server', 8443: 'IDE Server Tools', 8888: 'JupyterLab' };

class BuildingLabPage extends React.Component {
  constructor(props) {
    super(props);
    this.state = { started: false, picked: -1, expanded: false, bigOn: false, bigIdx: 0, uploading: false, upState: 0, prog: 0, fileName: '', dragging: false, testing: false, portsOpen: true, settings: LAB_DEFAULTS[0], documenting: false, sheet: 'idle', sheetKey: 0, associating: false, course: -1, done: false };
    this.subjects = [
      { name: 'Software Engineer', detail: 'Web, backend and team projects', plan: 'Lab Plan: Software Engineering Fundamentals\n\n1. Base OS: Ubuntu 22.04 LTS\n2. Language & runtime: Node.js 20 LTS and Java 17 (OpenJDK)\n3. Required tools: git, Docker CLI, Maven, VS Code Server\n4. Resources per student: 2 vCPU, 4 GB RAM, 20 GB disk\n5. Access & network: VS Code Server on port 8080, outbound internet allowed for package registries only' },
      { name: 'Database', detail: 'SQL, schema design and queries', plan: 'Lab Plan: Database Systems\n\n1. Base OS: Ubuntu 22.04 LTS\n2. Database engines: PostgreSQL 16 and MySQL 8.0\n3. Required tools: psql, mysql client, pgAdmin 4\n4. Resources per student: 2 vCPU, 4 GB RAM, 20 GB disk\n5. Access & network: pgAdmin on port 5050, database ports reachable only from the student\u2019s own lab' },
      { name: 'Programming', detail: 'Python, data and scripting', plan: 'Lab Plan: Intro to Data Science with Python\n\n1. Base OS: Ubuntu 22.04 LTS\n2. Language & runtime: Python 3.11 with pip and venv\n3. Required packages: numpy, pandas, matplotlib, scikit-learn, jupyterlab\n4. Resources per student: 2 vCPU, 4 GB RAM, 20 GB disk\n5. Access & network: JupyterLab on port 8888, outbound internet allowed for pip only' }
    ];
  }
  componentWillUnmount() { clearTimeout(this.t); clearInterval(this.u); }
  next() {
    if (!this.state.uploading) { this.setState({ uploading: true, upState: 0, prog: 0 }); this.toTop(); return; }
    if (this.state.upState === 3 && !this.state.testing) { this.setState({ testing: true, portsOpen: true }); this.toTop(); return; }
    if (this.state.testing && !this.state.documenting) { this.setState({ documenting: true }); this.toTop(); return; }
    if (this.state.documenting && !this.state.associating) {
      if (this.state.sheet !== 'done') return;
      this.associate();
      return;
    }
    if (this.state.associating && this.state.course >= 0) { this.setState({ done: true }); this.toTop(); }
  }
  // ไปขั้นผูกวิชา — มาจาก Next หลังอัปโหลด PDF เสร็จ หรือกด Skip
  associate() { this.setState({ associating: true, course: -1 }); this.toTop(); }
  upload() {
    if (this.state.upState !== 0) return;
    this.setState({ upState: 1, prog: 0 });
    clearInterval(this.u);
    this.u = setInterval(() => {
      const n = this.state.prog + 1;
      if (n >= 16) {
        clearInterval(this.u);
        this.setState({ prog: 16, upState: 3 });
      } else {
        this.setState({ prog: n, upState: n >= 6 ? 2 : 1 });
      }
    }, 400);
  }
  closeDone() {
    clearTimeout(this.t);
    clearInterval(this.u);
    this.setState({ done: false, started: false });
    this.toTop();
    this.t = setTimeout(() => this.setState({ picked: -1, expanded: false, bigOn: false, uploading: false, upState: 0, prog: 0, fileName: '', testing: false, documenting: false, sheet: 'idle', sheetKey: this.state.sheetKey + 1, associating: false, course: -1 }), 700);
  }
  toTop() {
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {}
  }
  pick(i) {
    this.toTop();
    clearTimeout(this.t);
    this.setState({ picked: i, bigIdx: i, bigOn: true, expanded: false, settings: LAB_DEFAULTS[i] });
    this.t = setTimeout(() => this.setState({ expanded: true }), 40);
  }
  goBack() {
    clearTimeout(this.t);
    clearInterval(this.u);
    if (this.state.associating) {
      this.setState({ associating: false, course: -1 });
      return;
    }
    if (this.state.documenting) {
      this.setState({ documenting: false });
      return;
    }
    if (this.state.testing) {
      this.setState({ testing: false });
      return;
    }
    if (this.state.uploading) {
      this.setState({ uploading: false, upState: 0, prog: 0, fileName: '' });
      return;
    }
    if (this.state.picked >= 0) {
      this.setState({ picked: -1, expanded: false });
      this.t = setTimeout(() => this.setState({ bigOn: false }), 760);
    } else {
      this.setState({ started: false });
    }
  }
  navTo(k) {
    return (e) => { if (this.props.go) { if (e && e.preventDefault) e.preventDefault(); this.props.go(k); } };
  }
  renderVals() {
    const on = this.state.started;
    const dn = this.state.done;
    const p = this.state.picked;
    const ex = this.state.expanded;
    const has = p >= 0;
    const col = '(100cqw - 64px) / 3';
    const edge = (n) => n === 0 ? '0px' : 'calc(' + col + ' * ' + n + ' + 32px * ' + n + ')';
    const b = this.state.bigIdx;
    const up = this.state.uploading;
    const us = this.state.upState;
    const as = this.state.associating;
    const dc = this.state.documenting && !as;
    const te = this.state.testing && !this.state.documenting;
    const tested = this.state.testing; // ตั้งแต่ขั้นทดสอบเป็นต้นไป
    const sheetWait = dc && this.state.sheet !== 'done';
    const c = this.state.course;
    const ring = (k) => c === k ? '0 0 0 3px #FFFFFF, 0 0 0 6px #111111' : '0 1px 2px rgba(0,0,0,0.08)';
    const s = this.subjects[b];
    return {
      showChrome: !this.props.embedded,
      goBuild: this.navTo('build'), goSchedule: this.navTo('schedule'), goList: this.navTo('list'), goDocs: this.navTo('docs'),
      
      heroRows: on ? '0fr' : '1fr',
      heroOpacity: on ? 0 : 1,
      introOpacity: on ? 0 : 1,
      introShift: on ? 'translateY(-24px)' : 'translateY(0)',
      introPointer: on ? 'none' : 'inherit',
      introHidden: on ? 'true' : 'false',
      introDelay: on ? '0ms' : '260ms',
      subjectOpacity: on && !dn ? 1 : 0,
      subjectShift: on && !dn ? 'translateY(0)' : dn ? 'translateY(-24px)' : 'translateY(24px)',
      subjectPointer: on && !dn ? 'inherit' : 'none',
      subjectHidden: on && !dn ? 'false' : 'true',
      doneOp: dn ? 1 : 0,
      introVis: !on ? 'inherit' : 'hidden',
      introVisDelay: !on ? '0ms' : '400ms',
      subjectVis: on && !dn ? 'inherit' : 'hidden',
      subjectVisDelay: on && !dn ? '0ms' : '500ms',
      doneVis: dn ? 'inherit' : 'hidden',
      doneVisDelay: dn ? '0ms' : '500ms',
      nextVis: ex && !dn ? 'inherit' : 'hidden',
      nextVisDelay: ex && !dn ? '0ms' : '450ms',
      donePos: dn ? 'relative' : 'absolute',
      introPos: !on ? 'relative' : 'absolute',
      subjectPos: on && !dn ? 'relative' : 'absolute',
      doneInset: dn ? 'inherit' : '36px 40px auto 40px',
      introInset: !on ? 'inherit' : '36px 40px auto 40px',
      subjectInset: on && !dn ? 'inherit' : '36px 40px auto 40px',
      doneShift: dn ? 'translateY(0)' : 'translateY(24px)',
      donePointer: dn ? 'inherit' : 'none',
      doneHidden: dn ? 'false' : 'true',
      doneDelay: dn ? '300ms' : '0ms',
      close: () => this.closeDone(),
      subjectDelay: on ? '280ms' : '0ms',
      backLabel: as ? '\u2190 Back to lab sheet' : dc ? '\u2190 Back to testing' : te ? '\u2190 Back to upload' : up ? '\u2190 Back to lab plan' : has ? '\u2190 Back to subject types' : '\u2190 Back to Building Lab',
      pickHeadOpacity: has ? 0 : 1,
      pickHeadShift: has ? 'translateY(-16px)' : 'translateY(0)',
      pickHeadHidden: has ? 'true' : 'false',
      pickHeadDelay: has ? '0ms' : '250ms',
      planHeadOpacity: has && !up ? 1 : 0,
      planHeadShift: has && !up ? 'translateY(0)' : up ? 'translateY(-16px)' : 'translateY(16px)',
      planHeadHidden: has && !up ? 'false' : 'true',
      planHeadDelay: has && !up ? '250ms' : '0ms',
      upHeadOpacity: up && !tested ? 1 : 0,
      upHeadShift: up && !tested ? 'translateY(0)' : tested ? 'translateY(-16px)' : 'translateY(16px)',
      upHeadHidden: up && !tested ? 'false' : 'true',
      upHeadDelay: up && !tested ? '250ms' : '0ms',
      testHeadOpacity: te ? 1 : 0,
      testHeadShift: te ? 'translateY(0)' : dc || as ? 'translateY(-16px)' : 'translateY(16px)',
      testHeadHidden: te ? 'false' : 'true',
      testHeadDelay: te ? '250ms' : '0ms',
      bigOpacity: tested ? 0 : 1,
      bigPointer: tested ? 'none' : 'inherit',
      dcActive: dc,
      dcHeadOpacity: dc ? 1 : 0,
      dcHeadShift: dc ? 'translateY(0)' : as ? 'translateY(-16px)' : 'translateY(16px)',
      dcHeadHidden: dc ? 'false' : 'true',
      dcHeadDelay: dc ? '250ms' : '0ms',
      sheet: this.state.sheet,
      sheetKey: this.state.sheetKey,
      onSheet: (sheet) => this.setState({ sheet }),
      showSkip: dc && this.state.sheet === 'idle',
      skip: () => this.associate(),
      doneNote: this.state.sheet === 'done' ? '' : 'It has no lab sheet yet. You can add one later in Courses management.',
      asHeadOpacity: as ? 1 : 0,
      asHeadShift: as ? 'translateY(0)' : 'translateY(16px)',
      asHeadHidden: as ? 'false' : 'true',
      asHeadDelay: as ? '250ms' : '0ms',
      asOp: as ? 1 : 0,
      asShift: as ? 'translateY(0)' : 'translateY(16px)',
      asPointer: as ? 'inherit' : 'none',
      asDelay: as ? '300ms' : '0ms',
      course0: () => this.setState({ course: 0 }),
      course1: () => this.setState({ course: 1 }),
      course2: () => this.setState({ course: 2 }),
      course0Ring: ring(0), course1Ring: ring(1), course2Ring: ring(2),
      course0Pressed: c === 0 ? 'true' : 'false',
      course1Pressed: c === 1 ? 'true' : 'false',
      course2Pressed: c === 2 ? 'true' : 'false',
      testOp: te ? 1 : 0,
      testShift: te ? 'translateY(0)' : 'translateY(16px)',
      testPointer: te ? 'inherit' : 'none',
      testDelay: te ? '300ms' : '0ms',
      portsExpanded: this.state.portsOpen ? 'true' : 'false',
      portsRows: this.state.portsOpen ? '1fr' : '0fr',
      chevron: this.state.portsOpen ? 'rotate(0deg)' : 'rotate(-90deg)',
      togglePorts: () => this.setState({ portsOpen: !this.state.portsOpen }),
      ports: this.state.settings.ports.split(',').map((x) => x.trim()).filter(Boolean)
        .map((port) => ({ name: PORT_NAMES[port] || 'Port ' + port, addr: 'http://10.10.7.2:' + port })),
      showAdvanced: up && !tested,
      settings: this.state.settings,
      settingDefaults: LAB_DEFAULTS[b],
      settingsLocked: us !== 0,
      onSettings: (settings) => this.setState({ settings }),
      nextLabel: as ? 'Finish' : te ? 'Finish Testing' : 'Next Step',
      nextDisabled: (up && !tested && us !== 3) || sheetWait || (as && c < 0) ? 'true' : 'false',
      nextDim: (up && !tested && us !== 3) || sheetWait || (as && c < 0) ? 0.4 : 1,
      nextCursor: (up && !tested && us !== 3) || sheetWait || (as && c < 0) ? 'not-allowed' : 'pointer',
      leftBg: up ? '#D4D4D4' : '#252D3A',
      iconLayerOp: up ? 0 : 1,
      iconLayerDelay: up ? '0ms' : '250ms',
      formOp: up ? 1 : 0,
      formDelay: up ? '250ms' : '0ms',
      formPointer: up ? 'inherit' : 'none',
      dropOp: up && us === 0 ? 1 : 0,
      dropPointer: up && us === 0 ? 'inherit' : 'none',
      dropDelay: up && us === 0 ? '250ms' : '0ms',
      winOp: up && us > 0 ? 1 : 0,
      winDelay: us > 0 ? '300ms' : '0ms',
      dropBorder: this.state.dragging ? '#111111' : this.state.fileName ? '#15803D' : '#A3A3A3',
      dropBg: this.state.dragging ? '#F4F4F5' : '#FFFFFF',
      dropTitle: this.state.fileName ? this.state.fileName : 'Drag and drop your image here',
      dropHint: this.state.fileName ? 'Ready to upload \u2014 click to choose another file' : 'or click to browse your files',
      onFile: (e) => { const f = e.target.files && e.target.files[0]; if (f) this.setState({ fileName: f.name }); },
      onDragOver: (e) => { e.preventDefault(); if (!this.state.dragging) this.setState({ dragging: true }); },
      onDragLeave: () => this.setState({ dragging: false }),
      onDrop: (e) => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; this.setState({ dragging: false, fileName: f ? f.name : this.state.fileName }); },
      iconPointer: up ? 'none' : 'inherit',
      winTitle: ['READY', 'UPLOADING...', 'SCANNING...', 'SCAN FINISHED'][us],
      winText: ['WAITING FOR YOUR IMAGE...', 'UPLOADING IMAGE...', 'SCANNING WITH TRIVY...', 'SCAN FINISHED \u2014 VIEW THE REPORT'][us],
      walkClass: us === 1 || us === 2 ? 'walk' : '',
      detX: 'calc(12px + (100% - 356px) * ' + (this.state.prog / 16) + ')',
      segs: Array.from({ length: 16 }, (_, k) => k < this.state.prog
        ? (us === 3 ? { bg: '#22C55E', border: '#15803D' } : { bg: '#38BDF8', border: '#0369A1' })
        : { bg: 'transparent', border: '#C9C6C0' }),
      uploadLabel: ['Upload image', 'Uploading\u2026', 'Scanning\u2026', 'Uploaded'][us],
      upload: () => this.upload(),
      next: () => this.next(),
      cardsOpacity: has ? 0 : 1,
      cardsPointer: has ? 'none' : 'inherit',
      cardsTransition: has ? 'opacity 200ms ease 0ms' : 'opacity 320ms ease 380ms',
      areaHeight: as ? '270px' : dc ? '400px' : te ? Math.max(200, 104 + this.state.settings.ports.split(',').length * 84) + 'px' : ex ? '400px' : '268px',
      showBig: this.state.bigOn,
      bigLeft: ex ? '0px' : edge(b),
      bigRight: ex ? '0px' : edge(2 - b),
      bigHeight: ex ? '400px' : '268px',
      bigName: s.name,
      iconSe: b === 0 ? 'block' : 'none',
      iconDb: b === 1 ? 'block' : 'none',
      iconProg: b === 2 ? 'block' : 'none',
      bigDetail: s.detail,
      bigPlan: s.plan,
      copyLabel: this.state.copied ? 'Copied' : 'Copy',
      copyIcon: this.state.copied ? 'none' : 'block', copiedIcon: this.state.copied ? 'block' : 'none',
      copyPlan: () => {
        try { if (navigator.clipboard) navigator.clipboard.writeText(s.plan).catch(() => {}); } catch (e) {}
        this.setState({ copied: true });
        clearTimeout(this.copyTimer);
        this.copyTimer = setTimeout(() => this.setState({ copied: false }), 1600);
      },
      planOpacity: ex ? 1 : 0,
      planDelay: ex ? '450ms' : '0ms',
      nextPointer: ex ? 'inherit' : 'none',
      pick0: () => this.pick(0),
      pick1: () => this.pick(1),
      pick2: () => this.pick(2),
      start: () => { this.setState({ started: true }); this.toTop(); },
      back: () => this.goBack()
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
                  <a href="#building-lab" aria-current="page" style={{ fontSize: "14px", fontWeight: "500", color: "#0A6CC2", padding: "6px 0" }}>
                    Building Lab
                  </a>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Lab list
                  </a>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Courses management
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
          <main style={{ flex: "999 1 560px", minWidth: "0", display: "flex", flexDirection: "column", overflowX: "clip" }}>
            <div style={{ display: "grid", gridTemplateRows: `${v.heroRows}`, opacity: `${v.heroOpacity}`, transition: "grid-template-rows 750ms cubic-bezier(0.65, 0, 0.35, 1), opacity 450ms ease" }}>
              <section style={{ background: "#000000", minHeight: "0", overflow: "hidden" }}>
                <h1 style={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", margin: "0" }}>
                  Virtual Lab — Build, launch, and manage labs for every student.
                </h1>
                <img src="/images/banner-lecturer.jpg" alt="Virtual Lab, Laboratory. Build, launch, and manage labs for every student. Lecturers set up a lab once, and every student gets the same environment in seconds. It runs on campus machines and expands to the cloud when needed, so students can learn from the lab room or from home." style={{ display: "block", width: "100%", height: "auto", aspectRatio: "1960 / 690" }} />
              </section>
            </div>
            <section id="building-lab" style={{ position: "relative", padding: "36px 40px 24px", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", overflow: "clip" }}>
              <div role="status" aria-hidden={v.doneHidden} style={{ gridArea: "1 / 1", position: `${v.donePos}`, inset: `${v.doneInset}`, zIndex: "4", alignSelf: "start", boxSizing: "border-box", minHeight: "calc(100vh - 150px)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: "14px", padding: "40px 24px 24px", opacity: `${v.doneOp}`, transform: `${v.doneShift}`, pointerEvents: `${v.donePointer}`, visibility: `${v.doneVis}`, transition: `opacity 450ms ease ${v.doneDelay}, transform 600ms cubic-bezier(0.65, 0, 0.35, 1) ${v.doneDelay}, visibility 0s linear ${v.doneVisDelay}` }}>
                <button type="button" onClick={v.close} aria-label="Close and go back to Building Lab" style={{ position: "absolute", top: "0", right: "0", width: "44px", height: "44px", border: "1px solid #D4D4D4", borderRadius: "50%", background: "#FFFFFF", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12"></path>
                    <path d="M18 6L6 18"></path>
                  </svg>
                </button>
                <img src="/images/lab-created.jpg" alt="" style={{ width: "260px", height: "auto", aspectRatio: "640 / 567", display: "block" }} />
                <h2 style={{ margin: "0", fontSize: "28px", fontWeight: "700" }}>
                  Lab is created!
                </h2>
                <p style={{ margin: "0", maxWidth: "460px", fontSize: "17px", lineHeight: "1.55", color: "#333" }}>
                  Your lab is now in our system. It will take a moment to come online. {v.doneNote}
                </p>
                <button type="button" onClick={v.close} style={{ marginTop: "10px", minHeight: "44px", padding: "0 28px", border: "0", borderRadius: "6px", background: "#000000", color: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "17px", fontWeight: "600" }}>
                  Back to Building Lab
                </button>
              </div>
              <div aria-hidden={v.introHidden} style={{ gridArea: "1 / 1", position: `${v.introPos}`, inset: `${v.introInset}`, display: "flex", flexDirection: "column", gap: "12px", opacity: `${v.introOpacity}`, transform: `${v.introShift}`, pointerEvents: `${v.introPointer}`, visibility: `${v.introVis}`, transition: `opacity 380ms ease ${v.introDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.introDelay}, visibility 0s linear ${v.introVisDelay}` }}>
                <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                  Building Lab
                </h2>
                <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                  Follow these steps before creating a lab environment
                  <br />
                  <span style={{ color: "#555" }}>
                    (Estimated time: 10–15 minutes)
                  </span>
                </p>
                <button type="button" onClick={v.start} style={{ alignSelf: "flex-start", minHeight: "44px", boxSizing: "border-box", display: "inline-flex", alignItems: "center", padding: "0 28px", border: "0", cursor: "pointer", background: "#000000", color: "#FFFFFF", borderRadius: "6px", font: "inherit", fontSize: "17px", fontWeight: "600" }}>
                  Let’s start!
                </button>
                <div style={{ marginTop: "4px", width: "100%", maxWidth: "880px", alignSelf: "center", boxSizing: "border-box", display: "flex", alignItems: "flex-start", flexWrap: "wrap", rowGap: "24px" }}>
                  <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", textAlign: "center" }}>
                    <img src="/images/step1-lab-plan.png" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                    <span style={{ fontSize: "15px", fontWeight: "700", color: "#000000" }}>
                      Select Lab Plan
                    </span>
                  </div>
                  <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 1 48px", marginTop: "54px" }}>
                    <path d="M3 10h40"></path>
                    <path d="M35 3l8 7-8 7"></path>
                  </svg>
                  <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", textAlign: "center" }}>
                    <img src="/images/step2-modified-image.png" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                    <span style={{ fontSize: "15px", fontWeight: "700", color: "#000000" }}>
                      Modified Image
                    </span>
                  </div>
                  <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 1 48px", marginTop: "54px" }}>
                    <path d="M3 10h40"></path>
                    <path d="M35 3l8 7-8 7"></path>
                  </svg>
                  <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", textAlign: "center" }}>
                    <img src="/images/step3-validate-scan.png" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                    <span style={{ fontSize: "15px", fontWeight: "700", color: "#000000" }}>
                      Validate & Scan
                    </span>
                  </div>
                  <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 1 48px", marginTop: "54px" }}>
                    <path d="M3 10h40"></path>
                    <path d="M35 3l8 7-8 7"></path>
                  </svg>
                  <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", textAlign: "center" }}>
                    <img src="/images/step4-test-env.png" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                    <span style={{ fontSize: "15px", fontWeight: "700", color: "#000000" }}>
                      Test your environment
                    </span>
                  </div>
                  <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 1 48px", marginTop: "54px" }}>
                    <path d="M3 10h40"></path>
                    <path d="M35 3l8 7-8 7"></path>
                  </svg>
                  <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", textAlign: "center" }}>
                    <img src="/images/icon-scroll.jpg" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", padding: "14px", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                    <span style={{ fontSize: "15px", fontWeight: "700", color: "#000000" }}>
                      Add a lab sheet
                    </span>
                  </div>
                </div>
              </div>
              <div aria-hidden={v.subjectHidden} style={{ gridArea: "1 / 1", position: `${v.subjectPos}`, inset: `${v.subjectInset}`, display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.subjectOpacity}`, transform: `${v.subjectShift}`, pointerEvents: `${v.subjectPointer}`, visibility: `${v.subjectVis}`, transition: `opacity 450ms ease ${v.subjectDelay}, transform 600ms cubic-bezier(0.65, 0, 0.35, 1) ${v.subjectDelay}, visibility 0s linear ${v.subjectVisDelay}` }}>
                <button type="button" onClick={v.back} style={{ alignSelf: "flex-start", minHeight: "32px", padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", fontSize: "14px", color: "#555" }}>
                  {v.backLabel}
                </button>
                <div style={{ display: "grid" }}>
                  <div aria-hidden={v.pickHeadHidden} style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.pickHeadOpacity}`, transform: `${v.pickHeadShift}`, transition: `opacity 380ms ease ${v.pickHeadDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.pickHeadDelay}` }}>
                    <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      What type is your subject?
                    </h2>
                    <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                      Select type of subject to see image compatibility requirements
                    </p>
                  </div>
                  <div aria-hidden={v.planHeadHidden} style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.planHeadOpacity}`, transform: `${v.planHeadShift}`, transition: `opacity 380ms ease ${v.planHeadDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.planHeadDelay}` }}>
                    <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      Lab Plan Modification
                    </h2>
                    <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                      Use this lab plan to modify your image so it meets our requirements
                    </p>
                  </div>
                  <div aria-hidden={v.upHeadHidden} style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.upHeadOpacity}`, transform: `${v.upHeadShift}`, transition: `opacity 380ms ease ${v.upHeadDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.upHeadDelay}` }}>
                    <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      Upload, then scan and validate
                    </h2>
                    <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                      Upload your image to our system, then we will validate and scan it
                    </p>
                  </div>
                  <div aria-hidden={v.testHeadHidden} style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.testHeadOpacity}`, transform: `${v.testHeadShift}`, transition: `opacity 380ms ease ${v.testHeadDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.testHeadDelay}` }}>
                    <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      Test your lab
                    </h2>
                    <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                      We allocate your lab on our test environment for system verification
                    </p>
                  </div>
                  <div aria-hidden={v.dcHeadHidden} style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.dcHeadOpacity}`, transform: `${v.dcHeadShift}`, transition: `opacity 380ms ease ${v.dcHeadDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.dcHeadDelay}` }}>
                    <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      Add a lab sheet (optional)
                    </h2>
                    <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                      Upload the PDF your students follow during the lab, or skip and add it later
                    </p>
                  </div>
                  <div aria-hidden={v.asHeadHidden} style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", gap: "20px", opacity: `${v.asHeadOpacity}`, transform: `${v.asHeadShift}`, transition: `opacity 380ms ease ${v.asHeadDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.asHeadDelay}` }}>
                    <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      Associate with your course
                    </h2>
                    <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                      Which course owns this lab? Select one to associate it
                    </p>
                  </div>
                </div>
                <div style={{ marginTop: "28px", width: "100%", maxWidth: "880px", containerType: "inline-size", position: "relative", minHeight: `${v.areaHeight}`, transition: "min-height 700ms cubic-bezier(0.65, 0, 0.35, 1)" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "32px", opacity: `${v.cardsOpacity}`, pointerEvents: `${v.cardsPointer}`, transition: `${v.cardsTransition}` }}>
                    <button type="button" onClick={v.pick0} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", boxShadow: "0 1px 2px rgba(0,0,0,0.08)" }}>
                      <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px" }}>
                        Software Engineer
                      </span>
                      <img src="/images/course-software-engineering.jpg" alt="" style={{ display: "block", width: "100%", height: "220px", objectFit: "contain", background: "#252D3A" }} />
                    </button>
                    <button type="button" onClick={v.pick1} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", boxShadow: "0 1px 2px rgba(0,0,0,0.08)" }}>
                      <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px" }}>
                        Database
                      </span>
                      <img src="/images/course-database.jpg" alt="" style={{ display: "block", width: "100%", height: "220px", objectFit: "contain", background: "#252D3A" }} />
                    </button>
                    <button type="button" onClick={v.pick2} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", boxShadow: "0 1px 2px rgba(0,0,0,0.08)" }}>
                      <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px" }}>
                        Programming
                      </span>
                      <img src="/images/course-programming.jpg" alt="" style={{ display: "block", width: "100%", height: "220px", objectFit: "contain", background: "#252D3A" }} />
                    </button>
                  </div>
                  <div style={{ position: "absolute", top: "0", left: "0", right: "0", zIndex: "2", display: "flex", justifyContent: "center", opacity: `${v.testOp}`, transform: `${v.testShift}`, pointerEvents: `${v.testPointer}`, transition: `opacity 400ms ease ${v.testDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.testDelay}` }}>
                    <div style={{ width: "100%", border: "1px solid #DDDDDD", borderRadius: "6px", overflow: "hidden", background: "#FFFFFF", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" }}>
                      <button type="button" onClick={v.togglePorts} aria-expanded={v.portsExpanded} style={{ width: "100%", height: "52px", border: "0", padding: "0 20px 0 24px", background: "#000000", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer", font: "inherit", fontSize: "17px", fontWeight: "600" }}>
                        <span>
                          Container ports
                        </span>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: `${v.chevron}`, transition: "transform 250ms ease" }}>
                          <path d="M6 9l6 6 6-6"></path>
                        </svg>
                      </button>
                      <div style={{ display: "grid", gridTemplateRows: `${v.portsRows}`, transition: "grid-template-rows 350ms cubic-bezier(0.65, 0, 0.35, 1)" }}>
                        <div style={{ minHeight: "0", overflow: "hidden" }}>
                          <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
                            {(v.ports || []).map((pt, i0) => (
                              <React.Fragment key={i0}>
                                <div style={{ display: "flex", alignItems: "center", gap: "20px", minHeight: "68px", boxSizing: "border-box", padding: "12px 24px", border: "1px solid #D4D4D4", borderRadius: "6px", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" }}>
                                  <svg width="40" height="40" viewBox="0 0 30 30" aria-hidden="true" style={{ flex: "none" }}>
                                    <rect x="1" y="1" width="28" height="28" rx="2" fill="none" stroke="#1F4E8C" strokeWidth="2"></rect>
                                    <rect x="5" y="5" width="9" height="9" fill="#1F4E8C"></rect>
                                    <rect x="16" y="5" width="9" height="9" fill="#4A7DBE"></rect>
                                    <rect x="5" y="16" width="9" height="9" fill="#4A7DBE"></rect>
                                    <rect x="16" y="16" width="9" height="9" fill="#A9C1E3"></rect>
                                  </svg>
                                  <span style={{ flex: "1", minWidth: "0", fontSize: "18px", fontWeight: "500", color: "#111" }}>
                                    {pt.name}
                                  </span>
                                  <a href="#" style={{ flex: "none", fontSize: "15px", fontFamily: "ui-monospace, Menlo, monospace", color: "#1F4E8C", textDecoration: "underline" }}>
                                    {pt.addr}
                                  </a>
                                </div>
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div style={{ position: "absolute", top: "0", left: "0", right: "0", zIndex: "3", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "32px", opacity: `${v.asOp}`, transform: `${v.asShift}`, pointerEvents: `${v.asPointer}`, transition: `opacity 400ms ease ${v.asDelay}, transform 520ms cubic-bezier(0.65, 0, 0.35, 1) ${v.asDelay}` }}>
                    <button type="button" onClick={v.course0} aria-pressed={v.course0Pressed} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", boxShadow: `${v.course0Ring}`, transition: "box-shadow 200ms ease" }}>
                      <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px" }}>
                        CS261
                      </span>
                      <img src="/images/course-software-engineering.jpg" alt="" style={{ display: "block", width: "100%", height: "200px", objectFit: "contain", background: "#252D3A" }} />
                    </button>
                    <button type="button" onClick={v.course1} aria-pressed={v.course1Pressed} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", boxShadow: `${v.course1Ring}`, transition: "box-shadow 200ms ease" }}>
                      <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px" }}>
                        CS251
                      </span>
                      <img src="/images/course-database.jpg" alt="" style={{ display: "block", width: "100%", height: "200px", objectFit: "contain", background: "#252D3A" }} />
                    </button>
                    <button type="button" onClick={v.course2} aria-pressed={v.course2Pressed} style={{ padding: "0", border: "0", background: "transparent", cursor: "pointer", font: "inherit", textAlign: "center", display: "flex", flexDirection: "column", borderRadius: "6px", overflow: "hidden", boxShadow: `${v.course2Ring}`, transition: "box-shadow 200ms ease" }}>
                      <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px" }}>
                        CS223
                      </span>
                      <img src="/images/course-programming.jpg" alt="" style={{ display: "block", width: "100%", height: "200px", objectFit: "contain", background: "#252D3A" }} />
                    </button>
                  </div>
                  <LabSheetStep key={v.sheetKey} subject={v.bigName} active={v.dcActive} status={v.sheet} onStatus={v.onSheet} />
                  {v.showBig ? (
                    <>
                      <div style={{ position: "absolute", top: "0", left: `${v.bigLeft}`, right: `${v.bigRight}`, height: `${v.bigHeight}`, display: "flex", borderRadius: "6px", overflow: "hidden", boxShadow: "0 1px 2px rgba(0,0,0,0.08)", background: "#D4D4D4", opacity: `${v.bigOpacity}`, pointerEvents: `${v.bigPointer}`, transition: "opacity 350ms ease, left 700ms cubic-bezier(0.65, 0, 0.35, 1), right 700ms cubic-bezier(0.65, 0, 0.35, 1), height 700ms cubic-bezier(0.65, 0, 0.35, 1)" }}>
                        <div style={{ flex: "none", width: "calc((100cqw - 64px) / 3)", display: "flex", flexDirection: "column", background: "#252D3A" }}>
                          <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px", textAlign: "center" }}>
                            {v.bigName}
                          </span>
                          <div style={{ flex: "1", minHeight: "0", display: "grid", background: `${v.leftBg}`, transition: "background-color 500ms ease" }}>
                            <div style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "16px", padding: "16px", textAlign: "center", opacity: `${v.iconLayerOp}`, pointerEvents: `${v.iconPointer}`, transition: `opacity 350ms ease ${v.iconLayerDelay}` }}>
                              <img src="/images/course-software-engineering.jpg" alt="" style={{ display: `${v.iconSe}`, width: "200px", height: "200px", objectFit: "contain" }} />
                              <img src="/images/course-database.jpg" alt="" style={{ display: `${v.iconDb}`, width: "200px", height: "200px", objectFit: "contain" }} />
                              <img src="/images/course-programming.jpg" alt="" style={{ display: `${v.iconProg}`, width: "200px", height: "200px", objectFit: "contain" }} />
                              <span style={{ fontSize: "14px", lineHeight: "1.5", color: "#E5E7EB", opacity: `${v.planOpacity}`, transition: `opacity 400ms ease ${v.planDelay}` }}>
                                {v.bigDetail}
                              </span>
                            </div>
                            <div style={{ gridArea: "1 / 1", position: "relative", zIndex: "1", padding: "14px", opacity: `${v.formOp}`, pointerEvents: `${v.formPointer}`, transition: `opacity 400ms ease ${v.formDelay}` }}>
                              <div style={{ height: "100%", boxSizing: "border-box", background: "#FFFFFF", borderRadius: "4px", padding: "16px", display: "flex", flexDirection: "column", gap: "12px", overflow: "auto" }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                  <label htmlFor="up-1" style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                                    Image name
                                  </label>
                                  <input id="up-1" type="text" placeholder="cs-lab-python" style={{ height: "36px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#F4F4F5", color: "#111" }} />
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                  <label htmlFor="up-2" style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                                    Tag
                                  </label>
                                  <input id="up-2" type="text" placeholder="v1.0" style={{ height: "36px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#F4F4F5", color: "#111" }} />
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                  <label htmlFor="up-3" style={{ fontSize: "13px", fontWeight: "600", color: "#111" }}>
                                    Registry or image path
                                  </label>
                                  <input id="up-3" type="text" placeholder="registry.example.edu/cs-lab" style={{ height: "36px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#F4F4F5", color: "#111" }} />
                                </div>
                                <button type="button" onClick={v.upload} style={{ marginTop: "6px", minHeight: "40px", border: "0", borderRadius: "4px", cursor: "pointer", background: "#111111", color: "#FFFFFF", font: "inherit", fontSize: "15px", fontWeight: "600" }}>
                                  {v.uploadLabel}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div style={{ flex: "none", width: "calc(100cqw - (100cqw - 64px) / 3)", boxSizing: "border-box", padding: "14px", opacity: `${v.planOpacity}`, transition: `opacity 400ms ease ${v.planDelay}` }}>
                          <div style={{ height: "100%", boxSizing: "border-box", background: "#FFFFFF", borderRadius: "4px", display: "grid" }}>
                            <div style={{ gridArea: "1 / 1", position: "relative", minHeight: "0", display: "flex", opacity: `${v.iconLayerOp}`, transition: `opacity 350ms ease ${v.iconLayerDelay}` }}>
                              <div style={{ flex: "1", minWidth: "0", padding: "18px 96px 18px 20px", fontSize: "15px", lineHeight: "1.6", whiteSpace: "pre-line", overflow: "auto" }}>
                                {v.bigPlan}
                              </div>
                              <button type="button" className="vl-copy" onClick={v.copyPlan} aria-label="Copy lab plan" style={{ position: "absolute", top: "10px", right: "10px", height: "32px", padding: "0 10px", border: "1px solid #D4D4D4", borderRadius: "6px", background: "#FFFFFF", color: "#111", font: "inherit", fontSize: "13px", fontWeight: "600", display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: `${v.copyIcon}` }}>
                                  <rect x="9" y="9" width="11" height="11" rx="2"></rect>
                                  <path d="M5 15V5a2 2 0 0 1 2-2h10"></path>
                                </svg>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1E8E3E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: `${v.copiedIcon}` }}>
                                  <path d="M5 12l5 5 9-10"></path>
                                </svg>
                                {v.copyLabel}
                              </button>
                            </div>
                            <label onDragOver={v.onDragOver} onDragLeave={v.onDragLeave} onDrop={v.onDrop} style={{ gridArea: "1 / 1", position: "relative", zIndex: "1", margin: "16px", border: `2px dashed ${v.dropBorder}`, borderRadius: "8px", background: `${v.dropBg}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "10px", padding: "24px", textAlign: "center", cursor: "pointer", opacity: `${v.dropOp}`, pointerEvents: `${v.dropPointer}`, transition: `opacity 350ms ease ${v.dropDelay}, background-color 150ms ease, border-color 150ms ease` }}>
                              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M12 15V4"></path>
                                <path d="M7.5 8.5L12 4l4.5 4.5"></path>
                                <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"></path>
                              </svg>
                              <span style={{ fontSize: "16px", fontWeight: "600", color: "#111" }}>
                                {v.dropTitle}
                              </span>
                              <span style={{ fontSize: "14px", color: "#555" }}>
                                {v.dropHint}
                              </span>
                              <span style={{ fontSize: "13px", color: "#555" }}>
                                Docker image archive (.tar) or Dockerfile
                              </span>
                              <input type="file" onChange={v.onFile} aria-label="Choose an image file" style={{ position: "absolute", width: "1px", height: "1px", opacity: "0", overflow: "hidden" }} />
                            </label>
                            <div style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", border: "3px solid #1E3A8A", borderRadius: "4px", overflow: "hidden", background: "#ECEAE6", fontFamily: "'VT323', ui-monospace, monospace", opacity: `${v.winOp}`, transition: `opacity 400ms ease ${v.winDelay}` }}>
                              <div style={{ height: "40px", flex: "none", background: "#1D4ED8", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 6px 0 12px" }}>
                                <span style={{ color: "#FFFFFF", fontSize: "30px", letterSpacing: "0.04em" }}>
                                  {v.winTitle}
                                </span>
                                <span aria-hidden="true" style={{ display: "flex", gap: "4px" }}>
                                  <span style={{ width: "24px", height: "22px", boxSizing: "border-box", border: "2px solid #111", background: "#E5E7EB", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", lineHeight: "1", color: "#111" }}>
                                    _
                                  </span>
                                  <span style={{ width: "24px", height: "22px", boxSizing: "border-box", border: "2px solid #111", background: "#E5E7EB", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", lineHeight: "1", color: "#111" }}>
                                    □
                                  </span>
                                  <span style={{ width: "24px", height: "22px", boxSizing: "border-box", border: "2px solid #111", background: "#E5E7EB", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", lineHeight: "1", color: "#111" }}>
                                    ×
                                  </span>
                                </span>
                              </div>
                              <div style={{ flex: "1", minHeight: "0", position: "relative", overflow: "hidden" }}>
                                <div className="vl-srv" aria-hidden="true" style={{ position: "absolute", right: "24px", bottom: "16px" }}></div>
                                <div className={`vl-det ${v.walkClass}`} role="img" aria-label="Detective scanning the image" style={{ position: "absolute", bottom: "12px", left: `${v.detX}`, transition: "left 400ms linear" }}></div>
                              </div>
                              <div style={{ flex: "none", padding: "8px 14px 12px", display: "flex", flexDirection: "column", gap: "8px", alignItems: "center" }}>
                                <div style={{ display: "flex", gap: "4px", width: "100%" }}>
                                  {(v.segs || []).map((sg, i0) => (
                                    <React.Fragment key={i0}>
                                      <span style={{ flex: "1", height: "18px", boxSizing: "border-box", border: `2px solid ${sg.border}`, background: `${sg.bg}`, borderRadius: "2px", transition: "background-color 200ms ease" }}></span>
                                    </React.Fragment>
                                  ))}
                                </div>
                                <span style={{ fontSize: "26px", color: "#111", letterSpacing: "0.06em" }}>
                                  {v.winText}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
                {v.showAdvanced ? (
                  <AdvancedSettings subject={v.bigName} values={v.settings} defaults={v.settingDefaults} locked={v.settingsLocked} onChange={v.onSettings} />
                ) : null}
                <div style={{ width: "100%", maxWidth: "880px", display: "flex", justifyContent: "flex-end", gap: "12px", opacity: `${v.planOpacity}`, pointerEvents: `${v.nextPointer}`, visibility: `${v.nextVis}`, transition: `opacity 400ms ease ${v.planDelay}, visibility 0s linear ${v.nextVisDelay}` }}>
                  {v.showSkip ? (
                    <button type="button" className="vl-copy" onClick={v.skip} style={{ minHeight: "44px", padding: "0 24px", border: "1px solid #C8C8C8", borderRadius: "6px", background: "#FFFFFF", color: "#111", cursor: "pointer", font: "inherit", fontSize: "17px", fontWeight: "600" }}>
                      Skip for now
                    </button>
                  ) : null}
                  <button type="button" onClick={v.next} aria-disabled={v.nextDisabled} style={{ minHeight: "44px", padding: "0 28px", border: "0", cursor: `${v.nextCursor}`, background: "#000000", color: "#FFFFFF", opacity: `${v.nextDim}`, borderRadius: "6px", font: "inherit", fontSize: "17px", fontWeight: "600", transition: "opacity 250ms ease" }}>
                    {v.nextLabel}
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

export default BuildingLabPage;
