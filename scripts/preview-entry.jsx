import React, { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  FlaskConical,
  GitPullRequest,
  Link2Off,
  Lock,
  RotateCcw,
  Server,
  Sparkles,
  Terminal,
  UserCheck,
  WifiOff,
  X,
} from "lucide-react";
import { ChangeLensPanel } from "../ui/ChangeLensPanel.jsx";
import { router, subscribePreviewEvents } from "./preview-bridge.js";

const base = new URL("./", location.href);
const currentScenario = location.pathname.startsWith("/B") ? "B" : "A";

function SimulationStudio() {
  const [snapshot, setSnapshot] = useState(null);
  const [traces, setTraces] = useState([]);
  const [inspected, setInspected] = useState(null);
  const [mutating, setMutating] = useState(false);

  const loadSnapshot = useCallback(async () => {
    const res = await fetch(new URL("api/state", base));
    if (res.ok) setSnapshot(await res.json());
  }, []);

  useEffect(() => {
    loadSnapshot();
    return subscribePreviewEvents((evt) => {
      if (evt.type === "inspect") {
        setInspected(evt.artifact);
      } else if (evt.type === "trace") {
        if (evt.snapshot) setSnapshot(evt.snapshot);
        setTraces((prev) => [
          {
            id: crypto.randomUUID(),
            time: new Date().toLocaleTimeString(),
            action: evt.action,
            ok: evt.ok,
            elapsedMs: evt.elapsedMs,
            events: evt.events,
          },
          ...prev.slice(0, 14),
        ]);
      }
    });
  }, [loadSnapshot]);

  async function mutateLab(command) {
    setMutating(true);
    try {
      const started = performance.now();
      const res = await fetch(new URL("api/mutate", base), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command }),
      });
      const data = await res.json();
      if (data.snapshot) setSnapshot(data.snapshot);
      setTraces((prev) => [
        {
          id: crypto.randomUUID(),
          time: new Date().toLocaleTimeString(),
          action: `lab:${command}`,
          ok: res.ok,
          elapsedMs: Math.max(1, Math.round(performance.now() - started)),
          events: [{ label: data.note || command, state: "Applied" }],
        },
        ...prev.slice(0, 14),
      ]);
    } finally {
      setMutating(false);
    }
  }

  return (
    <div className="sim-shell">
      <header className="sim-topbar">
        <div className="sim-topbar-inner">
          <div className="sim-brand">
            <div className="sim-logo">
              <Sparkles size={16} />
            </div>
            <div>
              <div className="sim-brand-row">
                <strong>ChangeLens Studio</strong>
                <span className="sim-zero-badge">
                  <WifiOff size={11} /> ZERO-COST LOCAL SANDBOX
                </span>
              </div>
              <span className="sim-brand-sub">
                In-browser Atlassian Forge + Jira + Confluence simulation
                runtime
              </span>
            </div>
          </div>

          <nav className="sim-scenarios" aria-label="Simulation scenarios">
            <a
              href="/A/"
              className={`sim-tab ${currentScenario === "A" ? "is-active" : ""}`}
              aria-current={currentScenario === "A" ? "page" : undefined}
            >
              <span className="sim-tab-dot warn" />
              <div>
                <strong>Scenario A · Battery Sensor</strong>
                <small>Rev A → B · 3 Review Gaps</small>
              </div>
            </a>
            <a
              href="/B/"
              className={`sim-tab ${currentScenario === "B" ? "is-active" : ""}`}
              aria-current={currentScenario === "B" ? "page" : undefined}
            >
              <span className="sim-tab-dot ok" />
              <div>
                <strong>Scenario B · Cabin Sensor</strong>
                <small>Rev B → C · All Aligned</small>
              </div>
            </a>
          </nav>
        </div>

        {snapshot && (
          <div className="sim-lab-toolbar">
            <span className="sim-lab-label">
              <FlaskConical size={14} /> LIVE WHAT-IF CONTROLS (click, then
              Re-analyze):
            </span>
            <div className="sim-lab-buttons">
              <button
                type="button"
                disabled={mutating}
                onClick={() => mutateLab("toggleOwner")}
                className={`sim-chip-btn ${snapshot.flags.validationAssigned ? "is-on" : ""}`}
              >
                <UserCheck size={13} />
                <span>
                  DEMO-2 Owner:{" "}
                  {snapshot.flags.validationAssigned
                    ? "Assigned (Marcus)"
                    : "Unassigned"}
                </span>
              </button>

              <button
                type="button"
                disabled={mutating}
                onClick={() => mutateLab("togglePlanRev")}
                className={`sim-chip-btn ${snapshot.flags.planSynced ? "is-on" : ""}`}
              >
                <FileText size={13} />
                <span>Test Plan Rev: {snapshot.flags.testPlanRevision}</span>
              </button>

              <button
                type="button"
                disabled={mutating}
                onClick={() => mutateLab("toggleDenyPage")}
                className={`sim-chip-btn ${snapshot.flags.denyPage11 ? "is-danger" : ""}`}
              >
                <Lock size={13} />
                <span>
                  Page 11 Access:{" "}
                  {snapshot.flags.denyPage11 ? "403 Restricted" : "200 Allowed"}
                </span>
              </button>

              <button
                type="button"
                disabled={mutating}
                onClick={() => mutateLab("toggleFailLink")}
                className={`sim-chip-btn ${snapshot.flags.failNextLink ? "is-danger" : ""}`}
              >
                <Link2Off size={13} />
                <span>
                  Jira Link API:{" "}
                  {snapshot.flags.failNextLink ? "Fail Next Link" : "Healthy"}
                </span>
              </button>

              <button
                type="button"
                disabled={mutating}
                onClick={() => mutateLab("reset")}
                className="sim-chip-btn is-reset"
              >
                <RotateCcw size={13} />
                <span>Reset Scenario</span>
              </button>
            </div>
          </div>
        )}
      </header>

      <div className="sim-workspace">
        <div className="sim-main-col">
          {snapshot && (
            <section
              className="sim-jira-card"
              aria-label="Simulated Jira issue"
            >
              <div className="sim-jira-topbar">
                <div className="sim-breadcrumbs">
                  <span>Jira Cloud (Simulated)</span>
                  <span>/</span>
                  <span>Automotive Hardware (DEMO)</span>
                  <span>/</span>
                  <code>{snapshot.root.key}</code>
                </div>
                <span className="sim-jira-status">IN ENGINEERING REVIEW</span>
              </div>

              <h2 className="sim-jira-title">{snapshot.root.summary}</h2>

              <div className="sim-contract-grid">
                <div className="sim-contract-tile">
                  <span className="sim-tile-label">TARGET COMPONENT</span>
                  <strong>{snapshot.root.component}</strong>
                </div>
                <div className="sim-contract-tile">
                  <span className="sim-tile-label">PROPOSED REVISION</span>
                  <div className="sim-rev-diff">
                    <span className="sim-rev-old">
                      Rev {snapshot.root.currentRev}
                    </span>
                    <ArrowRight size={14} />
                    <span className="sim-rev-new">
                      Rev {snapshot.root.proposedRev}
                    </span>
                  </div>
                </div>
                <div className="sim-contract-tile">
                  <span className="sim-tile-label">LINKED JIRA ISSUES</span>
                  <div className="sim-pill-list">
                    {snapshot.issues.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => router.open(`/browse/${item.key}`)}
                        className="sim-artifact-pill"
                      >
                        <GitPullRequest size={12} />
                        <span>{item.key}</span>
                        <ExternalLink size={11} />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sim-contract-tile">
                  <span className="sim-tile-label">
                    REFERENCED CONFLUENCE PAGES
                  </span>
                  <div className="sim-pill-list">
                    {snapshot.pages.map((pg) => (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() =>
                          router.open(
                            `/wiki/pages/viewpage.action?pageId=${pg.id}`,
                          )
                        }
                        className={`sim-artifact-pill ${pg.restricted ? "is-restricted" : ""}`}
                      >
                        {pg.restricted ? (
                          <Lock size={12} />
                        ) : (
                          <FileText size={12} />
                        )}
                        <span>Page {pg.id}</span>
                        <ExternalLink size={11} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          <div className="sim-forge-frame">
            <div className="sim-forge-chrome">
              <div className="sim-forge-dots">
                <span />
                <span />
                <span />
              </div>
              <span className="sim-forge-label">
                <Cpu size={13} /> ATLASSIAN FORGE CUSTOM UI · MODULE{" "}
                <code>jira:issuePanel</code> (changelens-panel)
              </span>
              <span className="sim-forge-auth">api.asUser() enforced</span>
            </div>
            <ChangeLensPanel onAfterMutation={loadSnapshot} />
          </div>
        </div>

        <aside
          className="sim-rail"
          aria-label="Connected systems and telemetry"
        >
          <section className="sim-rail-card">
            <div className="sim-rail-head">
              <div>
                <span className="cl-kicker">ARCHITECTURE &amp; ADAPTERS</span>
                <h3>Connected simulation nodes</h3>
              </div>
              <span className="sim-live-dot">LIVE</span>
            </div>

            <div className="sim-conn-list">
              <div className="sim-conn-item">
                <div className="sim-conn-icon jira">
                  <Server size={16} />
                </div>
                <div className="sim-conn-body">
                  <div className="sim-conn-row">
                    <strong>Jira Cloud REST v3</strong>
                    <span className="cl-badge cl-badge-ok">Simulated</span>
                  </div>
                  <p>
                    <code>api.asUser().requestJira</code> ·{" "}
                    {snapshot ? snapshot.totalIssues : 2} issues in memory ·
                    CREATE &amp; LINK scopes active
                  </p>
                </div>
              </div>

              <div className="sim-conn-item">
                <div className="sim-conn-icon confluence">
                  <FileText size={16} />
                </div>
                <div className="sim-conn-body">
                  <div className="sim-conn-row">
                    <strong>Confluence Cloud REST v2</strong>
                    <span
                      className={`cl-badge ${snapshot?.flags.denyPage11 ? "cl-badge-warn" : "cl-badge-ok"}`}
                    >
                      {snapshot?.flags.denyPage11
                        ? "Page 11: 403"
                        : "Simulated"}
                    </span>
                  </div>
                  <p>
                    <code>/wiki/api/v2/pages/:id</code> · ADF structured parser
                    (32 KB cap)
                  </p>
                </div>
              </div>

              <div className="sim-conn-item">
                <div className="sim-conn-icon kvs">
                  <Database size={16} />
                </div>
                <div className="sim-conn-body">
                  <div className="sim-conn-row">
                    <strong>Forge KVS Receipt Store</strong>
                    <span className="cl-badge cl-badge-info">
                      {snapshot ? snapshot.receiptCount : 0} receipts
                    </span>
                  </div>
                  <p>
                    <code>keyPolicy: FAIL_IF_EXISTS</code> · Atomic duplicate
                    follow-up guard
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="sim-rail-card sim-trace-card">
            <div className="sim-rail-head">
              <div>
                <span className="cl-kicker">BRIDGE &amp; ADAPTER STREAM</span>
                <h3>Live execution telemetry</h3>
              </div>
              <Terminal size={16} className="sim-muted-icon" />
            </div>

            {traces.length === 0 ? (
              <div className="sim-trace-empty">
                <Activity size={18} />
                <p>
                  No bridge invocations yet. Click <b>Analyze impact</b> or use
                  a What-If control above to watch live simulated API calls.
                </p>
              </div>
            ) : (
              <div className="sim-trace-list" id="events">
                {traces.map((tr) => (
                  <div key={tr.id} className="sim-trace-group">
                    <div className="sim-trace-top">
                      <code>invoke(&quot;{tr.action}&quot;)</code>
                      <div className="sim-trace-meta">
                        <span>{tr.elapsedMs}ms</span>
                        <span
                          className={`sim-trace-status ${tr.ok ? "ok" : "err"}`}
                        >
                          {tr.ok ? "200 OK" : "ERROR"}
                        </span>
                      </div>
                    </div>
                    <ol className="sim-trace-steps">
                      {tr.events.map((ev, idx) => (
                        <li key={idx}>
                          <span>{ev.label}</span>
                          <b
                            className={
                              ev.state === "Failed" ? "is-err" : "is-ok"
                            }
                          >
                            {ev.state}
                          </b>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {inspected && (
        <div
          className="sim-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Simulated source viewer"
          onClick={() => setInspected(null)}
        >
          <div className="sim-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sim-modal-head">
              <div>
                <span className="cl-kicker">
                  SIMULATED {inspected.kind.toUpperCase()} RECORD
                </span>
                <h3>{inspected.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspected(null)}
                className="cl-btn cl-btn-ghost"
              >
                <X size={16} />
                <span>Close</span>
              </button>
            </div>

            <div className="sim-modal-badges">
              <span className="cl-badge cl-badge-info">{inspected.path}</span>
              {inspected.assignee && (
                <span className="cl-badge cl-badge-neutral">
                  Assignee: {inspected.assignee}
                </span>
              )}
              {inspected.labels?.map((lb) => (
                <span key={lb} className="cl-badge cl-badge-ok">
                  #{lb}
                </span>
              ))}
              {inspected.status && (
                <span className="cl-badge cl-badge-ok">
                  Status: {inspected.status}
                </span>
              )}
            </div>

            <div className="sim-modal-doc">
              <span className="sim-doc-caption">
                EXTRACTED ADF DOCUMENT CONTENT
              </span>
              <pre>{inspected.body || "(No structured body content)"}</pre>
            </div>

            <div className="sim-modal-foot">
              <CheckCircle2 size={14} />
              <span>
                Served from local in-memory simulation fixture · Zero network
                calls to Atlassian Cloud
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  flushSync(() => {
    root.render(<SimulationStudio />);
  });
}
