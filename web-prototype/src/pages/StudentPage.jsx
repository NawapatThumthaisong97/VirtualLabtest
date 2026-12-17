// Generated from design-reference/StudentPage.dc.html by dc2react.py — edit freely.
import React from 'react';
import '../styles/StudentPage.css';

class StudentPage extends React.Component {
  constructor(props) {
    super(props);
    this.state = { screen: 'intro', course: 'CS251', lab: 0, run: 0 };
    this.timer = null;
    const SE = '/images/course-software-engineering.jpg', DB = '/images/course-database.jpg', PG = '/images/course-programming.jpg';
    this.courses = {
      CS251: { code: 'CS251', title: 'Database Systems', icon: DB },
      CS261: { code: 'CS261', title: 'Software Engineering', icon: SE },
      CS223: { code: 'CS223', title: 'Programming', icon: PG }
    };
    this.order = ['CS251', 'CS261', 'CS223'];
    // today is Thu 17 Dec 2026, 13:05
    const L = (course, name, online, day, dow, sh, room, plan, tools) => ({ course, name, online, day, dow, sh, room, plan, tools });
    this.labs = [
      L('CS251', 'Database SQL \u2013 1', true, 17, 'Thu', 13, null, ['MySQL 8 with the sample "university" database', 'Adminer, a web tool to browse tables and run SQL', 'Your own schema, reset after class'], ['Open Adminer', 'Open terminal']),
      L('CS251', 'Database SQL \u2013 2', true, 24, 'Thu', 13, null, ['MySQL 8 with the sample "university" database', 'Adminer, a web tool to browse tables and run SQL', 'Joins and subqueries exercises'], ['Open Adminer', 'Open terminal']),
      L('CS251', 'PostgreSQL Indexing', false, 21, 'Mon', 8, 'Lab Room 1', ['PostgreSQL 16 with a 1M-row orders table', 'pgAdmin in the browser', 'EXPLAIN ANALYZE exercises'], ['Open pgAdmin', 'Open terminal']),
      L('CS251', 'Transactions Workshop', false, 23, 'Wed', 13, 'Lab Room 3', ['PostgreSQL 16 with two terminals', 'Bank-transfer sample schema', 'Isolation level exercises'], ['Open terminal 1', 'Open terminal 2']),
      L('CS261', 'Software Engineering Fundamentals', false, 22, 'Tue', 8, 'Lab Room 1', ['Node.js 20 and Git', 'VS Code in the browser', 'Starter repo with failing tests to fix'], ['Open VS Code']),
      L('CS261', 'Team Project Sandbox', true, 25, 'Fri', 10, null, ['Next.js app with PostgreSQL', 'One shared space for your team', 'VS Code in the browser'], ['Open VS Code', 'Open app preview']),
      L('CS223', 'Intro to Data Science with Python', true, 28, 'Mon', 13, null, ['JupyterLab with pandas, NumPy and matplotlib', 'Sample datasets in /data', 'Notebooks saved to your storage'], ['Open JupyterLab']),
      L('CS223', 'Kata Containers on Kubernetes', false, 30, 'Wed', 10, 'Lab Room 3', ['Single-node Kubernetes with Kata runtime', 'kubectl and sample manifests', 'VS Code in the browser'], ['Open VS Code', 'Open terminal'])
    ];
  }
  get portMap() {
    return {
      'Database SQL \u2013 1': [['Adminer', '8080'], ['MySQL Server', '3306'], ['IDE Server Tools', '8443/ide']],
      'Database SQL \u2013 2': [['Adminer', '8080'], ['MySQL Server', '3306'], ['IDE Server Tools', '8443/ide']],
      'PostgreSQL Indexing': [['pgAdmin', '8080'], ['PostgreSQL Server', '5432'], ['IDE Server Tools', '8443/ide']],
      'Transactions Workshop': [['PostgreSQL Server', '5432'], ['Terminal 1', '7681'], ['Terminal 2', '7682']],
      'Software Engineering Fundamentals': [['Client Server', '3000'], ['IDE Server Tools', '8443/ide']],
      'Team Project Sandbox': [['Client Server', '3000'], ['Backend Server', '8080'], ['IDE Server Tools', '8443/ide']],
      'Intro to Data Science with Python': [['JupyterLab', '8888']],
      'Kata Containers on Kubernetes': [['Kubernetes API', '6443'], ['IDE Server Tools', '8443/ide']]
    };
  }
  get topics() {
    return {
      'Database SQL \u2013 1': 'writing SQL queries on a real database',
      'Database SQL \u2013 2': 'joins and subqueries in SQL',
      'PostgreSQL Indexing': 'how indexes make queries faster',
      'Transactions Workshop': 'transactions and isolation levels',
      'Software Engineering Fundamentals': 'testing and version control',
      'Team Project Sandbox': 'building a web app as a team',
      'Intro to Data Science with Python': 'exploring data with Python',
      'Kata Containers on Kubernetes': 'running secure containers on Kubernetes'
    };
  }
  componentWillUnmount() { if (this.timer) clearInterval(this.timer); }
  hh(h) { return String(h).padStart(2, '0') + ':00'; }
  isOpen(l) { return l.day === 17 && 13 >= l.sh && 13 < l.sh + 2; }
  go(screen, extra) { if (this.timer) { clearInterval(this.timer); this.timer = null; } this.setState({ screen, ...(extra || {}) }); }
  startLab() {
    this.setState({ screen: 'run', run: 0, portsClosed: false });
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      const r = this.state.run + 1;
      this.setState({ run: r });
      if (r >= 3) { clearInterval(this.timer); this.timer = null; }
    }, 900);
  }
  renderVals() {
    const s = this.state;
    const cloud = '/images/icon-cloud.png', pc = '/images/icon-pc.png';
    const course = this.courses[s.course];
    const labsOf = (c) => this.labs.map((l, i) => ({ ...l, i })).filter((l) => l.course === c);
    const when = (l) => l.dow + ' ' + l.day + ' Dec, ' + this.hh(l.sh) + '\u2013' + this.hh(l.sh + 2);
    const where = (l) => l.online ? 'Online' : l.room;
    const status = (l) => this.isOpen(l) ? { t: 'Open now', bg: '#E6F4EA', fg: '#1E6B34' } : { t: 'Opens ' + l.dow + ' ' + l.day + ' Dec', bg: '#F1F1F1', fg: '#444444' };
    const cur = this.labs[s.lab];
    const open = this.isOpen(cur);
    const steps = ['Reserving your machine', 'Loading ' + cur.name, 'Opening your tools', 'Ready'];
    const ready = s.screen === 'run' && s.run >= 3;
    return {
      toggleSvc: () => this.setState({ svcClosed: !this.state.svcClosed }),
      toggleDoc: () => this.setState({ docClosed: !this.state.docClosed }),
      openSvc: String(!this.state.svcClosed), openDoc: String(!this.state.docClosed),
      showSvc: this.state.svcClosed ? 'none' : 'flex', showDoc: this.state.docClosed ? 'none' : 'flex',
      caretSvc: this.state.svcClosed ? 'rotate(-90deg)' : 'none', caretDoc: this.state.docClosed ? 'rotate(-90deg)' : 'none',
      isIntro: s.screen === 'intro', isCourse: s.screen === 'course', isLab: s.screen === 'lab', isPage: s.screen === 'page', isRun: s.screen === 'run', isReady: ready, isDocs: s.screen === 'docs',
      heroRows: s.screen === 'intro' ? '1fr' : '0fr', heroOpacity: s.screen === 'intro' ? '1' : '0',
      startColor: s.screen === 'intro' ? '#0A6CC2' : '#111111', startCurrent: s.screen === 'intro' ? 'page' : 'false',
      listColor: (s.screen === 'intro' || s.screen === 'docs') ? '#111111' : '#0A6CC2', listCurrent: (s.screen === 'intro' || s.screen === 'docs') ? 'false' : 'page',
      navStart: () => this.go('intro'), navList: () => this.go('course'), navDocs: () => this.go('docs'),
      docsColor: s.screen === 'docs' ? '#0A6CC2' : '#111111', docsCurrent: s.screen === 'docs' ? 'page' : 'false',
      start: () => this.go('course'),
      toCourse: () => this.go('course'), toLab: () => this.go('lab'),
      courseCards: this.order.map((c) => {
        const ls = labsOf(c); const n = ls.filter((l) => this.isOpen(l)).length;
        const C = this.courses[c];
        return { code: C.code, title: C.title, icon: C.icon, count: ls.length + ' labs',
          badge: n ? n + ' lab open now' : 'No lab open now', badgeBg: n ? '#E6F4EA' : '#F1F1F1', badgeFg: n ? '#1E6B34' : '#444444',
          pick: () => this.go('lab', { course: c }) };
      }),
      course,
      labRows: labsOf(s.course).map((l) => {
        const st = status(l);
        return { name: l.name, when: when(l), where: where(l), status: st.t, stBg: st.bg, stFg: st.fg,
          icon: l.online ? cloud : pc, iconAlt: l.online ? 'Online' : 'On-site',
          pick: () => this.go('page', { lab: l.i }) };
      }),
      lab: {
        name: cur.name, when: when(cur), where: where(cur), plan: cur.plan, tools: cur.tools,
        icon: cur.online ? cloud : pc, iconAlt: cur.online ? 'Online' : 'On-site',
        hint: cur.online ? 'Online lab: open it from anywhere in your browser. Nothing to install.' : 'On-site lab: sit at any PC in ' + cur.room + ' and press Start lab. Your lab loads on that PC.',
        locked: !open, btnBg: open ? '#000000' : '#9A9A9A', cursor: open ? 'pointer' : 'not-allowed',
        note: open ? 'Open now until ' + this.hh(cur.sh + 2) : 'Opens ' + when(cur), noteFg: open ? '#1E6B34' : '#555555',
        about: 'This lab provides a hands-on environment for you to learn and practice ' + (this.topics[cur.name] || 'the skills in this course') + '. Follow the steps below to complete the activities and generate the required results.',
        file: cur.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-lab-sheet.pdf',
        hasSheet: cur.name !== 'Team Project Sandbox', // ตัวอย่าง lab ที่อาจารย์ข้ามขั้นอัปโหลด PDF
        tool1: cur.tools[0],
        ports: (this.portMap[cur.name] || []).map(([name, port]) => ({ name, addr: 'http://10.10.7.24:' + port })),
        runsOn: cur.online ? 'Cloud machine' : cur.room + ' PC',
        left: '1 h 55 min (stops at ' + this.hh(cur.sh + 2) + ')'
      },
      others: labsOf(s.course).filter((l) => l.i !== s.lab).map((l) => ({ name: l.name, when: when(l), pick: () => this.go('page', { lab: l.i }) })),
      startLab: () => { if (open) this.startLab(); },
      runTitle: ready ? 'Your lab is ready' : 'Starting your lab\u2026',
      runSteps: steps.map((label, k) => {
        const done = k < s.run || (k === 3 && ready);
        const active = !done && k === s.run;
        return { label, fg: done || active ? '#111111' : '#9A9A9A', weight: active ? '700' : '500',
          dotBg: done ? '#1E8E3E' : (active ? 'transparent' : '#DDDDDD'),
          showCheck: done ? 'block' : 'none', showSpin: active ? 'block' : 'none' };
      }),
      stepsDisplay: ready ? 'none' : 'flex',
      portsExpanded: s.portsClosed ? 'false' : 'true',
      portsRows: s.portsClosed ? '0fr' : '1fr',
      chevron: s.portsClosed ? 'rotate(-90deg)' : 'rotate(0deg)',
      togglePorts: () => this.setState({ portsClosed: !this.state.portsClosed }),
      stopLab: () => this.go('page')
    };
  }

  render() {
    const v = this.renderVals();
    return (
      <>
      <div style={{ minHeight: "900px", display: "flex", flexDirection: "column", fontFamily: "'Noto Sans', system-ui, sans-serif", color: "#111", background: "#FFFFFF" }}>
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
        <div style={{ flex: "1", display: "flex", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 220px", maxWidth: "100%", boxSizing: "border-box", background: "#FFFFFF", borderRight: "10px solid #DADADA" }}>
            <nav aria-label="Main" style={{ position: "sticky", top: "0", boxSizing: "border-box", padding: "28px 24px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <button type="button" className="vl-sec" onClick={v.toggleSvc} aria-expanded={v.openSvc} style={{ display: "flex", alignItems: "center", gap: "8px", border: "0", background: "transparent", padding: "6px 0", font: "inherit", fontSize: "14px", fontWeight: "700", color: "#111", cursor: "pointer", textAlign: "left" }}>
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: "none", transform: `${v.caretSvc}`, transition: "transform 180ms ease" }}>
                  <path d="M1 2.5h8L5 8z" fill="#111111"></path>
                </svg>
                Lab Service
              </button>
              <div style={{ display: `${v.showSvc}`, flexDirection: "column", gap: "6px", paddingLeft: "18px" }}>
                <button type="button" className="vls-nav" onClick={v.navStart} aria-current={v.startCurrent} style={{ border: "0", background: "transparent", textAlign: "left", font: "inherit", fontSize: "14px", fontWeight: "500", padding: "6px 0", cursor: "pointer", color: `${v.startColor}` }}>
                  Get start
                </button>
                <button type="button" className="vls-nav" onClick={v.navList} aria-current={v.listCurrent} style={{ border: "0", background: "transparent", textAlign: "left", font: "inherit", fontSize: "14px", fontWeight: "500", padding: "6px 0", cursor: "pointer", color: `${v.listColor}` }}>
                  Lab list
                </button>
              </div>
              <button type="button" className="vl-sec" onClick={v.toggleDoc} aria-expanded={v.openDoc} style={{ display: "flex", alignItems: "center", gap: "8px", border: "0", background: "transparent", padding: "6px 0", marginTop: "10px", font: "inherit", fontSize: "14px", fontWeight: "700", color: "#111", cursor: "pointer", textAlign: "left" }}>
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: "none", transform: `${v.caretDoc}`, transition: "transform 180ms ease" }}>
                  <path d="M1 2.5h8L5 8z" fill="#111111"></path>
                </svg>
                Document Guide
              </button>
              <div style={{ display: `${v.showDoc}`, flexDirection: "column", gap: "6px", paddingLeft: "18px" }}>
                <button type="button" className="vls-nav" onClick={v.navDocs} aria-current={v.docsCurrent} style={{ border: "0", background: "transparent", textAlign: "left", font: "inherit", fontSize: "14px", fontWeight: "500", padding: "6px 0", cursor: "pointer", color: `${v.docsColor}` }}>
                  Student guide
                </button>
              </div>
            </nav>
          </div>
          <main style={{ flex: "999 1 560px", minWidth: "0", display: "flex", flexDirection: "column", overflowX: "clip" }}>
            <div style={{ display: "grid", gridTemplateRows: `${v.heroRows}`, opacity: `${v.heroOpacity}`, transition: "grid-template-rows 750ms cubic-bezier(0.65, 0, 0.35, 1), opacity 450ms ease" }}>
              <section style={{ background: "#000000", minHeight: "0", overflow: "hidden" }}>
                <div style={{ position: "relative", containerType: "inline-size" }}>
                  <img src="/images/banner-student.jpg" alt="" style={{ display: "block", width: "100%", height: "auto", aspectRatio: "1960 / 690" }} />
                  <div style={{ position: "absolute", left: "4.4%", top: "30.5%", width: "50%", display: "flex", flexDirection: "column", gap: "2.2cqw", color: "#FFFFFF" }}>
                    <h1 style={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", margin: "0" }}>
                      Virtual Lab — Laboratory
                    </h1>
                    <p style={{ margin: "0", fontSize: "1.85cqw", fontWeight: "700", lineHeight: "1.3" }}>
                      Turn curiosity into creation, for every learner, everywhere.
                    </p>
                    <p style={{ margin: "0", fontSize: "1.6cqw", fontWeight: "300", lineHeight: "1.5" }}>
                      Every great idea starts with{" "}
                      <em style={{ fontWeight: "400" }}>
                        what if I try this?
                      </em>
                      {" "}Virtual Lab gives every student a real, ready-to-use lab to find out, from the lab room or from home.
                    </p>
                  </div>
                </div>
              </section>
            </div>
            <section style={{ padding: "36px 40px 40px", display: "flex", flexDirection: "column" }}>
              {v.isIntro ? (
                <>
                  <div className="vls-in" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                      Get into a lab
                    </h2>
                    <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.5" }}>
                      Four quick steps and you're inside your lab
                      <br />
                      <span style={{ color: "#555" }}>
                        (Estimated time: about 1 minute)
                      </span>
                    </p>
                    <button type="button" className="vls-dark" onClick={v.start} style={{ alignSelf: "flex-start", minHeight: "44px", padding: "0 28px", border: "0", borderRadius: "6px", background: "#000000", color: "#FFFFFF", font: "inherit", fontSize: "17px", fontWeight: "600", cursor: "pointer" }}>
                      Let’s start!
                    </button>
                    <div style={{ marginTop: "4px", width: "100%", maxWidth: "880px", alignSelf: "center", display: "flex", alignItems: "flex-start", flexWrap: "wrap", rowGap: "24px" }}>
                      <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", textAlign: "center" }}>
                        <img src="/images/student-step1-books.jpg" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                        <span style={{ fontSize: "15px", fontWeight: "700" }}>
                          Choose your course
                        </span>
                      </div>
                      <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 1 48px", marginTop: "54px" }}>
                        <path d="M3 10h40"></path>
                        <path d="M35 3l8 7-8 7"></path>
                      </svg>
                      <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", textAlign: "center" }}>
                        <img src="/images/student-step2-atom.jpg" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                        <span style={{ fontSize: "15px", fontWeight: "700" }}>
                          Pick a lab
                        </span>
                      </div>
                      <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 1 48px", marginTop: "54px" }}>
                        <path d="M3 10h40"></path>
                        <path d="M35 3l8 7-8 7"></path>
                      </svg>
                      <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", textAlign: "center" }}>
                        <img src="/images/icon-scroll.jpg" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                        <span style={{ fontSize: "15px", fontWeight: "700" }}>
                          Open the course page
                        </span>
                      </div>
                      <svg width="48" height="20" viewBox="0 0 48 20" fill="none" stroke="#111111" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "0 1 48px", marginTop: "54px" }}>
                        <path d="M3 10h40"></path>
                        <path d="M35 3l8 7-8 7"></path>
                      </svg>
                      <div style={{ flex: "1 1 120px", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", textAlign: "center" }}>
                        <img src="/images/student-step4-computer.jpg" alt="" style={{ width: "128px", height: "128px", boxSizing: "border-box", borderRadius: "10px", background: "#FFFFFF", objectFit: "contain", display: "block" }} />
                        <span style={{ fontSize: "15px", fontWeight: "700" }}>
                          Start your lab
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
              {v.isCourse ? (
                <>
                  <div className="vls-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                        Step 1 of 4
                      </span>
                      <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                        Choose your course
                      </h2>
                      <p style={{ margin: "0", fontSize: "16px", color: "#333" }}>
                        Courses you're enrolled in this semester.
                      </p>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "32px" }}>
                      {(v.courseCards || []).map((c, i0) => (
                        <React.Fragment key={i0}>
                          <button type="button" className="vls-card" onClick={c.pick} style={{ padding: "0", border: "1px solid #D4D4D4", borderRadius: "6px", overflow: "hidden", background: "#FFFFFF", font: "inherit", color: "#111", textAlign: "left", display: "flex", flexDirection: "column", boxShadow: "0 1px 2px rgba(0,0,0,0.08)" }}>
                            <span style={{ display: "block", height: "48px", boxSizing: "border-box", background: "#000000", color: "#FFFFFF", fontSize: "17px", lineHeight: "24px", fontWeight: "700", padding: "12px 14px", textAlign: "center" }}>
                              {c.code}
                            </span>
                            <img src={c.icon} alt="" style={{ display: "block", width: "100%", height: "220px", objectFit: "contain", background: "#252D3A" }} />
                            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "10px", padding: "14px 16px 16px" }}>
                              <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" }}>
                                <span style={{ fontSize: "17px", fontWeight: "600" }}>
                                  {c.title}
                                </span>
                                <span style={{ fontSize: "13px", color: "#333" }}>
                                  {c.count}
                                </span>
                              </span>
                              <span style={{ fontSize: "12px", fontWeight: "700", padding: "3px 10px", borderRadius: "12px", background: `${c.badgeBg}`, color: `${c.badgeFg}` }}>
                                {c.badge}
                              </span>
                            </span>
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
              {v.isLab ? (
                <>
                  <div className="vls-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                    <button type="button" className="vls-ghost" onClick={v.toCourse} style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "6px", minHeight: "36px", padding: "0 12px 0 6px", border: "0", borderRadius: "6px", background: "transparent", font: "inherit", fontSize: "14px", fontWeight: "600", color: "#111", cursor: "pointer" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M15 6l-6 6 6 6"></path>
                      </svg>
                      Courses
                    </button>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                        Step 2 of 4 · {v.course.code} {v.course.title}
                      </span>
                      <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                        Pick a lab
                      </h2>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      {(v.labRows || []).map((l, i0) => (
                        <React.Fragment key={i0}>
                          <button type="button" className="vls-card" onClick={l.pick} style={{ border: "1px solid #BDBDBD", borderRadius: "8px", background: "#FFFFFF", padding: "16px 20px", font: "inherit", color: "#111", textAlign: "left", display: "flex", alignItems: "center", gap: "18px", flexWrap: "wrap" }}>
                            <img src={l.icon} alt={l.iconAlt} style={{ width: "56px", height: "42px", objectFit: "contain", flex: "none" }} />
                            <span style={{ flex: "1 1 240px", minWidth: "0", display: "flex", flexDirection: "column", gap: "4px" }}>
                              <span style={{ fontSize: "17px", fontWeight: "600" }}>
                                {l.name}
                              </span>
                              <span style={{ fontSize: "14px", color: "#333" }}>
                                {l.when} · {l.where}
                              </span>
                            </span>
                            <span style={{ fontSize: "12px", fontWeight: "700", padding: "3px 10px", borderRadius: "12px", background: `${l.stBg}`, color: `${l.stFg}` }}>
                              {l.status}
                            </span>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M9 6l6 6-6 6"></path>
                            </svg>
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
              {v.isPage ? (
                <>
                  <div className="vls-in" style={{ display: "flex", flexDirection: "column", gap: "22px", maxWidth: "980px" }}>
                    <button type="button" className="vls-ghost" onClick={v.toLab} style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "6px", minHeight: "36px", padding: "0 12px 0 6px", border: "0", borderRadius: "6px", background: "transparent", font: "inherit", fontSize: "14px", fontWeight: "600", color: "#111", cursor: "pointer" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M15 6l-6 6 6 6"></path>
                      </svg>
                      Labs
                    </button>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                        Step 3 of 4 · {v.course.code} {v.course.title}
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                        <img src="/images/icon-scroll.jpg" alt="" style={{ width: "52px", height: "58px", objectFit: "contain", flex: "none" }} />
                        <h2 style={{ margin: "0", fontFamily: "'Lora', Georgia, serif", fontSize: "40px", fontWeight: "600", color: "#222" }}>
                          Instruction
                        </h2>
                        <span aria-hidden="true" style={{ flex: "1", height: "1px", background: "#8A8A8A", marginLeft: "18px", minWidth: "40px" }}></span>
                      </div>
                    </div>
                    <div style={{ border: "1px solid #BDBDBD", borderRadius: "10px", padding: "16px 20px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px" }}>
                      <img src={v.lab.icon} alt={v.lab.iconAlt} style={{ width: "56px", height: "42px", objectFit: "contain", flex: "none" }} />
                      <div style={{ flex: "1 1 260px", minWidth: "0", display: "flex", flexDirection: "column", gap: "4px" }}>
                        <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "600" }}>
                          {v.lab.name}
                        </h3>
                        <span style={{ fontSize: "14px", color: "#333" }}>
                          {v.lab.when} · {v.lab.where}
                        </span>
                        <span style={{ fontSize: "13px", color: `${v.lab.noteFg}`, fontWeight: "600" }}>
                          {v.lab.note}
                        </span>
                      </div>
                      <button type="button" className="vls-dark" onClick={v.startLab} disabled={v.lab.locked} style={{ minHeight: "48px", padding: "0 30px", border: "0", borderRadius: "6px", background: `${v.lab.btnBg}`, color: "#FFFFFF", font: "inherit", fontSize: "17px", fontWeight: "600", cursor: `${v.lab.cursor}`, display: "flex", alignItems: "center", gap: "10px" }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                          <path d="M8 5v14l11-7z"></path>
                        </svg>
                        Start lab
                      </button>
                    </div>
                    {v.lab.hasSheet ? (
                    <div style={{ border: "1px solid #CFCFCF", borderRadius: "8px", overflow: "hidden", display: "flex", flexDirection: "column" }}>
                      <div style={{ background: "#3A3A3A", color: "#FFFFFF", display: "flex", alignItems: "center", gap: "12px", padding: "8px 12px", flexWrap: "wrap" }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path>
                          <path d="M14 3v5h5"></path>
                        </svg>
                        <span style={{ flex: "1 1 200px", minWidth: "0", fontSize: "14px", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {v.lab.file}
                        </span>
                        <span style={{ fontSize: "13px", color: "#DDDDDD" }}>
                          Page 1 / 3
                        </span>
                        <button type="button" aria-label="Zoom out" style={{ width: "32px", height: "32px", border: "0", borderRadius: "4px", background: "transparent", color: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "18px" }}>
                          −
                        </button>
                        <span style={{ fontSize: "13px", color: "#DDDDDD" }}>
                          100%
                        </span>
                        <button type="button" aria-label="Zoom in" style={{ width: "32px", height: "32px", border: "0", borderRadius: "4px", background: "transparent", color: "#FFFFFF", cursor: "pointer", font: "inherit", fontSize: "18px" }}>
                          +
                        </button>
                        <button type="button" aria-label="Download PDF" style={{ width: "32px", height: "32px", border: "0", borderRadius: "4px", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 4v11"></path>
                            <path d="M7 10l5 5 5-5"></path>
                            <path d="M5 20h14"></path>
                          </svg>
                        </button>
                      </div>
                      <div style={{ background: "#E6E6E6", padding: "28px 20px", maxHeight: "640px", overflow: "auto", display: "flex", justifyContent: "center" }}>
                        <article style={{ width: "100%", maxWidth: "620px", boxSizing: "border-box", background: "#FFFFFF", boxShadow: "0 2px 10px rgba(0,0,0,.15)", padding: "44px 52px 36px", display: "flex", flexDirection: "column", gap: "16px", fontSize: "14px", lineHeight: "1.6", color: "#222" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#666", borderBottom: "1px solid #DDDDDD", paddingBottom: "8px" }}>
                            <span>
                              {v.course.code} · {v.course.title}
                            </span>
                            <span>
                              Lab sheet
                            </span>
                          </div>
                          <h4 style={{ margin: "0", fontFamily: "'Lora', Georgia, serif", fontSize: "24px", fontWeight: "600" }}>
                            {v.lab.name}
                          </h4>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            <span style={{ fontWeight: "700" }}>
                              You will work with
                            </span>
                            <ul style={{ margin: "0", paddingLeft: "20px" }}>
                              {(v.lab.plan || []).map((p, i0) => (
                                <React.Fragment key={i0}>
                                  <li>
                                    {p}
                                  </li>
                                </React.Fragment>
                              ))}
                            </ul>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            <span style={{ fontWeight: "700" }}>
                              Part 1 — Get connected
                            </span>
                            <ol style={{ margin: "0", paddingLeft: "20px" }}>
                              <li>
                                Press{" "}
                                <strong>
                                  Start lab
                                </strong>
                                {" "}at the top of this page and wait until it says{" "}
                                <em>
                                  Your lab is ready
                                </em>
                                .
                              </li>
                              <li>
                                Click{" "}
                                <strong>
                                  {v.lab.tool1}
                                </strong>
                                {" "}to open your tools in a new tab.
                              </li>
                              <li>
                                Check that everything opens before you begin the exercises.
                              </li>
                            </ol>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            <span style={{ fontWeight: "700" }}>
                              Part 2 — Exercises
                            </span>
                            <p style={{ margin: "0", color: "#666" }}>
                              [Exercises from the lecturer's PDF appear here.]
                            </p>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            <span style={{ fontWeight: "700" }}>
                              When you finish
                            </span>
                            <p style={{ margin: "0" }}>
                              Save your results, then press{" "}
                              <strong>
                                Stop lab
                              </strong>
                              . Your files are kept for next time.
                            </p>
                          </div>
                          <span style={{ alignSelf: "center", fontSize: "11px", color: "#888", marginTop: "12px" }}>
                            1
                          </span>
                        </article>
                      </div>
                    </div>
                    ) : (
                      <div style={{ border: "1px dashed #BDBDBD", borderRadius: "8px", padding: "48px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", textAlign: "center" }}>
                        <img src="/images/icon-scroll.jpg" alt="" style={{ width: "72px", height: "72px", objectFit: "contain" }} />
                        <span style={{ fontSize: "17px", fontWeight: "600" }}>
                          No lab sheet yet
                        </span>
                        <span style={{ fontSize: "15px", color: "#555" }}>
                          Your lecturer has not uploaded one for this lab. You can still start the lab.
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
              {v.isDocs ? (
                <>
                  <div className="vls-in" style={{ display: "flex", flexDirection: "column", gap: "22px", maxWidth: "980px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                        Document Guide
                      </span>
                      <h2 style={{ margin: "0", fontFamily: "'Lora', Georgia, serif", fontSize: "40px", fontWeight: "600", color: "#222" }}>
                        Student guide
                      </h2>
                    </div>
                    <img src="/images/student-guide-hero.jpg" alt="Pencil sketch of scholars gathered in a great hall, discussing and reading" style={{ display: "block", width: "100%", height: "auto", aspectRatio: "1410 / 574", objectFit: "cover", borderRadius: "14px", border: "1px solid #DDDDDD" }} />
                    <div style={{ display: "flex", gap: "20px", alignItems: "flex-start" }}>
                      <img src="/images/icon-open-book.jpg" alt="" style={{ width: "92px", height: "87px", objectFit: "contain", flex: "none" }} />
                      <div style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "18px", paddingTop: "4px" }}>
                        <p style={{ margin: "0", fontSize: "18px", lineHeight: "1.6", color: "#333" }}>
                          Virtual Lab gives you a hands-on environment to learn and practice what you study in class. Pick your course, open a lab, and press Start lab. Everything you need is ready in seconds, from the lab room or from home.
                        </p>
                        <span aria-hidden="true" style={{ height: "1px", background: "#8A8A8A" }}></span>
                      </div>
                    </div>
                    <section style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "10px" }}>
                      <h3 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                        How it works
                      </h3>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
                        <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", padding: "16px 18px", display: "flex", flexDirection: "column", gap: "6px" }}>
                          <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                            1 · Find
                          </span>
                          <span style={{ fontSize: "15px", lineHeight: "1.5" }}>
                            Pick your course and the lab your lecturer set up for today.
                          </span>
                        </div>
                        <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", padding: "16px 18px", display: "flex", flexDirection: "column", gap: "6px" }}>
                          <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                            2 · Read
                          </span>
                          <span style={{ fontSize: "15px", lineHeight: "1.5" }}>
                            Read the instruction sheet so you know what to do.
                          </span>
                        </div>
                        <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", padding: "16px 18px", display: "flex", flexDirection: "column", gap: "6px" }}>
                          <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                            3 · Start
                          </span>
                          <span style={{ fontSize: "15px", lineHeight: "1.5" }}>
                            Press Start lab and open your tools. Nothing to install.
                          </span>
                        </div>
                      </div>
                    </section>
                    <section style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                      <h3 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                        Get into a lab in 4 steps
                      </h3>
                      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                        <div style={{ display: "flex", gap: "18px", alignItems: "center" }}>
                          <img src="/images/student-step1-books.jpg" alt="" style={{ width: "64px", height: "64px", objectFit: "contain", flex: "none" }} />
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                            <span style={{ fontSize: "16px", fontWeight: "600" }}>
                              1. Choose your course
                            </span>
                            <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                              Open{" "}
                              <strong>
                                Lab list
                              </strong>
                              {" "}and pick a course. A green badge means a lab is open right now.
                            </span>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "18px", alignItems: "center" }}>
                          <img src="/images/student-step2-atom.jpg" alt="" style={{ width: "64px", height: "64px", objectFit: "contain", flex: "none" }} />
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                            <span style={{ fontSize: "16px", fontWeight: "600" }}>
                              2. Pick a lab
                            </span>
                            <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                              Each lab shows its date, time and whether it runs online or in a lab room.
                            </span>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "18px", alignItems: "center" }}>
                          <img src="/images/icon-scroll.jpg" alt="" style={{ width: "64px", height: "64px", objectFit: "contain", flex: "none" }} />
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                            <span style={{ fontSize: "16px", fontWeight: "600" }}>
                              3. Read the instruction
                            </span>
                            <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                              The course page has your lecturer's lab sheet. Read it before you start.
                            </span>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "18px", alignItems: "center" }}>
                          <img src="/images/student-step4-computer.jpg" alt="" style={{ width: "64px", height: "64px", objectFit: "contain", flex: "none" }} />
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                            <span style={{ fontSize: "16px", fontWeight: "600" }}>
                              4. Start your lab
                            </span>
                            <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                              Press{" "}
                              <strong>
                                Start lab
                              </strong>
                              . When it says ready, open a link under{" "}
                              <strong>
                                Container ports
                              </strong>
                              {" "}to use your tools.
                            </span>
                          </div>
                        </div>
                      </div>
                      <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.6", color: "#333", background: "#F4F4F5", borderRadius: "6px", padding: "12px 16px" }}>
                        The{" "}
                        <strong>
                          Start lab
                        </strong>
                        {" "}button only works while your class is open. Before that, the page shows when it opens.
                      </p>
                    </section>
                    <section style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      <h3 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                        Online or On-site?
                      </h3>
                      <div style={{ overflowX: "auto", border: "1px solid #DDDDDD", borderRadius: "6px" }}>
                        <table style={{ width: "100%", minWidth: "520px", borderCollapse: "collapse", fontSize: "15px" }}>
                          <thead>
                            <tr style={{ background: "#F4F4F5", textAlign: "left" }}>
                              <th scope="col" style={{ padding: "10px 14px", fontWeight: "600" }}></th>
                              <th scope="col" style={{ padding: "10px 14px", fontWeight: "600" }}>
                                Online
                              </th>
                              <th scope="col" style={{ padding: "10px 14px", fontWeight: "600" }}>
                                On-site
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr style={{ borderTop: "1px solid #EEEEEE" }}>
                              <th scope="row" style={{ padding: "10px 14px", textAlign: "left", fontWeight: "600" }}>
                                Where
                              </th>
                              <td style={{ padding: "10px 14px" }}>
                                Anywhere, in your browser
                              </td>
                              <td style={{ padding: "10px 14px" }}>
                                At a PC in the lab room
                              </td>
                            </tr>
                            <tr style={{ borderTop: "1px solid #EEEEEE" }}>
                              <th scope="row" style={{ padding: "10px 14px", textAlign: "left", fontWeight: "600" }}>
                                How to start
                              </th>
                              <td style={{ padding: "10px 14px" }}>
                                Press Start lab on the course page
                              </td>
                              <td style={{ padding: "10px 14px" }}>
                                Sign in on any PC, then press Start lab
                              </td>
                            </tr>
                            <tr style={{ borderTop: "1px solid #EEEEEE" }}>
                              <th scope="row" style={{ padding: "10px 14px", textAlign: "left", fontWeight: "600" }}>
                                Look for
                              </th>
                              <td style={{ padding: "10px 14px" }}>
                                The cloud icon
                              </td>
                              <td style={{ padding: "10px 14px" }}>
                                The computer icon
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </section>
                    <section style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      <h3 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                        Good to know
                      </h3>
                      <ul style={{ margin: "0", paddingLeft: "22px", fontSize: "16px", lineHeight: "1.7", color: "#333" }}>
                        <li>
                          Your lab stops on its own when class time ends, so save your work as you go.
                        </li>
                        <li>
                          Your files are kept when the lab stops. Next time you start, you pick up where you left off.
                        </li>
                        <li>
                          Something stuck? Press{" "}
                          <strong>
                            Stop lab
                          </strong>
                          , then{" "}
                          <strong>
                            Start lab
                          </strong>
                          {" "}again to restart it. Your files stay.
                        </li>
                      </ul>
                    </section>
                    <button type="button" className="vls-dark" onClick={v.start} style={{ alignSelf: "flex-start", minHeight: "44px", padding: "0 24px", border: "0", borderRadius: "6px", background: "#000000", color: "#FFFFFF", font: "inherit", fontSize: "16px", fontWeight: "600", cursor: "pointer" }}>
                      Go to my courses
                    </button>
                  </div>
                </>
              ) : null}
              {v.isRun ? (
                <>
                  <div className="vls-in" style={{ maxWidth: "760px", width: "100%", alignSelf: "center", display: "flex", flexDirection: "column", gap: "22px", paddingTop: "8px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                        Step 4 of 4 · {v.course.code}
                      </span>
                      <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                        {v.runTitle}
                      </h2>
                      <p style={{ margin: "0", fontSize: "16px", color: "#333" }}>
                        {v.lab.name}
                      </p>
                    </div>
                    <div style={{ border: "1px solid #BDBDBD", borderRadius: "8px", padding: "20px 22px", display: `${v.stepsDisplay}`, flexDirection: "column", gap: "14px" }}>
                      {(v.runSteps || []).map((r, i0) => (
                        <React.Fragment key={i0}>
                          <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "15px", color: `${r.fg}`, fontWeight: `${r.weight}` }}>
                            <span style={{ width: "24px", height: "24px", flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: `${r.dotBg}` }}>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: `${r.showCheck}` }}>
                                <path d="M5 12l5 5 9-10"></path>
                              </svg>
                              <svg className="vls-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true" style={{ display: `${r.showSpin}` }}>
                                <path d="M12 3a9 9 0 1 0 9 9"></path>
                              </svg>
                            </span>
                            {" "}{r.label}{" "}
                          </div>
                        </React.Fragment>
                      ))}
                    </div>
                    {v.isReady ? (
                      <>
                        <div className="vls-in" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                          <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", overflow: "hidden", background: "#FFFFFF", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" }}>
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
                                  {(v.lab.ports || []).map((pt, i0) => (
                                    <React.Fragment key={i0}>
                                      <div style={{ display: "flex", alignItems: "center", gap: "20px", minHeight: "68px", boxSizing: "border-box", padding: "12px 24px", border: "1px solid #D4D4D4", borderRadius: "6px", boxShadow: "0 1px 2px rgba(0,0,0,0.06)", flexWrap: "wrap" }}>
                                        <svg width="40" height="40" viewBox="0 0 30 30" aria-hidden="true" style={{ flex: "none" }}>
                                          <rect x="1" y="1" width="28" height="28" rx="2" fill="none" stroke="#1F4E8C" strokeWidth="2"></rect>
                                          <rect x="5" y="5" width="9" height="9" fill="#1F4E8C"></rect>
                                          <rect x="16" y="5" width="9" height="9" fill="#4A7DBE"></rect>
                                          <rect x="5" y="16" width="9" height="9" fill="#4A7DBE"></rect>
                                          <rect x="16" y="16" width="9" height="9" fill="#A9C1E3"></rect>
                                        </svg>
                                        <span style={{ flex: "1 1 160px", minWidth: "0", fontSize: "18px", fontWeight: "500", color: "#111" }}>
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
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
                            <div style={{ background: "#F4F4F5", borderRadius: "6px", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "4px" }}>
                              <span style={{ fontSize: "12px", color: "#555" }}>
                                Running on
                              </span>
                              <span style={{ fontSize: "16px", fontWeight: "700" }}>
                                {v.lab.runsOn}
                              </span>
                            </div>
                            <div style={{ background: "#F4F4F5", borderRadius: "6px", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "4px" }}>
                              <span style={{ fontSize: "12px", color: "#555" }}>
                                Time left
                              </span>
                              <span style={{ fontSize: "16px", fontWeight: "700" }}>
                                {v.lab.left}
                              </span>
                            </div>
                          </div>
                          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "14px" }}>
                            <span style={{ flex: "1 1 280px", fontSize: "13px", color: "#555" }}>
                              Your files are kept when the lab stops, so you can pick up where you left off next time.
                            </span>
                            <button type="button" className="vls-ghost" onClick={v.stopLab} style={{ minHeight: "48px", padding: "0 26px", border: "1px solid #E3B4B4", borderRadius: "6px", background: "#FFFFFF", color: "#B42318", font: "inherit", fontSize: "16px", fontWeight: "600", cursor: "pointer" }}>
                              Stop lab
                            </button>
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                </>
              ) : null}
            </section>
          </main>
        </div>
      </div>
      </>
    );
  }
}

export default StudentPage;
