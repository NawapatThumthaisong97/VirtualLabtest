// Generated from design-reference/DocsPage.dc.html by dc2react.py — edit freely.
import React from 'react';
import '../styles/DocsPage.css';

class DocsPage extends React.Component {
  navTo(k) {
    return (e) => { if (this.props.go) { if (e && e.preventDefault) e.preventDefault(); this.props.go(k); } };
  }
  renderVals() {
    return { showChrome: !this.props.embedded,
      goBuild: this.navTo('build'), goSchedule: this.navTo('schedule'), goList: this.navTo('list'), goDocs: this.navTo('docs') };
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
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Schedule Lab
                  </a>
                  <a href="#" style={{ fontSize: "14px", fontWeight: "500", padding: "6px 0" }}>
                    Market place
                  </a>
                  <span style={{ fontSize: "14px", fontWeight: "700", padding: "6px 0", marginTop: "10px" }}>
                    Document Guide
                  </span>
                  <a href="#docs" aria-current="page" style={{ fontSize: "14px", fontWeight: "500", color: "#0A6CC2", padding: "6px 0" }}>
                    Building Docs
                  </a>
                </nav>
              </div>
            </>
          ) : null}
          <main id="docs" style={{ flex: "999 1 560px", minWidth: "0" }}>
            <article style={{ padding: "40px 48px 64px", maxWidth: "860px", display: "flex", flexDirection: "column", gap: "40px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                <img src="/images/logo-virtual-lab.jpg" alt="Virtual Lab Laboratory" style={{ width: "380px", maxWidth: "100%", height: "auto", aspectRatio: "3431 / 838" }} />
                <h1 style={{ margin: "0", fontSize: "28px", fontWeight: "600" }}>
                  Getting started with Virtual Lab
                </h1>
                <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.6", color: "#333" }}>
                  Virtual Lab turns your lab plan into a ready-to-use environment, books it for a class, and gives every student their own machine — in the cloud or on lab room PCs. Students just sign in and start working.
                </p>
              </div>
              <section style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                  How it works
                </h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
                  <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", padding: "16px 18px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                      1 · Build
                    </span>
                    <span style={{ fontSize: "15px", lineHeight: "1.5" }}>
                      Describe the lab you want. Virtual Lab prepares, scans and tests the image.
                    </span>
                  </div>
                  <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", padding: "16px 18px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                      2 · Schedule
                    </span>
                    <span style={{ fontSize: "15px", lineHeight: "1.5" }}>
                      Request a class time, online or in a lab room, and see the cost first.
                    </span>
                  </div>
                  <div style={{ border: "1px solid #DDDDDD", borderRadius: "6px", padding: "16px 18px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "700", color: "#555" }}>
                      3 · Run
                    </span>
                    <span style={{ fontSize: "15px", lineHeight: "1.5" }}>
                      Machines start 10 minutes before class and stop when the lab's time limit is up.
                    </span>
                  </div>
                </div>
              </section>
              <section style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                  Step 1 — Build a lab
                </h2>
                <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#333" }}>
                  Open{" "}
                  <a href="#" onClick={v.goBuild} className="vl-doclink">
                    Building Lab
                  </a>
                  , pick a subject and follow the five steps.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                    <img src="/images/step1-lab-plan.png" alt="" style={{ width: "56px", height: "56px", objectFit: "contain", flex: "none" }} />
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontSize: "16px", fontWeight: "600" }}>
                        Select Lab Plan
                      </span>
                      <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                        List what the lab needs: software, versions, sample data and ports.
                      </span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                    <img src="/images/step2-modified-image.png" alt="" style={{ width: "56px", height: "56px", objectFit: "contain", flex: "none" }} />
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontSize: "16px", fontWeight: "600" }}>
                        Modified Image
                      </span>
                      <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                        AI adjusts your image so it runs on Virtual Lab. Review it, then upload.
                      </span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                    <img src="/images/step3-validate-scan.png" alt="" style={{ width: "56px", height: "56px", objectFit: "contain", flex: "none" }} />
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontSize: "16px", fontWeight: "600" }}>
                        Validate & Scan
                      </span>
                      <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                        The image is checked for known vulnerabilities before anyone uses it.
                      </span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                    <img src="/images/step4-test-env.png" alt="" style={{ width: "56px", height: "56px", objectFit: "contain", flex: "none" }} />
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontSize: "16px", fontWeight: "600" }}>
                        Test your environment
                      </span>
                      <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                        Open the container ports and try the lab yourself, as a student would.
                      </span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                    <img src="/images/icon-scroll.jpg" alt="" style={{ width: "56px", height: "56px", objectFit: "contain", flex: "none" }} />
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontSize: "16px", fontWeight: "600" }}>
                        Add a lab sheet (optional)
                      </span>
                      <span style={{ fontSize: "15px", lineHeight: "1.5", color: "#333" }}>
                        Upload the PDF students follow. Skip it if the sheet is not ready.
                      </span>
                    </div>
                  </div>
                </div>
                <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.6", color: "#333", background: "#F4F4F5", borderRadius: "6px", padding: "12px 16px" }}>
                  Last, associate the lab with your course and press{" "}
                  <strong>
                    Finish
                  </strong>
                  .
                </p>
              </section>
              <section style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                  Step 2 — Schedule a class
                </h2>
                <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#333" }}>
                  Open{" "}
                  <a href="#" onClick={v.goSchedule} className="vl-doclink">
                    Schedule Lab
                  </a>
                  {" "}and press{" "}
                  <strong>
                    Book a lab session
                  </strong>
                  .
                </p>
                <ol style={{ margin: "0", paddingLeft: "22px", fontSize: "16px", lineHeight: "1.7" }}>
                  <li>
                    <strong>
                      Course & session
                    </strong>
                    {" "}— choose the course, the lab, and On-site or Online.
                  </li>
                  <li>
                    <strong>
                      Date & time
                    </strong>
                    {" "}— pick a lab room, press{" "}
                    <em>
                      Find available slot
                    </em>
                    , then choose a free green day and slot.
                  </li>
                  <li>
                    <strong>
                      AWS cost & send
                    </strong>
                    {" "}— check the cost per class and send the request. An admin approves it before the class is booked.
                  </li>
                </ol>
              </section>
              <section style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                  Step 3 — Manage your labs
                </h2>
                <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#333" }}>
                  <a href="#" onClick={v.goList} className="vl-doclink">
                    Lab list
                  </a>
                  {" "}shows every booked lab, grouped by course. Filter by course or type, and open a lab to see its cost, template, students and schedule.
                </p>
              </section>
              <section style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                  Online or On-site?
                </h2>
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
                          Runs on
                        </th>
                        <td style={{ padding: "10px 14px" }}>
                          Cloud machines (AWS)
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          Lab room PCs
                        </td>
                      </tr>
                      <tr style={{ borderTop: "1px solid #EEEEEE" }}>
                        <th scope="row" style={{ padding: "10px 14px", textAlign: "left", fontWeight: "600" }}>
                          Cost
                        </th>
                        <td style={{ padding: "10px 14px" }}>
                          Paid per machine-hour
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          No AWS cost
                        </td>
                      </tr>
                      <tr style={{ borderTop: "1px solid #EEEEEE" }}>
                        <th scope="row" style={{ padding: "10px 14px", textAlign: "left", fontWeight: "600" }}>
                          Good for
                        </th>
                        <td style={{ padding: "10px 14px" }}>
                          Students working from anywhere
                        </td>
                        <td style={{ padding: "10px 14px" }}>
                          Classes held in a lab room
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
              <section style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "600" }}>
                  How cost is estimated
                </h2>
                <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#333" }}>
                  Cost per class = students × (class hours + 10 min warm-up) × price per machine-hour.
                </p>
                <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.6", color: "#333", background: "#F4F4F5", borderRadius: "6px", padding: "12px 16px" }}>
                  Example: 35 students × 2 h 10 min × $0.1236 (m7i-flex.large, On-Demand) ≈{" "}
                  <strong>
                    $9.37
                  </strong>
                  . The price is set by the system and includes the 30 GB disk, but not data transfer.
                </p>
              </section>
            </article>
          </main>
        </div>
      </div>
      </>
    );
  }
}

export default DocsPage;
