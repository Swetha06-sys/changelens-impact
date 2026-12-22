import React, { useCallback, useEffect, useState } from "react";
import { invoke, router } from "@forge/bridge";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileSearch,
  FileText,
  FolderKanban,
  HelpCircle,
  Link2,
  Loader2,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { RULE_META } from "./rules.js";

function makeUuid() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const OUTCOME_TEXT = {
  linked: "Created and linked to this Epic.",
  unlinked: "Issue exists; link not confirmed.",
  manual: "Issue created; link it manually because the receipt was not saved.",
  unknown: "Outcome unknown or in progress. Check Jira before acting again.",
};

export function EpicReportPage({
  siteOrigin = "",
  initialProjectId = "",
  onOpenSetup = undefined,
}) {
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [report, setReport] = useState(null);
  const [projectId, setProjectId] = useState(initialProjectId);
  const [spaceId, setSpaceId] = useState("");
  const [selectedEpicCodes, setSelectedEpicCodes] = useState([
    "C1",
    "C2",
    "C3",
    "C4",
    "C5",
  ]);
  const [showSeeder, setShowSeeder] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [filter, setFilter] = useState("all");
  const [expandedEpicId, setExpandedEpicId] = useState("");
  const [openFindings, setOpenFindings] = useState(
    /** @type {Record<string, boolean>} */ ({}),
  );
  const [error, setError] = useState("");
  const [seedNotice, setSeedNotice] = useState("");

  const [draftBusy, setDraftBusy] = useState(false);
  const [activeDraftKey, setActiveDraftKey] = useState("");
  const [draftState, setDraftState] = useState(null);
  const [draftError, setDraftError] = useState("");

  const loadReport = useCallback(async (targetProj = "") => {
    setLoading(true);
    setError("");
    try {
      const data = /** @type {any} */ (
        await invoke("epicReport", { projectId: targetProj })
      );
      setReport(data);
      if (data.selectedProject?.id) setProjectId(data.selectedProject.id);
      setSpaceId((prev) => prev || data.spaces?.[0]?.id || "");
      if (data.epics?.length === 0) {
        setShowSeeder(true);
      } else if (data.epics?.length > 0) {
        setExpandedEpicId((prev) => prev || data.epics[0].id);
      }
    } catch (e) {
      setError(
        e?.message ||
          "Could not load the Epic report. Ensure Jira and Confluence permissions are granted.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(initialProjectId);
  }, [initialProjectId, loadReport]);

  function openPath(e, path) {
    e.preventDefault();
    router.open(path).catch(() => {});
  }

  function toggleEpicCode(code) {
    setSelectedEpicCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function handleSeedEpics(e) {
    e.preventDefault();
    if (!projectId || !spaceId || !selectedEpicCodes.length) return;
    setSeeding(true);
    setError("");
    setSeedNotice("");
    try {
      const res = /** @type {any} */ (
        await invoke("seedEpics", {
          projectId,
          spaceId,
          epicCodes: selectedEpicCodes,
          confirm: true,
        })
      );
      if (!res.ok) {
        setError(res.repair || "Partial failure while creating demo Epics.");
      } else {
        setSeedNotice(
          `Created ${res.epics.length} demo Epics (${res.created.length} linked Jira and Confluence items) using issue type "${res.epicTypeName}". AI assistant is ready on these demo Epics: open one and click the ImpactTrail button next to Create (or ••• → ImpactTrail Impact Review), click Analyze impact, expand a finding, click Ask AI, then Explain this finding.`,
        );
        setShowSeeder(false);
      }
      await loadReport(projectId);
    } catch (err) {
      setError(err?.message || "Failed to create demo Epics.");
    } finally {
      setSeeding(false);
    }
  }

  async function handleOpenEpicDraft(epicId, findingId) {
    const composite = `${epicId}::${findingId}`;
    setActiveDraftKey(composite);
    setDraftError("");
    setDraftState(null);
    setDraftBusy(true);
    try {
      const d = /** @type {any} */ (
        await invoke("draft", { rootIssueId: epicId, findingId })
      );
      if ("outcome" in d) {
        setDraftState({ mode: "outcome", epicId, findingId, row: d.outcome });
        return;
      }
      const preferredType =
        d.types.find(
          (t) =>
            (t.hierarchyLevel ?? 0) === 0 &&
            /task|story|change|request/i.test(t.name),
        )?.id ||
        d.types[0]?.id ||
        "";
      const preferredLink =
        d.links.find((l) => /relat/i.test(l.name))?.id || d.links[0]?.id || "";
      setDraftState({
        mode: "form",
        epicId,
        findingId,
        data: d,
        requestId: makeUuid(),
        defaultType: preferredType,
        defaultLink: preferredLink,
        summary: `Review ${d.check.source.title}`.slice(0, 255),
        description: `${d.check.explanation}\n${d.check.action}\nEpic: ${d.root.key} ${siteOrigin}${d.root.path}\nEvidence: ${siteOrigin}${d.check.source.path}`,
      });
    } catch (err) {
      setDraftError(err?.message || "Could not prepare a follow-up draft.");
    } finally {
      setDraftBusy(false);
    }
  }

  async function handleSubmitEpicDraft(e) {
    e.preventDefault();
    if (!draftState || draftState.mode !== "form") return;
    const form = e.currentTarget;
    const selects = form.querySelectorAll("select");
    const chosenType = selects[0]?.value || "";
    const chosenLink = selects[1]?.value || "";
    const summaryVal =
      form.querySelector("input")?.value ?? draftState.summary ?? "";
    const descVal =
      form.querySelector("textarea")?.value ?? draftState.description ?? "";

    setDraftBusy(true);
    setDraftError("");
    try {
      const row = /** @type {any} */ (
        await invoke("create", {
          rootIssueId: draftState.epicId,
          findingId: draftState.findingId,
          requestId: draftState.requestId,
          version: draftState.data.version,
          summary: summaryVal,
          description: descVal,
          type: chosenType,
          linkType: chosenLink,
          confirm: true,
        })
      );
      setDraftState({
        mode: "outcome",
        epicId: draftState.epicId,
        findingId: draftState.findingId,
        row,
      });
    } catch (err) {
      setDraftError(err?.message || "Jira rejected follow-up creation.");
    } finally {
      setDraftBusy(false);
    }
  }

  const allEpics = report?.epics || [];
  const partialCount = allEpics.filter(
    (ep) => ep.readinessState === "partial",
  ).length;
  const filteredEpics = allEpics.filter((ep) => {
    if (filter === "needs_review") return ep.readinessState === "needs_review";
    if (filter === "aligned") return ep.readinessState === "aligned";
    if (filter === "partial") return ep.readinessState === "partial";
    return true;
  });

  function statusLabel(ep) {
    if (ep.readinessState === "needs_review")
      return (
        <span className="cl-badge cl-badge-warn">
          Needs review · {ep.findingsCount} finding
          {ep.findingsCount === 1 ? "" : "s"}
        </span>
      );
    if (ep.readinessState === "aligned")
      return (
        <span className="cl-badge cl-badge-ok">
          No findings · checks aligned
        </span>
      );
    return (
      <span className="cl-badge cl-badge-muted">
        Partial · {ep.unresolvedCount} unable to verify
      </span>
    );
  }

  function checkBadge(c) {
    if (c.status === "finding")
      return <span className="cl-badge cl-badge-warn">Needs review</span>;
    if (c.status === "passed")
      return <span className="cl-badge cl-badge-ok">Aligned</span>;
    if (c.status === "unable_to_verify")
      return <span className="cl-badge cl-badge-muted">Unable to verify</span>;
    return <span className="cl-badge cl-badge-neutral">Context</span>;
  }

  function renderDraft(ep, c) {
    const composite = `${ep.id}::${c.id}`;
    if (activeDraftKey !== composite) return null;
    return (
      <>
        {draftError && (
          <div className="cl-gap-alert" role="alert">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{draftError}</span>
          </div>
        )}
        {draftState?.mode === "form" && (
          <form
            key={draftState.requestId}
            onSubmit={handleSubmitEpicDraft}
            className="cl-surface cl-form"
          >
            <div className="cl-form-header">
              <div>
                <span className="cl-kicker">HUMAN-CONFIRMED JIRA WRITE</span>
                <h2>Create follow-up for {ep.key}</h2>
              </div>
              <span className="cl-badge cl-badge-info">
                Draft · Not created yet
              </span>
            </div>
            <div className="cl-form-grid">
              <label>
                <span>Issue type</span>
                <select required defaultValue={draftState.defaultType}>
                  <option value="">Choose…</option>
                  {draftState.data.types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Link type (Epic → follow-up)</span>
                <select required defaultValue={draftState.defaultLink}>
                  <option value="">Choose…</option>
                  {draftState.data.links.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.outward ? `${l.name} · ${l.outward}` : l.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              <span>Summary</span>
              <input
                required
                maxLength={255}
                defaultValue={draftState.summary}
              />
            </label>
            <label>
              <span>Description</span>
              <textarea
                required
                rows={4}
                maxLength={6000}
                defaultValue={draftState.description}
              />
            </label>
            <div className="cl-form-actions">
              <button
                type="submit"
                disabled={draftBusy}
                className="cl-btn cl-btn-primary"
              >
                {draftBusy ? (
                  <Loader2 size={15} className="cl-spin" />
                ) : (
                  <CheckCircle2 size={15} />
                )}
                <span>Create follow-up</span>
              </button>
              <button
                type="button"
                disabled={draftBusy}
                onClick={() => {
                  setDraftState(null);
                  setActiveDraftKey("");
                }}
                className="cl-btn cl-btn-ghost"
              >
                <X size={15} aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </form>
        )}
        {draftState?.mode === "outcome" && (
          <div className="cl-surface cl-outcome-card" role="status">
            <div className="cl-section-header">
              <div>
                <span className="cl-kicker">TRACEABILITY RECORD</span>
                <h2>Follow-up outcome</h2>
              </div>
              <span
                className={`cl-badge ${draftState.row.state === "linked" ? "cl-badge-ok" : "cl-badge-warn"}`}
              >
                {draftState.row.state.toUpperCase()}
              </span>
            </div>
            <p>{OUTCOME_TEXT[draftState.row.state] || OUTCOME_TEXT.unknown}</p>
            {draftState.row.path && (
              <a
                href={siteOrigin + draftState.row.path}
                onClick={(e) => openPath(e, draftState.row.path)}
                className="cl-evidence-link"
              >
                <span>Open {draftState.row.key}</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </>
    );
  }

  function renderFinding(ep, c) {
    const meta = RULE_META[c.rule] || {
      title: "Finding needs review",
      why: "A configured check detected a discrepancy that needs human review.",
    };
    const composite = `${ep.id}::${c.id}`;
    const open = Boolean(openFindings[composite]);
    const panelId = `epic-finding-${ep.id}-${c.id}`.replace(/[^\w-]/g, "_");
    const via =
      c.via === "child"
        ? `Child issue: ${c.source.key || c.source.title}`
        : c.via === "linked"
          ? `Linked issue: ${c.source.key || c.source.title}`
          : `Source: ${c.source.title}`;
    return (
      <React.Fragment key={c.id}>
        <article className={`cl-rv-finding is-${c.severity}`}>
          <div className="cl-rv-fhead">
            <div className="cl-rv-ftext">
              <div className="cl-rv-fbadges">
                <span className={`cl-sev-pill is-${c.severity}`}>
                  {c.severity === "attention" ? (
                    <AlertTriangle size={12} aria-hidden="true" />
                  ) : (
                    <FileSearch size={12} aria-hidden="true" />
                  )}
                  {c.severity === "attention" ? "Attention" : "Review"}
                </span>
                <span className="cl-badge cl-badge-warn">Needs review</span>
              </div>
              <h4 className="cl-rv-ftitle">{meta.title}</h4>
              <p className="cl-finding-explanation">{c.explanation}</p>
              <span className="cl-rv-ref">
                <FileText size={12} aria-hidden="true" />
                <span>{via}</span>
              </span>
            </div>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-rv-toggle"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() =>
                setOpenFindings((prev) => ({
                  ...prev,
                  [composite]: !prev[composite],
                }))
              }
            >
              <span>{open ? "Hide details" : "View details"}</span>
              <ChevronRight
                size={14}
                aria-hidden="true"
                className={`cl-chevron ${open ? "is-open" : ""}`}
              />
            </button>
          </div>
          {open && (
            <div id={panelId} className="cl-rv-fbody">
              <h4>Evidence</h4>
              {c.facts?.length ? (
                <dl className="cl-rv-facts">
                  {c.facts.map((f) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd>{f.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p>{c.explanation}</p>
              )}
              <h4>Why it was flagged</h4>
              <p>{meta.why}</p>
              <h4>Suggested next step</h4>
              <p>{c.action}</p>
              <h4>Source</h4>
              <a
                href={siteOrigin + c.source.path}
                onClick={(e) => openPath(e, c.source.path)}
                className="cl-evidence-link"
              >
                <span>{c.source.title}</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
              <div className="cl-finding-actions">
                <button
                  type="button"
                  disabled={draftBusy}
                  onClick={() => handleOpenEpicDraft(ep.id, c.id)}
                  className="cl-btn cl-btn-primary"
                >
                  {draftBusy && activeDraftKey === composite ? (
                    <Loader2 size={15} className="cl-spin" />
                  ) : (
                    <PlusCircle size={15} />
                  )}
                  <span>Create follow-up…</span>
                </button>
              </div>
              <p className="cl-rv-note">
                Create follow-up opens a draft for you to edit. Nothing is
                created in Jira until you confirm. For AI explanations, open the
                Epic and use its ImpactTrail button.
              </p>
            </div>
          )}
        </article>
        {renderDraft(ep, c)}
      </React.Fragment>
    );
  }

  function renderSources(ep, label, test, Icon) {
    const list = ep.assessment.checks.filter((c) => test(c));
    return (
      <details className="cl-surface cl-ledger">
        <summary>
          <span>
            {label} ({list.length})
          </span>
          <ChevronRight size={16} className="cl-chevron" />
        </summary>
        <div className="cl-rv-detail-body">
          {list.length ? (
            <ul className="cl-node-list">
              {list.map((c) => (
                <li key={c.id} className="cl-node-item">
                  <div className="cl-node-main">
                    <Icon size={14} aria-hidden="true" />
                    <a
                      href={siteOrigin + c.source.path}
                      onClick={(e) => openPath(e, c.source.path)}
                    >
                      {c.source.title}
                    </a>
                    {c.via === "child" && (
                      <span className="cl-badge cl-badge-neutral">Child</span>
                    )}
                    {c.via === "linked" && (
                      <span className="cl-badge cl-badge-neutral">Linked</span>
                    )}
                  </div>
                  {checkBadge(c)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="cl-lane-empty">None returned.</p>
          )}
        </div>
      </details>
    );
  }

  function renderEpic(ep) {
    const isExpanded = expandedEpicId === ep.id;
    const findings = ep.assessment.checks.filter((c) => c.status === "finding");
    const incomplete =
      ep.unresolvedCount +
      ep.assessment.counts.unsupported +
      ep.assessment.counts.excluded;
    const panelId = `epic-details-${ep.id}`;
    const ownerChecks = ep.assessment.checks.filter(
      (c) => c.rule === "VALIDATION_OWNER_MISSING",
    );
    return (
      <article
        key={ep.id}
        className={`cl-rv-finding ${ep.readinessState === "needs_review" ? "is-attention" : ""}`}
      >
        <div className="cl-rv-fhead">
          <div className="cl-rv-ftext">
            <div className="cl-rv-fbadges">
              {statusLabel(ep)}
              <code className="cl-epic-key">{ep.key}</code>
              <span className="cl-badge cl-badge-neutral">{ep.issueType}</span>
              {ep.currentRev && ep.proposedRev && (
                <span className="cl-rv-context-inline">
                  <span className="cl-visually-hidden">Current revision </span>
                  <span className="cl-rv-rev">{ep.currentRev}</span>
                  <ArrowRight size={12} aria-label="changes to" role="img" />
                  <span className="cl-visually-hidden">Proposed revision </span>
                  <span className="cl-rv-rev is-proposed">
                    {ep.proposedRev}
                  </span>
                </span>
              )}
            </div>
            <h3>{ep.summary}</h3>
            <p className="cl-finding-explanation">
              Component: {ep.component} · {ep.jiraCount} child or linked issue
              {ep.jiraCount === 1 ? "" : "s"} · {ep.pageCount} Confluence page
              {ep.pageCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="cl-rv-header-actions">
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-rv-toggle"
              aria-expanded={isExpanded}
              aria-controls={panelId}
              onClick={() => setExpandedEpicId(isExpanded ? "" : ep.id)}
            >
              <span>{isExpanded ? "Hide details" : "View details"}</span>
              <ChevronRight
                size={14}
                aria-hidden="true"
                className={`cl-chevron ${isExpanded ? "is-open" : ""}`}
              />
            </button>
            <a
              href={siteOrigin + ep.path}
              onClick={(e) => openPath(e, ep.path)}
              className="cl-btn cl-btn-ghost"
            >
              <span>Open Epic</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </div>

        {isExpanded && (
          <div id={panelId} className="cl-rv-fbody">
            <h4>What changed</h4>
            <p>
              <a
                href={siteOrigin + ep.path}
                onClick={(e) => openPath(e, ep.path)}
              >
                {ep.key}
              </a>
              {" · "}
              {ep.summary}
            </p>
            <h4>What needs a decision</h4>
            {findings.length ? (
              <p>
                {findings.length} finding{findings.length === 1 ? "" : "s"} to
                review, listed below with their sources.
              </p>
            ) : (
              <p>No findings in the completed checks.</p>
            )}
            <h4>Who owns validation</h4>
            {ownerChecks.length ? (
              <ul>
                {ownerChecks.map((c) => (
                  <li key={c.id}>
                    <a
                      href={siteOrigin + c.source.path}
                      onClick={(e) => openPath(e, c.source.path)}
                    >
                      {c.source.title}
                    </a>
                    {" — "}
                    {c.validationOwner ||
                      (c.status === "finding"
                        ? "Unassigned: choose a validation owner."
                        : "Owner could not be verified.")}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No readable validation task identified.</p>
            )}
            {incomplete > 0 && (
              <p className="cl-rv-partial" role="note">
                <HelpCircle size={14} aria-hidden="true" />
                <span>
                  <strong>Incomplete evidence.</strong> {ep.unresolvedCount}{" "}
                  unable to verify, {ep.assessment.counts.unsupported}{" "}
                  unsupported references, {ep.assessment.counts.excluded} beyond
                  the scan limit. Unverified items are not counted as passing.
                </span>
              </p>
            )}
            <p className="cl-rv-note">
              Assignment confirms responsibility only. Test execution and
              deployment status are not checked. A result without findings is
              not an approval.
            </p>

            {findings.length === 0 ? (
              <div
                className={`cl-surface cl-zero-state ${ep.readinessState === "aligned" ? "is-clean" : "is-partial"}`}
              >
                {ep.readinessState === "aligned" ? (
                  <CheckCircle2 size={20} aria-hidden="true" />
                ) : (
                  <HelpCircle size={20} aria-hidden="true" />
                )}
                <div>
                  <h3>
                    {ep.readinessState === "aligned"
                      ? "No findings in the sources checked"
                      : "Incomplete verification"}
                  </h3>
                  <p>
                    No potential issues were found in the supported child and
                    linked issues and Confluence pages checked for {ep.key}.
                    This is not an approval or a confirmation that it is safe.
                  </p>
                </div>
              </div>
            ) : (
              <div className="cl-findings-section">
                <h4>Findings to review ({findings.length})</h4>
                <div className="cl-findings-list">
                  {findings.map((c) => renderFinding(ep, c))}
                </div>
              </div>
            )}

            {renderSources(
              ep,
              "Child & linked issues",
              (c) => c.source.path.startsWith("/browse/"),
              Link2,
            )}
            {renderSources(
              ep,
              "Confluence test plans & decisions",
              (c) => c.source.path.startsWith("/wiki/"),
              FileText,
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <main className="cl-panel cl-rv cl-epic-report">
      <header className="cl-rv-header">
        <div className="cl-rv-title">
          <div className="cl-eyebrow-row">
            <span className="cl-brand-chip">
              <Sparkles size={13} aria-hidden="true" />
              ImpactTrail
            </span>
            {report?.selectedProject && (
              <span className="cl-key-chip">
                {report.selectedProject.name} ({report.selectedProject.key})
              </span>
            )}
          </div>
          <h1>Epic impact report.</h1>
        </div>
        <div className="cl-rv-header-actions">
          <button
            type="button"
            disabled={loading || seeding}
            onClick={() => loadReport(projectId)}
            className="cl-btn cl-btn-primary"
          >
            {loading ? (
              <Loader2 size={16} className="cl-spin" />
            ) : (
              <RefreshCw size={16} />
            )}
            <span>{loading ? "Scanning Epics…" : "Refresh Epic report"}</span>
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => setShowSeeder((v) => !v)}
            className="cl-btn cl-btn-ghost"
          >
            <Sparkles size={15} aria-hidden="true" />
            <span>{showSeeder ? "Hide demo Epics" : "Create demo Epics"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            className="cl-btn cl-btn-ghost"
          >
            <BookOpen size={15} aria-hidden="true" />
            <span>How it works</span>
          </button>
          {onOpenSetup && (
            <button
              type="button"
              onClick={onOpenSetup}
              className="cl-btn cl-btn-ghost"
            >
              <span>Demo setup</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {showGuide && (
        <section
          className="cl-surface cl-guide-drawer"
          aria-label="How the Epic report works"
        >
          <div className="cl-section-header">
            <div>
              <span className="cl-kicker">PLAIN-ENGLISH GUIDE</span>
              <h2>How ImpactTrail evaluates Epics</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="cl-btn cl-btn-ghost"
            >
              <X size={14} aria-hidden="true" />
              <span>Close guide</span>
            </button>
          </div>
          <div className="cl-guide-steps">
            <div className="cl-guide-step">
              <span className="cl-step-num">1</span>
              <strong>Finds the project&apos;s Epics</strong>
              <p>
                Native Jira <code>Epic</code> issues and{" "}
                <code>changelens-epic</code> containers in the selected project
                (up to 10 per scan).
              </p>
            </div>
            <div className="cl-guide-step">
              <span className="cl-step-num">2</span>
              <strong>Reads child and linked evidence</strong>
              <p>
                Child issues (<code>parent = EPIC</code>), direct issue links
                and the Confluence test plans and decisions the Epic references.
              </p>
            </div>
            <div className="cl-guide-step">
              <span className="cl-step-num">3</span>
              <strong>Lets you act in place</strong>
              <p>
                Expand an Epic to see cited sources and draft a follow-up that
                you confirm before anything is created.
              </p>
            </div>
          </div>
        </section>
      )}

      {error && (
        <div className="cl-gap-alert" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{error}</span>
          <button
            type="button"
            className="cl-btn cl-btn-ghost"
            onClick={() => loadReport(projectId)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      )}

      {seedNotice && (
        <div className="cl-surface cl-zero-state is-clean" role="status">
          <CheckCircle2 size={20} aria-hidden="true" />
          <div>
            <h3>Demo Epics ready</h3>
            <p>{seedNotice}</p>
          </div>
        </div>
      )}

      {showSeeder && report && (
        <form onSubmit={handleSeedEpics} className="cl-surface cl-form">
          <div className="cl-form-header">
            <div>
              <span className="cl-kicker">HUMAN-CONFIRMED JIRA WRITE</span>
              <h2>Create demo Epics (Jira and Confluence)</h2>
            </div>
            <span className="cl-badge cl-badge-info">
              {selectedEpicCodes.length} Epic(s) selected
            </span>
          </div>

          <p className="cl-form-notice">
            Creates fictional Epics with child requirements, validation tasks,
            test plans and decision pages, all labelled{" "}
            <code>changelens-demo-seed</code>. Nothing is created until you
            click confirm.
          </p>

          <div className="cl-preset-bar">
            <span className="cl-kicker">QUICK PACKS</span>
            <div className="cl-preset-btns">
              <button
                type="button"
                onClick={() =>
                  setSelectedEpicCodes(["C1", "C2", "C3", "C4", "C5"])
                }
                className="cl-btn cl-btn-primary"
              >
                Enterprise pack (5 Epics)
              </button>
              <button
                type="button"
                onClick={() => setSelectedEpicCodes(["C2", "E1"])}
                className="cl-btn cl-btn-ghost"
              >
                Automotive pack (Zonal E/E + 800V thermal)
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedEpicCodes(
                    (report.catalog || []).map((ep) => ep.code),
                  )
                }
                className="cl-btn cl-btn-ghost"
              >
                Select all {(report.catalog || []).length}
              </button>
            </div>
          </div>

          <div className="cl-form-grid">
            <label>
              <span>Target Jira project</span>
              <select
                required
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  loadReport(e.target.value);
                }}
              >
                {(report.projects || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.key})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Target Confluence space</span>
              <select
                required
                value={spaceId}
                onChange={(e) => setSpaceId(e.target.value)}
              >
                {(report.spaces || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.key})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="cl-scenario-grid">
            {(report.catalog || []).map((ep) => {
              const checked = selectedEpicCodes.includes(ep.code);
              return (
                <div
                  key={ep.code}
                  className={`cl-scenario-card ${checked ? "is-selected" : ""}`}
                >
                  <label className="cl-scenario-check">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEpicCode(ep.code)}
                    />
                    <div className="cl-scenario-body">
                      <span className="cl-rule-tag">{ep.badge}</span>
                      <h3>{ep.title}</h3>
                      <p className="cl-scenario-pitch">{ep.pitch}</p>
                      <div className="cl-scenario-expected">
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>{ep.expected}</span>
                      </div>
                    </div>
                  </label>
                </div>
              );
            })}
          </div>

          <div className="cl-form-actions">
            <button
              type="submit"
              disabled={seeding || !selectedEpicCodes.length || !spaceId}
              className="cl-btn cl-btn-primary"
            >
              {seeding ? (
                <Loader2 size={15} className="cl-spin" />
              ) : (
                <Sparkles size={15} />
              )}
              <span>
                {seeding
                  ? "Creating Epics, child issues and pages…"
                  : `Confirm & Create ${selectedEpicCodes.length} demo Epic(s)`}
              </span>
            </button>
          </div>
        </form>
      )}

      {loading && !report && (
        <div className="cl-rv-loading" role="status">
          <Loader2 size={18} className="cl-spin" aria-hidden="true" />
          <span>Evaluating Epics across Jira and Confluence…</span>
        </div>
      )}

      {report && (
        <>
          <section className="cl-rv-summary" aria-label="Portfolio summary">
            <dl className="cl-rv-stats">
              <div>
                <dt>Epics tracked</dt>
                <dd>{report.summary.totalEpics}</dd>
              </div>
              <div
                className={report.summary.epicsWithFindings ? "is-warn" : ""}
              >
                <dt>Need review</dt>
                <dd>{report.summary.epicsWithFindings}</dd>
              </div>
              <div>
                <dt>Aligned</dt>
                <dd>{report.summary.epicsAligned}</dd>
              </div>
              <div className={partialCount ? "is-muted-warn" : ""}>
                <dt>Partial</dt>
                <dd>{partialCount}</dd>
              </div>
              <div>
                <dt>Sources checked</dt>
                <dd>{report.summary.totalArtifactsScanned}</dd>
              </div>
            </dl>
            <div className="cl-rv-summary-foot">
              {partialCount > 0 && (
                <p className="cl-rv-partial" role="note">
                  <HelpCircle size={14} aria-hidden="true" />
                  <span>
                    <strong>Partial result.</strong> {partialCount} Epic
                    {partialCount === 1 ? "" : "s"} could not be fully verified.
                    Unverified items are not counted as passing, and a result
                    without findings is not an approval.
                  </span>
                </p>
              )}
              <span className="cl-rv-note">
                {report.summary.totalFindings} finding
                {report.summary.totalFindings === 1 ? "" : "s"} across{" "}
                {report.selectedProject?.key || "the project"} (cap{" "}
                {report.epicCap} Epics per scan)
              </span>
            </div>
          </section>

          <section className="cl-surface" aria-label="Epics">
            <div className="cl-section-header">
              <div className="cl-title-with-info">
                <div>
                  <h2>Epics ({filteredEpics.length})</h2>
                </div>
                {report.projects?.length > 1 && (
                  <select
                    aria-label="Switch project"
                    value={projectId}
                    onChange={(e) => {
                      setProjectId(e.target.value);
                      loadReport(e.target.value);
                    }}
                    className="cl-project-Select"
                  >
                    {report.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        Space: {p.name} ({p.key})
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="cl-preset-btns" role="group" aria-label="Filter">
                {[
                  ["all", `All (${allEpics.length})`],
                  [
                    "needs_review",
                    `Needs review (${report.summary.epicsWithFindings})`,
                  ],
                  ["aligned", `Aligned (${report.summary.epicsAligned})`],
                  ["partial", `Partial (${partialCount})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                    className={`cl-btn ${filter === key ? "cl-btn-primary" : "cl-btn-ghost"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="cl-rv-loading" role="status">
                <Loader2 size={18} className="cl-spin" aria-hidden="true" />
                <span>Evaluating Epics across Jira and Confluence…</span>
              </div>
            ) : filteredEpics.length === 0 ? (
              <div className="cl-topology-placeholder">
                <FolderKanban size={20} aria-hidden="true" />
                <div>
                  <strong>No Epics match this view yet</strong>
                  <p>
                    Choose <b>Create demo Epics</b> above to generate fictional
                    Epics with child issues and Confluence pages, or change the
                    filter.
                  </p>
                </div>
              </div>
            ) : (
              <div className="cl-findings-list">
                {filteredEpics.map((ep) => renderEpic(ep))}
              </div>
            )}
          </section>
        </>
      )}

      <footer className="cl-footer">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          Epic reports scan up to 10 Epics per run and up to 12 child or linked
          Jira issues and 12 Confluence pages per Epic, using your current-user
          permissions. Findings support release review; ImpactTrail never
          approves an Epic or certifies safety.
        </span>
      </footer>
    </main>
  );
}
