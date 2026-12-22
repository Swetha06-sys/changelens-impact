import React, { useCallback, useEffect, useState } from "react";
import { invoke, router } from "@forge/bridge";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  GitPullRequest,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export function DemoSeeder({
  siteOrigin = "",
  onClose = undefined,
  onOpenEpicReport = undefined,
}) {
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState("");
  const [target, setTarget] = useState(null);
  const [projectId, setProjectId] = useState("");
  const [spaceId, setSpaceId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [linkTypeId, setLinkTypeId] = useState("");
  const [selectedCodes, setSelectedCodes] = useState(["T1", "T2", "T3", "T4"]);
  const [allowDuplicate, setAllowDuplicate] = useState(true);
  const [showWizardInfo, setShowWizardInfo] = useState(false);
  const [outcome, setOutcome] = useState(null);

  const loadPlan = useCallback(async (requestedProjectId = "") => {
    setLoading(true);
    setError("");
    try {
      const data = /** @type {any} */ (
        await invoke("seedPlan", { projectId: requestedProjectId })
      );
      setTarget(data);
      setProjectId(data.selectedProjectId || data.projects[0]?.id || "");
      setSpaceId((prev) => prev || data.spaces[0]?.id || "");
      const preferredType =
        data.types.find((t) => /task|story|change/i.test(t.name)) ||
        data.types[0];
      setTypeId(preferredType?.id || "");
      const preferredLink =
        data.links.find((l) => /relat/i.test(l.name)) || data.links[0];
      setLinkTypeId(preferredLink?.id || "");
    } catch (e) {
      setError(
        e?.message ||
          "Could not load Jira projects and Confluence spaces. Ensure user consent is granted.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlan();
  }, [loadPlan]);

  function openPath(e, path) {
    e.preventDefault();
    router.open(path).catch(() => {});
  }

  function toggleScenario(code) {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function handleSeed(e) {
    e.preventDefault();
    if (!selectedCodes.length) {
      setError("Select at least one demo scenario below.");
      return;
    }
    setSeeding(true);
    setError("");
    setOutcome(null);
    try {
      const res = /** @type {any} */ (
        await invoke("seedRun", {
          projectId,
          spaceId,
          typeId,
          linkTypeId,
          scenarios: selectedCodes,
          allowDuplicate,
          confirm: true,
        })
      );
      setOutcome(res);
      await loadPlan(projectId);
    } catch (err) {
      setError(err?.message || "Seeding failed.");
    } finally {
      setSeeding(false);
    }
  }

  const catalog = target?.scenarios || [];

  return (
    <main className="cl-panel cl-rv">
      <header className="cl-rv-header">
        <div className="cl-rv-title">
          <div className="cl-eyebrow-row">
            <span className="cl-brand-chip">
              <Sparkles size={13} aria-hidden="true" />
              ImpactTrail
            </span>
          </div>
          <h1>Demo setup.</h1>
        </div>
        <div className="cl-rv-header-actions">
          <button
            type="button"
            disabled={loading || seeding}
            onClick={() => loadPlan(projectId)}
            className="cl-btn cl-btn-primary"
          >
            {loading ? (
              <Loader2 size={16} className="cl-spin" />
            ) : (
              <RefreshCw size={16} />
            )}
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowWizardInfo((v) => !v)}
            aria-expanded={showWizardInfo}
            className="cl-btn cl-btn-ghost"
          >
            <Info size={15} aria-hidden="true" />
            <span>Demo tips</span>
          </button>
          {onOpenEpicReport && (
            <button
              type="button"
              onClick={onOpenEpicReport}
              className="cl-btn cl-btn-ghost"
            >
              <span>Epic reports</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="cl-btn cl-btn-ghost"
            >
              Back to panel
            </button>
          )}
        </div>
      </header>

      <section className="cl-surface cl-rv-start" aria-label="About demo setup">
        <h2>Create fictional demo items to try ImpactTrail</h2>
        <p>
          Each scenario creates linked Jira issues and Confluence pages, all
          labelled <code>changelens-demo-seed</code>. Nothing is created until
          you click Confirm &amp; Create, and nothing existing is changed or
          deleted.
        </p>
      </section>

      {showWizardInfo && (
        <section className="cl-surface cl-guide-drawer">
          <span className="cl-kicker">DEMO RECORDING TIP</span>
          <h2>Which scenarios are best for a 3-minute hackathon video?</h2>
          <p className="cl-coverage-meta" style={{ marginTop: "0.4rem" }}>
            Start with <b>Demo 1 (USB-C Charging Port, 15W → 65W)</b> because
            anyone immediately understands why testing a 65W charger with an old
            15W test plan is risky! Then show <b>Demo A (Battery Sensor)</b> for
            all 3 rules at once, assign the missing owner live, re-analyze, and
            close with <b>Demo B (Cabin Sensor)</b> showing 0 findings.
          </p>
        </section>
      )}

      {error && (
        <div className="cl-gap-alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {outcome && (
        <section className="cl-surface">
          <div className="cl-section-header">
            <div>
              <span className="cl-kicker">READY TO TEST IN JIRA</span>
              <h2>
                {outcome.ok
                  ? `Created ${outcome.rootList?.length || 0} demo scenario(s) (${outcome.created?.length || 0} real items)!`
                  : "Partial demo creation"}
              </h2>
            </div>
            <span
              className={`cl-badge ${outcome.ok ? "cl-badge-ok" : "cl-badge-warn"}`}
            >
              {outcome.created?.length || 0} artifacts created
            </span>
          </div>

          {outcome.repair && (
            <div className="cl-gap-alert" style={{ marginBottom: "0.85rem" }}>
              <AlertTriangle size={15} />
              <span>{outcome.repair}</span>
            </div>
          )}

          {outcome.rootList?.length > 0 && (
            <p className="cl-coverage-meta">
              AI assistant is ready on these items. Open one and click the
              ImpactTrail button next to Create (or ••• → ImpactTrail Impact
              Review), click Analyze impact, expand a finding, click Ask AI,
              then Explain this finding. AI runs only on these demo items;
              rule-based findings work without it.
            </p>
          )}

          {outcome.rootList?.length > 0 && (
            <div className="cl-launch-grid">
              {outcome.rootList.map((r) => (
                <div key={r.code} className="cl-launch-card">
                  <span className="cl-kicker">CHANGE · {r.key}</span>
                  <strong>{r.title}</strong>
                  <p>{r.expected}</p>
                  <a
                    href={siteOrigin + r.path}
                    onClick={(e) => openPath(e, r.path)}
                    className="cl-btn cl-btn-primary"
                  >
                    <span>Open {r.key} in Jira</span>
                    <ArrowRight size={14} />
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {target && target.projects.length > 0 && target.spaces.length > 0 && (
        <form onSubmit={handleSeed} className="cl-surface cl-form">
          <div className="cl-form-header">
            <div>
              <span className="cl-kicker">STEP 1 · DESTINATION</span>
              <h2>Choose Jira Project &amp; Confluence Space</h2>
            </div>
            <span className="cl-badge cl-badge-info">
              {selectedCodes.length * 4} items in dry-run plan
            </span>
          </div>

          <div className="cl-form-grid">
            <label>
              <span>Target Jira Project</span>
              <select
                required
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  loadPlan(e.target.value);
                }}
              >
                {target.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.key})
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Target Confluence Space</span>
              <select
                required
                value={spaceId}
                onChange={(e) => setSpaceId(e.target.value)}
              >
                {target.spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.key})
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Jira Issue Type</span>
              <select
                required
                value={typeId}
                onChange={(e) => setTypeId(e.target.value)}
              >
                {target.types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Jira Issue Link Type</span>
              <select
                required
                value={linkTypeId}
                onChange={(e) => setLinkTypeId(e.target.value)}
              >
                {target.links.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.outward ? `${l.name} · ${l.outward}` : l.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="cl-preset-bar">
            <span className="cl-kicker">STEP 2 · PICK SCENARIOS TO CREATE</span>
            <div className="cl-preset-btns">
              {onOpenEpicReport && (
                <button
                  type="button"
                  onClick={onOpenEpicReport}
                  className="cl-btn cl-btn-primary"
                  style={{ background: "#0f766e" }}
                >
                  Epic reports and demo Epics →
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedCodes(["T1", "T2", "T3", "T4"])}
                className="cl-btn cl-btn-primary"
              >
                Technical Engineering Pack (4 deep-tech demos)
              </button>
              <button
                type="button"
                onClick={() => setSelectedCodes(["S1", "S2"])}
                className="cl-btn cl-btn-ghost"
              >
                Simple Starter Pack
              </button>
              <button
                type="button"
                onClick={() => setSelectedCodes(["A", "B"])}
                className="cl-btn cl-btn-ghost"
              >
                Classic Pair (A &amp; B)
              </button>
              <button
                type="button"
                onClick={() => setSelectedCodes(catalog.map((s) => s.code))}
                className="cl-btn cl-btn-ghost"
              >
                Select All {catalog.length}
              </button>
            </div>
          </div>

          <div className="cl-scenario-grid">
            {catalog.map((s) => {
              const checked = selectedCodes.includes(s.code);
              return (
                <div
                  key={s.code}
                  className={`cl-scenario-card ${checked ? "is-selected" : ""}`}
                >
                  <label className="cl-scenario-check">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleScenario(s.code)}
                    />
                    <div className="cl-scenario-body">
                      <span className="cl-rule-tag">{s.badge}</span>
                      <h3>{s.title}</h3>
                      <p className="cl-scenario-pitch">
                        <strong>How to explain:</strong> {s.pitch}
                      </p>
                      <div className="cl-scenario-expected">
                        <CheckCircle2 size={14} />
                        <span>
                          <strong>Expected result:</strong> {s.expected}
                        </span>
                      </div>
                    </div>
                  </label>

                  <details className="cl-why-disclosure">
                    <summary>
                      <Info size={13} />
                      <span>Preview 4 artifacts to be created</span>
                    </summary>
                    <ul className="cl-mini-plan">
                      {s.items.map((it, idx) => (
                        <li key={idx}>
                          {it.kind.includes("Confluence") ? (
                            <FileText size={13} />
                          ) : (
                            <GitPullRequest size={13} />
                          )}
                          <div>
                            <b>{it.title}</b>
                            <span>{it.detail}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              );
            })}
          </div>

          {target.existing.length > 0 && (
            <label className="cl-dup-confirm">
              <input
                type="checkbox"
                checked={allowDuplicate}
                onChange={(e) => setAllowDuplicate(e.target.checked)}
              />
              <span>
                Allow creating new scenarios alongside the{" "}
                {target.existing.length} existing demo issue(s) already in this
                project
              </span>
            </label>
          )}

          <div className="cl-form-actions">
            <button
              type="submit"
              disabled={
                seeding ||
                selectedCodes.length === 0 ||
                (target.existing.length > 0 && !allowDuplicate)
              }
              className="cl-btn cl-btn-primary"
            >
              {seeding ? (
                <Loader2 size={15} className="cl-spin" />
              ) : (
                <CheckCircle2 size={15} />
              )}
              <span>
                {seeding
                  ? "Creating Confluence pages & Jira issues…"
                  : `Confirm & Create ${selectedCodes.length} Selected Scenario(s)`}
              </span>
            </button>
          </div>
        </form>
      )}

      <footer className="cl-footer">
        <ShieldCheck size={15} />
        <span>
          Never overwrites or deletes existing content. Creates only fictional
          demo records labeled <code>changelens-demo-seed</code> using your own
          Jira &amp; Confluence permissions.
        </span>
      </footer>
    </main>
  );
}
