// Generated from design-reference/App.dc.html by dc2react.py — edit freely.
import React from 'react';
import BuildingLabPage from './BuildingLabPage.jsx';
import DocsPage from './DocsPage.jsx';
import LabListPage from './LabListPage.jsx';
import SchedulePage from './SchedulePage.jsx';
import '../styles/LecturerApp.css';

class LecturerApp extends React.Component {
  constructor(props) {
    super(props);
    this.state = { page: 'build' };
    this.go = (k) => {
      this.setState({ page: k });
      try { window.scrollTo(0, 0); } catch (e) {}
    };
  }
  renderVals() {
    const p = this.state.page;
    const item = (k, label) => ({
      label, current: k === p ? 'page' : 'false', color: k === p ? '#0A6CC2' : '#111111',
      pick: () => { if (k) this.go(k); }
    });
    return {
      toggleSvc: () => this.setState({ svcClosed: !this.state.svcClosed }),
      toggleDoc: () => this.setState({ docClosed: !this.state.docClosed }),
      openSvc: String(!this.state.svcClosed), openDoc: String(!this.state.docClosed),
      showSvc: this.state.svcClosed ? 'none' : 'flex', showDoc: this.state.docClosed ? 'none' : 'flex',
      caretSvc: this.state.svcClosed ? 'rotate(-90deg)' : 'none', caretDoc: this.state.docClosed ? 'rotate(-90deg)' : 'none',
      go: this.go,
      serviceNav: [item('build', 'Building Lab'), item('list', 'Lab list'), item('schedule', 'Schedule Lab'), item(null, 'Courses management'), item(null, 'Market place')],
      docNav: [item('docs', 'Building Docs')],
      showBuild: p === 'build' ? 'flex' : 'none',
      showList: p === 'list' ? 'flex' : 'none',
      showSchedule: p === 'schedule' ? 'flex' : 'none',
      showDocs: p === 'docs' ? 'flex' : 'none'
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
          <div style={{ flex: "1 1 240px", maxWidth: "100%", boxSizing: "border-box", background: "#FFFFFF", borderRight: "10px solid #DADADA" }}>
            <nav aria-label="Main" style={{ position: "sticky", top: "0", boxSizing: "border-box", padding: "28px 24px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <button type="button" className="vl-sec" onClick={v.toggleSvc} aria-expanded={v.openSvc} style={{ display: "flex", alignItems: "center", gap: "8px", border: "0", background: "transparent", padding: "6px 0", font: "inherit", fontSize: "14px", fontWeight: "700", color: "#111", cursor: "pointer", textAlign: "left" }}>
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: "none", transform: `${v.caretSvc}`, transition: "transform 180ms ease" }}>
                  <path d="M1 2.5h8L5 8z" fill="#111111"></path>
                </svg>
                Lab Service
              </button>
              <div style={{ display: `${v.showSvc}`, flexDirection: "column", gap: "6px", paddingLeft: "18px" }}>
                {(v.serviceNav || []).map((n, i0) => (
                  <React.Fragment key={i0}>
                    <button type="button" className="vl-nav" onClick={n.pick} aria-current={n.current} style={{ color: `${n.color}` }}>
                      {n.label}
                    </button>
                  </React.Fragment>
                ))}
              </div>
              <button type="button" className="vl-sec" onClick={v.toggleDoc} aria-expanded={v.openDoc} style={{ display: "flex", alignItems: "center", gap: "8px", border: "0", background: "transparent", padding: "6px 0", marginTop: "10px", font: "inherit", fontSize: "14px", fontWeight: "700", color: "#111", cursor: "pointer", textAlign: "left" }}>
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: "none", transform: `${v.caretDoc}`, transition: "transform 180ms ease" }}>
                  <path d="M1 2.5h8L5 8z" fill="#111111"></path>
                </svg>
                Document Guide
              </button>
              <div style={{ display: `${v.showDoc}`, flexDirection: "column", gap: "6px", paddingLeft: "18px" }}>
                {(v.docNav || []).map((n, i0) => (
                  <React.Fragment key={i0}>
                    <button type="button" className="vl-nav" onClick={n.pick} aria-current={n.current} style={{ color: `${n.color}` }}>
                      {n.label}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </nav>
          </div>
          <div style={{ flex: "999 1 560px", minWidth: "0", display: "flex", flexDirection: "column" }}>
            <div style={{ display: `${v.showBuild}`, flexDirection: "column" }}>
              <BuildingLabPage embedded={true} go={v.go} />
            </div>
            <div style={{ display: `${v.showList}`, flexDirection: "column" }}>
              <LabListPage embedded={true} go={v.go} />
            </div>
            <div style={{ display: `${v.showSchedule}`, flexDirection: "column" }}>
              <SchedulePage embedded={true} go={v.go} />
            </div>
            <div style={{ display: `${v.showDocs}`, flexDirection: "column" }}>
              <DocsPage embedded={true} go={v.go} />
            </div>
          </div>
        </div>
      </div>
      </>
    );
  }
}

export default LecturerApp;
