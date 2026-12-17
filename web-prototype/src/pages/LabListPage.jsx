// Generated from design-reference/LabListPage.dc.html by dc2react.py — edit freely.
import React from 'react';
import '../styles/LabListPage.css';

class LabListPage extends React.Component {
  constructor(props) {
    super(props);
    this.state = { filter: 'all', type: 'all', open: -1, shown: 0, priceKind: 'ondemand', rate: '0.0416', students: '35', tab: 'upcoming', extra: 0 };
    this.courses = { CS261: 'CS261 · Software Engineering', CS251: 'CS251 · Database Systems', CS223: 'CS223 · Programming' };
    this.today = new Date(2026, 11, 17);
    this.hrs = 130 / 60;
    const T = (image, ports, plan, scanned) => ({ image, ports, plan, scanned });
    const L = (course, name, online, n, d, sh, room, tpl) => ({ course, name, online, n, day: new Date(2026, 11, d), sh, room, tpl });
    const sql = T('vlab/mysql-sql101:v2', ['3306', '8080'], ['MySQL 8 with the sample "university" database', 'Adminer web UI on port 8080', 'One schema per student, reset after class', 'Seed data: 5 tables, 2,000 rows'], '10 Dec 2026');
    this.labs = [
      L('CS251', 'Database SQL – 1', true, 35, 17, 13, null, sql),
      L('CS251', 'Database SQL – 2', true, 35, 24, 13, null, sql),
      L('CS251', 'PostgreSQL Indexing', false, 35, 21, 8, 'Lab Room 1', T('vlab/postgres-indexing:v3', ['5432', '8080'], ['PostgreSQL 16 with a 1M-row orders table', 'pgAdmin on port 8080', 'EXPLAIN ANALYZE and pg_stat enabled'], '9 Dec 2026')),
      L('CS251', 'Transactions Workshop', false, 35, 23, 13, 'Lab Room 3', T('vlab/postgres-tx:v1', ['5432'], ['PostgreSQL 16, two terminals per student', 'Isolation levels preset per exercise', 'Bank-transfer sample schema'], '8 Dec 2026')),
      L('CS261', 'Software Engineering Fundamentals', false, 42, 22, 8, 'Lab Room 1', T('vlab/node-se:v4', ['3000', '8443'], ['Node.js 20 and Git preinstalled', 'VS Code in the browser on port 8443', 'Starter repo with failing unit tests'], '11 Dec 2026')),
      L('CS261', 'Team Project Sandbox', true, 42, 25, 10, null, T('vlab/fullstack-team:v2', ['3000', '5432', '8443'], ['Next.js app with PostgreSQL', 'One shared environment per team of 6', 'VS Code in the browser on port 8443'], '12 Dec 2026')),
      L('CS223', 'Intro to Data Science with Python', true, 60, 28, 13, null, T('vlab/jupyter-ds:v5', ['8888'], ['JupyterLab with pandas, NumPy, matplotlib', 'Sample datasets in /data', 'Notebooks saved to each student’s storage'], '14 Dec 2026')),
      L('CS223', 'Kata Containers on Kubernetes', false, 60, 30, 10, 'Lab Room 3', T('vlab/kata-k8s:v1', ['6443', '8443'], ['Single-node Kubernetes with Kata runtime', 'kubectl and sample pod manifests', 'VS Code in the browser on port 8443'], '15 Dec 2026'))
    ];
  }
  fmtDay(dt) {
    const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return D[dt.getDay()] + ' ' + dt.getDate() + ' ' + M[dt.getMonth()] + ' ' + dt.getFullYear();
  }
  hh(h) { return String(h).padStart(2, '0') + ':00'; }
  when(l, offDays) {
    const dt = new Date(l.day); dt.setDate(dt.getDate() + (offDays || 0));
    return this.fmtDay(dt) + ', ' + this.hh(l.sh) + '–' + this.hh(l.sh + 2);
  }
  openLab(i) {
    const l = this.labs[i];
    this.setState({ open: i, shown: i, priceKind: 'ondemand', rate: '0.0416', students: String(l.n), tab: 'upcoming', extra: 0 });
  }
  navTo(k) {
    return (e) => { if (this.props.go) { if (e && e.preventDefault) e.preventDefault(); this.props.go(k); } };
  }
  renderVals() {
    const s = this.state;
    const usd = (v) => '$' + v.toFixed(2);
    const keep = this.labs.map((l, i) => ({ ...l, i })).filter((l) => (s.filter === 'all' || l.course === s.filter) && (s.type === 'all' || (s.type === 'online') === l.online));
    const order = ['CS261', 'CS251', 'CS223'];
    const groups = order.filter((c) => keep.some((l) => l.course === c)).map((c) => ({
      title: this.courses[c],
      labs: keep.filter((l) => l.course === c).map((l) => ({
        name: l.name, type: l.online ? 'Online' : 'On-site', aria: 'Open ' + l.name,
        tagBg: l.online ? '#E0F0FF' : '#E8EEF7', tagFg: l.online ? '#0B5CAD' : '#1F4E8C',
        showCloud: l.online ? 'block' : 'none', showPc: l.online ? 'none' : 'block',
        students: l.n + ' students', room: l.online ? '— (cloud)' : l.room,
        cost: l.online ? usd(l.n * this.hrs * 0.0416) : '$0.00', date: this.when(l),
        open: () => this.openLab(l.i),
        key: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openLab(l.i); } }
      }))
    }));
    const chip = (v, label) => ({ label, pressed: String(s.type === v), bg: s.type === v ? '#000000' : '#FFFFFF', fg: s.type === v ? '#FFFFFF' : '#111111', border: s.type === v ? '#000000' : '#C8C8C8', pick: () => this.setState({ type: v }) });

    // detail
    const l = this.labs[s.shown];
    const rate = Math.max(0, parseFloat(s.rate) || 0);
    const n = Math.max(0, parseInt(s.students, 10) || 0);
    const mh = n * this.hrs;
    const days = Math.round((l.day - this.today) / 86400000);
    const history = [14, 7].map((off, k) => {
      const att = l.n - (k === 0 ? 4 : 2);
      const est = l.online ? l.n * this.hrs * 0.0416 : 0;
      const act = l.online ? att * this.hrs * 0.0416 * 0.98 : 0;
      return { date: this.when(l, -off), att: att + ' / ' + l.n, est: usd(est), act: usd(act), actV: act };
    });
    const lastAct = history[1].act;
    const upcoming = [0, 7].map((off) => ({
      date: this.when(l, off),
      where: l.online ? 'Cloud · us-east-1' : l.room,
      status: l.online ? (days + off === 0 ? 'Prewarm at ' + this.hh(l.sh - 1).replace(':00', ':50') : 'Scheduled · ' + l.n + ' machines') : (l.n + ' lab PCs reserved'),
      fg: l.online && days + off === 0 ? '#0B5CAD' : '#111111'
    }));
    const left = 72 + s.extra;
    const conn = Math.round(l.n * 0.8);
    const tabs = [['upcoming', 'Upcoming'], ['live', 'Live now'], ['history', 'History']].map(([v, label]) => ({
      label, sel: String(s.tab === v), bg: s.tab === v ? '#FFFFFF' : 'transparent', fg: s.tab === v ? '#111111' : '#555555',
      shadow: s.tab === v ? '0 1px 3px rgba(0,0,0,.12)' : 'none', dot: v === 'live' ? 'inline-block' : 'none', pick: () => this.setState({ tab: v })
    }));
    const isOpen = s.open >= 0;
    const layer = (on) => ({
      Hidden: String(!on), Pos: on ? 'relative' : 'absolute', Op: on ? '1' : '0',
      Shift: on ? 'none' : 'translateY(12px)', Pointer: on ? 'inherit' : 'none', Vis: on ? 'inherit' : 'hidden',
      Delay: on ? '160ms' : '0ms', VisDelay: on ? '0s' : '360ms'
    });
    const L1 = layer(!isOpen), L2 = layer(isOpen);
    const out = {};
    for (const k of Object.keys(L1)) { out['list' + k] = L1[k]; out['det' + k] = L2[k]; }

    return {
      showChrome: !this.props.embedded,
      goBuild: this.navTo('build'), goSchedule: this.navTo('schedule'), goList: this.navTo('list'), goDocs: this.navTo('docs'),
      ...out,
      filter: s.filter,
      onFilter: (e) => this.setState({ filter: e.target.value }),
      typeChips: [chip('all', 'All types'), chip('online', 'Online'), chip('onsite', 'On-site')],
      groups,
      empty: groups.length === 0,
      close: () => this.setState({ open: -1 }),
      d: {
        name: l.name, type: l.online ? 'Online' : 'On-site', course: this.courses[l.course], date: this.when(l),
        where: l.online ? 'Cloud' : l.room,
        tagBg: l.online ? '#E0F0FF' : '#E8EEF7', tagFg: l.online ? '#0B5CAD' : '#1F4E8C',
        showCloud: l.online ? 'block' : 'none', showPc: l.online ? 'none' : 'block',
        image: l.tpl.image, ports: l.tpl.ports, plan: l.tpl.plan, scanned: l.tpl.scanned,
        nextTitle: days === 0 ? 'Today, starts ' + this.hh(l.sh) : 'Next class in ' + days + ' days',
        nextSub: l.online ? (days === 0 ? l.n + ' cloud machines warm up 10 minutes before class.' : l.n + ' cloud machines will warm up 10 minutes before class.') : l.room + ' — lab PCs load this template at ' + this.hh(l.sh - 1).replace(':00', ':50') + '.',
        upcoming, history, endTime: this.hh(l.sh + 2 + Math.floor(s.extra / 60)).replace(':00', ':' + String(s.extra % 60).padStart(2, '0')),
        allocated: String(l.n), notSigned: String(l.online ? 3 : 0),
        schedText: this.fmtDay(l.day).slice(0, 3) + ' ' + this.hh(l.sh) + '\u2013' + this.hh(l.sh + 2) + ' on ' + this.fmtDay(l.day).slice(4) + (l.online ? '. Machines start 10 min early and stop at ' + this.hh(l.sh + 2) + '.' : ' in ' + l.room + '.'),
        histNote: l.online ? 'Actual cost only counts machines that students used, so it is usually a little below the estimate.' : 'On-site classes run on lab room PCs, so there is no AWS cost.'
      },
      priceKind: s.priceKind, rate: s.rate, students: s.students,
      onPriceKind: (e) => this.setState({ priceKind: e.target.value, rate: e.target.value === 'spot' ? '0.0160' : '0.0416' }),
      onRate: (e) => this.setState({ rate: e.target.value }),
      onStudents: (e) => this.setState({ students: e.target.value }),
      machineHours: l.online ? (Math.round(mh * 10) / 10) + ' h' : '0 h',
      perClass: l.online ? usd(mh * rate) : '$0.00',
      thirdLabel: l.online ? 'Last class (actual)' : 'If run online',
      thirdVal: l.online ? lastAct : usd(mh * rate),
      costNote: l.online
        ? n + ' students × ' + (Math.round(this.hrs * 100) / 100) + ' h (2 h class + 10 min prewarm) × $' + rate + ' per hour. Estimate only: compute in us-east-1, Linux, excluding storage and data transfer.'
        : 'This lab runs on ' + l.room + ' PCs, so it has no AWS cost. "If run online" shows what the same class would cost in the cloud (' + n + ' students × ' + (Math.round(this.hrs * 100) / 100) + ' h × $' + rate + ').',
      tabs,
      showUpcoming: s.tab === 'upcoming' ? 'flex' : 'none',
      showLive: s.tab === 'live' ? 'flex' : 'none',
      showHistory: s.tab === 'history' ? 'flex' : 'none',
      live: {
        conn: conn + ' / ' + l.n, connPct: Math.round(conn / l.n * 100) + '%',
        machLabel: l.online ? 'Cloud machines running' : 'Lab PCs online', mach: l.n + ' / ' + l.n,
        left: String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0') + ' h',
        spent: l.online ? usd(l.n * (60 / 60) * rate) : '$0.00'
      },
      extend: () => this.setState({ extra: s.extra + 30 })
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
                  <a href="#lab-list" aria-current="page" style={{ fontSize: "14px", fontWeight: "500", color: "#0A6CC2", padding: "6px 0" }}>
                    Lab list
                  </a>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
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
          <main id="lab-list" style={{ flex: "999 1 560px", minWidth: "0", display: "flex", flexDirection: "column" }}>
            <section style={{ padding: "36px 40px 56px", maxWidth: "1040px", position: "relative", overflow: "clip" }}>
              <div style={{ display: "grid" }}>
                <div aria-hidden={v.listHidden} style={{ gridArea: "1 / 1", position: `${v.listPos}`, inset: "0 0 auto 0", display: "flex", flexDirection: "column", gap: "28px", opacity: `${v.listOp}`, transform: `${v.listShift}`, pointerEvents: `${v.listPointer}`, visibility: `${v.listVis}`, transition: `opacity 360ms ease ${v.listDelay}, transform 480ms cubic-bezier(0.65, 0, 0.35, 1) ${v.listDelay}, visibility 0s linear ${v.listVisDelay}` }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: "16px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <h1 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                        Lab list
                      </h1>
                      <p style={{ margin: "0", fontSize: "17px" }}>
                        Every lab booked for your courses, grouped by course
                      </p>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label htmlFor="course-filter" style={{ fontSize: "13px", fontWeight: "600" }}>
                        Filter by course
                      </label>
                      <select id="course-filter" value={v.filter} onChange={v.onFilter} style={{ height: "42px", minWidth: "240px", boxSizing: "border-box", border: "1px solid #111111", borderRadius: "6px", padding: "0 12px", font: "inherit", fontSize: "15px", background: "#FFFFFF" }}>
                        <option value="all">
                          All courses
                        </option>
                        <option value="CS261">
                          CS261 · Software Engineering
                        </option>
                        <option value="CS251">
                          CS251 · Database Systems
                        </option>
                        <option value="CS223">
                          CS223 · Programming
                        </option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {(v.typeChips || []).map((tc, i0) => (
                      <React.Fragment key={i0}>
                        <button type="button" className="vl-chip" onClick={tc.pick} aria-pressed={tc.pressed} style={{ minHeight: "36px", padding: "0 14px", borderRadius: "18px", border: `1px solid ${tc.border}`, background: `${tc.bg}`, color: `${tc.fg}`, cursor: "pointer", font: "inherit", fontSize: "14px", fontWeight: "600" }}>
                          {tc.label}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                  {(v.groups || []).map((g, i0) => (
                    <React.Fragment key={i0}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                        <h2 style={{ margin: "0", fontSize: "24px", fontWeight: "600" }}>
                          {g.title}
                        </h2>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "18px" }}>
                          {(g.labs || []).map((lb, i1) => (
                            <React.Fragment key={i1}>
                              <article className="vl-card" tabIndex="0" role="button" aria-label={lb.aria} onClick={lb.open} onKeyDown={lb.key} style={{ border: "1px solid #BDBDBD", borderRadius: "6px", padding: "18px 18px 16px", display: "flex", flexDirection: "column", gap: "14px", background: "#FFFFFF", minHeight: "150px", boxSizing: "border-box" }}>
                                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: "0" }}>
                                    <h3 style={{ margin: "0", fontSize: "18px", fontWeight: "600", lineHeight: "1.3" }}>
                                      {lb.name}
                                    </h3>
                                    <span style={{ alignSelf: "flex-start", fontSize: "12px", fontWeight: "700", padding: "2px 8px", borderRadius: "10px", background: `${lb.tagBg}`, color: `${lb.tagFg}` }}>
                                      {lb.type}
                                    </span>
                                  </div>
                                  <img src="/images/icon-cloud.png" alt="Runs in the cloud" style={{ display: `${lb.showCloud}`, width: "46px", height: "32px", objectFit: "contain", flex: "none" }} />
                                  <img src="/images/icon-pc.png" alt="Runs on lab room machines" style={{ display: `${lb.showPc}`, width: "46px", height: "32px", objectFit: "contain", flex: "none" }} />
                                </div>
                                <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", fontSize: "14px" }}>
                                  <dt style={{ color: "#555" }}>
                                    Students
                                  </dt>
                                  <dd style={{ margin: "0" }}>
                                    {lb.students}
                                  </dd>
                                  <dt style={{ color: "#555" }}>
                                    Room
                                  </dt>
                                  <dd style={{ margin: "0" }}>
                                    {lb.room}
                                  </dd>
                                  <dt style={{ color: "#555" }}>
                                    Cost per class
                                  </dt>
                                  <dd style={{ margin: "0", fontWeight: "600" }}>
                                    {lb.cost}
                                  </dd>
                                  <dt style={{ color: "#555" }}>
                                    Date
                                  </dt>
                                  <dd style={{ margin: "0" }}>
                                    {lb.date}
                                  </dd>
                                </dl>
                              </article>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    </React.Fragment>
                  ))}
                  {v.empty ? (
                    <>
                      <p style={{ margin: "0", padding: "24px", border: "1px dashed #BDBDBD", borderRadius: "6px", textAlign: "center", color: "#555" }}>
                        No labs match this filter.
                      </p>
                    </>
                  ) : null}
                </div>
                <div aria-hidden={v.detHidden} style={{ gridArea: "1 / 1", position: `${v.detPos}`, inset: "0 0 auto 0", display: "flex", flexDirection: "column", gap: "24px", opacity: `${v.detOp}`, transform: `${v.detShift}`, pointerEvents: `${v.detPointer}`, visibility: `${v.detVis}`, transition: `opacity 360ms ease ${v.detDelay}, transform 480ms cubic-bezier(0.65, 0, 0.35, 1) ${v.detDelay}, visibility 0s linear ${v.detVisDelay}` }}>
                  <button type="button" className="vl-back" onClick={v.close} style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "6px", minHeight: "36px", padding: "0 12px 0 6px", border: "0", borderRadius: "6px", background: "transparent", font: "inherit", fontSize: "14px", fontWeight: "600", color: "#111", cursor: "pointer" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M15 6l-6 6 6 6"></path>
                    </svg>
                    Lab list
                  </button>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: "16px" }}>
                    <div style={{ display: "flex", gap: "16px", alignItems: "flex-start", minWidth: "0" }}>
                      <img src="/images/icon-cloud.png" alt="Runs in the cloud" style={{ display: `${v.d.showCloud}`, width: "64px", height: "48px", objectFit: "contain", flex: "none", marginTop: "2px" }} />
                      <img src="/images/icon-pc.png" alt="Runs on lab room machines" style={{ display: `${v.d.showPc}`, width: "64px", height: "48px", objectFit: "contain", flex: "none", marginTop: "2px" }} />
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: "0" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                          <h1 style={{ margin: "0", fontSize: "26px", fontWeight: "600" }}>
                            {v.d.name}
                          </h1>
                          <span style={{ fontSize: "12px", fontWeight: "700", padding: "2px 8px", borderRadius: "10px", background: `${v.d.tagBg}`, color: `${v.d.tagFg}` }}>
                            {v.d.type}
                          </span>
                        </div>
                        <p style={{ margin: "0", fontSize: "16px", color: "#333" }}>
                          {v.d.course} · {v.d.date} · {v.d.where}
                        </p>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                      <button type="button" className="vl-ghost" style={{ minHeight: "38px", padding: "0 14px", border: "1px solid #C8C8C8", borderRadius: "6px", background: "#FFFFFF", font: "inherit", fontSize: "14px", fontWeight: "600", cursor: "pointer" }}>
                        Edit
                      </button>
                      <button type="button" className="vl-ghost" style={{ minHeight: "38px", padding: "0 14px", border: "1px solid #C8C8C8", borderRadius: "6px", background: "#FFFFFF", font: "inherit", fontSize: "14px", fontWeight: "600", cursor: "pointer" }}>
                        Duplicate
                      </button>
                      <button type="button" className="vl-ghost" style={{ minHeight: "38px", padding: "0 14px", border: "1px solid #E3B4B4", borderRadius: "6px", background: "#FFFFFF", color: "#B42318", font: "inherit", fontSize: "14px", fontWeight: "600", cursor: "pointer" }}>
                        Cancel lab
                      </button>
                    </div>
                  </div>
                  <div style={{ border: "1px solid #BDBDBD", borderRadius: "6px", padding: "20px 22px", display: "flex", flexDirection: "column", gap: "14px" }}>
                    <h2 style={{ margin: "0", fontSize: "18px", fontWeight: "700" }}>
                      Cost and pricing
                    </h2>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "stretch" }}>
                      <img src="/images/calculator.jpg" alt="" style={{ width: "110px", height: "124px", objectFit: "contain", flex: "none", alignSelf: "center" }} />
                      <div style={{ flex: "1 1 420px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px 20px", alignItems: "flex-end" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            <label htmlFor="d-type" style={{ fontSize: "13px", fontWeight: "600" }}>
                              Pricing
                            </label>
                            <select id="d-type" value={v.priceKind} onChange={v.onPriceKind} style={{ height: "40px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#FFFFFF", color: "#111", cursor: "pointer" }}>
                              <option value="ondemand">
                                On-Demand · t3.medium
                              </option>
                              <option value="spot">
                                Spot · t3.medium
                              </option>
                            </select>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            <label htmlFor="d-rate" style={{ fontSize: "13px", fontWeight: "600" }}>
                              USD per machine-hour
                            </label>
                            <input id="d-rate" type="number" step="0.0001" min="0" value={v.rate} onChange={v.onRate} style={{ height: "40px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#FFFFFF", color: "#111", width: "130px" }} />
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            <label htmlFor="d-students" style={{ fontSize: "13px", fontWeight: "600" }}>
                              Students
                            </label>
                            <input id="d-students" type="number" step="1" min="0" value={v.students} onChange={v.onStudents} style={{ height: "40px", boxSizing: "border-box", border: "1px solid #C8C8C8", borderRadius: "4px", padding: "0 10px", font: "inherit", fontSize: "14px", background: "#FFFFFF", color: "#111", width: "90px" }} />
                          </div>
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px" }}>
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
                          <div style={{ background: "#F4F4F5", borderRadius: "6px", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "4px" }}>
                            <span style={{ fontSize: "12px", color: "#555" }}>
                              {v.thirdLabel}
                            </span>
                            <span style={{ fontSize: "20px", fontWeight: "700" }}>
                              {v.thirdVal}
                            </span>
                          </div>
                        </div>
                        <span style={{ fontSize: "13px", lineHeight: "1.5", color: "#555" }}>
                          {v.costNote}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                    <h2 style={{ margin: "0", fontSize: "18px", fontWeight: "700" }}>
                      Overview
                    </h2>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "18px" }}>
                      <div className="vl-ov" style={{ border: "1px solid #DDDDDD", borderRadius: "6px", background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,.06)", display: "flex", flexDirection: "column" }}>
                        <div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "14px", flex: "1" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0A6CC2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M9 3h6"></path>
                              <path d="M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"></path>
                              <path d="M7 15h10"></path>
                            </svg>
                            <h3 style={{ margin: "0", fontSize: "17px", fontWeight: "600" }}>
                              Template
                            </h3>
                          </div>
                          <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", fontSize: "13px" }}>
                            <dt style={{ color: "#333" }}>
                              Image
                            </dt>
                            <dd style={{ margin: "0", fontWeight: "600" }}>
                              {v.d.image}
                            </dd>
                            <dt style={{ color: "#333" }}>
                              Last scanned
                            </dt>
                            <dd style={{ margin: "0", fontWeight: "600" }}>
                              {v.d.scanned}
                            </dd>
                          </dl>
                        </div>
                        <a href="#" onClick={v.goBuild} className="vl-ovlink" style={{ borderTop: "1px solid #EEEEEE", padding: "12px 20px", fontSize: "13px", fontWeight: "500", color: "#0A6CC2", display: "flex", alignItems: "center", gap: "4px" }}>
                          Manage template
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0A6CC2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M9 6l6 6-6 6"></path>
                          </svg>
                        </a>
                      </div>
                      <div className="vl-ov" style={{ border: "1px solid #DDDDDD", borderRadius: "6px", background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,.06)", display: "flex", flexDirection: "column" }}>
                        <div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "14px", flex: "1" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0A6CC2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <circle cx="9" cy="8" r="3.2"></circle>
                              <path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"></path>
                              <circle cx="17" cy="9" r="2.4"></circle>
                              <path d="M16 14.2c2.3.2 3.9 1.8 4.5 4.3"></path>
                            </svg>
                            <h3 style={{ margin: "0", fontSize: "17px", fontWeight: "600" }}>
                              Users
                            </h3>
                          </div>
                          <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", fontSize: "13px" }}>
                            <dt style={{ color: "#333" }}>
                              Allocated students
                            </dt>
                            <dd style={{ margin: "0", fontWeight: "600" }}>
                              {v.d.allocated}
                            </dd>
                            <dt style={{ color: "#333" }}>
                              Not signed in yet
                            </dt>
                            <dd style={{ margin: "0", fontWeight: "600" }}>
                              {v.d.notSigned}
                            </dd>
                          </dl>
                        </div>
                        <a href="#" className="vl-ovlink" style={{ borderTop: "1px solid #EEEEEE", padding: "12px 20px", fontSize: "13px", fontWeight: "500", color: "#0A6CC2", display: "flex", alignItems: "center", gap: "4px" }}>
                          Invite and manage users
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0A6CC2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M9 6l6 6-6 6"></path>
                          </svg>
                        </a>
                      </div>
                      <div className="vl-ov" style={{ border: "1px solid #DDDDDD", borderRadius: "6px", background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,.06)", display: "flex", flexDirection: "column" }}>
                        <div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "14px", flex: "1" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0A6CC2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <rect x="3.5" y="5" width="17" height="15.5" rx="2"></rect>
                              <path d="M3.5 10h17"></path>
                              <path d="M8 3v4"></path>
                              <path d="M16 3v4"></path>
                              <circle cx="16" cy="16" r="3" fill="#FFFFFF"></circle>
                              <path d="M16 14.8v1.4l1 .7"></path>
                            </svg>
                            <h3 style={{ margin: "0", fontSize: "17px", fontWeight: "600" }}>
                              Schedules
                            </h3>
                          </div>
                          <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", fontSize: "13px" }}>
                            <dt style={{ color: "#333", gridColumn: "1 / -1" }}>
                              {v.d.schedText}
                            </dt>
                          </dl>
                        </div>
                        <a href="#" onClick={v.goSchedule} className="vl-ovlink" style={{ borderTop: "1px solid #EEEEEE", padding: "12px 20px", fontSize: "13px", fontWeight: "500", color: "#0A6CC2", display: "flex", alignItems: "center", gap: "4px" }}>
                          Set lab schedules
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0A6CC2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M9 6l6 6-6 6"></path>
                          </svg>
                        </a>
                      </div>
                    </div>
                  </div>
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

export default LabListPage;
