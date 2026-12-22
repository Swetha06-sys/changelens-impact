import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { invoke, router, view } from "@forge/bridge";
import { useAi, AiSection, AiResult, AiConsentPrompt } from "./ai.jsx";
import { RULE_META } from "./rules.js";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileCheck2,
  FileSearch,
  FileText,
  GitBranch,
  HelpCircle,
  Info,
  Layers,
  Link2,
  Loader2,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

const OUTCOME_MESSAGES = {
  linked: "Created and linked to this change.",
  unlinked: "Issue exists; link not confirmed.",
  manual:
    "Issue created; link it manually because the receipt could not be saved.",
  unknown:
    "Outcome unknown or in progress. Check Jira before taking further action.",
};

const DISPOSITION_LABELS = {
  needs_review: "Needs review",
  reviewed: "Reviewed",
  not_applicable: "Not applicable",
  follow_up_created: "Follow-up created",
};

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

export function ChangeLensPanel({ onAfterMutation = undefined } = {}) {
  const [origin, setOrigin] = useState("");
  const [issueKey, setIssueKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState(
    "Ready to analyze · Click Analyze impact to verify linked Jira & Confluence evidence",
  );
  const [assessment, setAssessment] = useState(null);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [draftState, setDraftState] = useState(null);
  const [activeFindingId, setActiveFindingId] = useState("");
  const [draftError, setDraftError] = useState("");
  const [dispositions, setDispositions] = useState({});
  const [showGuide, setShowGuide] = useState(false);
  const [openInfo, setOpenInfo] = useState(
    /** @type {Record<string, boolean>} */ ({}),
  );
  const draftRef = useRef(/** @type {HTMLElement | null} */ (null));
  const coverageRef = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  const aiInputRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [expanded, setExpanded] = useState(
    /** @type {Record<string, boolean>} */ ({}),
  );
  const [contextId, setContextId] = useState("");
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [change, setChange] = useState(/** @type {any} */ (null));
  const [info, setInfo] = useState(/** @type {any} */ (null));
  const [changeLoaded, setChangeLoaded] = useState(false);
  const [aiForRun, setAiForRun] = useState("");
  const ai = useAi();

  function handleAiDraft() {
    if (!draftState || draftState.mode !== "form") return;
    const root = draftState.data.root;
    const form = draftRef.current?.querySelector("form");
    const selects = form ? form.querySelectorAll("select") : [];
    const keepType = selects[0]?.value || draftState.defaultType;
    const keepLink = selects[1]?.value || draftState.defaultLink;
    const apply = (/** @type {any} */ result) => {
      const description = [
        result.description,
        result.acceptanceCriteria.length
          ? "Acceptance criteria:\n" +
            result.acceptanceCriteria.map((a) => `- ${a}`).join("\n")
          : "",
        `Change: ${root.key} ${origin}${root.path}`,
        "Evidence:\n" + result.citations.map((c) => origin + c.path).join("\n"),
        "Drafted with AI from the cited sources; reviewed and edited by the reporter before creation.",
      ]
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 6000);
      setDraftState((s) =>
        s && s.mode === "form"
          ? {
              ...s,
              summary: result.summary,
              description,
              defaultType: keepType,
              defaultLink: keepLink,
              aiNonce: (s.aiNonce || 0) + 1,
            }
          : s,
      );
      setStatusText("AI draft inserted. Review and edit before creating.");
    };
    ai.request(
      "draft:" + draftState.findingId,
      "aiDraft",
      { findingId: draftState.findingId },
      apply,
    );
  }

  function toggleInfo(key) {
    setOpenInfo((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  useEffect(() => {
    let on = true;
    Promise.resolve()
      .then(() => invoke("context"))
      .then((c) => {
        if (!on) return;
        setInfo(/** @type {any} */ (c) ?? null);
        setChange(/** @type {any} */ (c)?.change ?? null);
      })
      .catch(() => {})
      .finally(() => on && setChangeLoaded(true));
    return () => {
      on = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    view
      .getContext()
      .then((c) => {
        if (!active) return;
        setOrigin(new URL(c.siteUrl).origin);
        setIssueKey(c.extension?.issue?.key ?? "");
      })
      .catch(() => {
        if (active) setStatusText("Open this panel inside a Jira issue.");
      });
    return () => {
      active = false;
    };
  }, []);

  // After a fresh analysis, ask the AI for deeper gaps. Consent is requested
  // once per session, and the rule-based results never wait for it.
  useEffect(() => {
    if (!assessment || !ai.status?.enabled) return;
    if (aiForRun === assessment.analyzedAt) return;
    setAiForRun(assessment.analyzedAt);
    ai.reset("gaps");
    ai.request("gaps", "aiGaps");
  }, [assessment, ai, aiForRun]);

  async function runAction(message, fn) {
    if (busy) return;
    flushSync(() => {
      setBusy(true);
      setStatusText(message);
    });
    try {
      await fn();
    } catch (e) {
      flushSync(() => {
        setStatusText(
          `Unable to complete: ${e?.message || "Check access and retry."}`,
        );
      });
    } finally {
      flushSync(() => {
        setBusy(false);
      });
    }
  }

  function openSource(e, path) {
    e.preventDefault();
    router.open(path).catch(() => {
      setStatusText(
        "Could not open source. Use the link menu to copy its address.",
      );
    });
  }

  function handleAnalyze() {
    return runAction(
      "Reading current Jira and Confluence evidence…",
      async () => {
        setAssessment(null);
        setAnalysisError("");
        setExpanded({});
        setContextId("");
        setDraftState(null);
        setActiveFindingId("");
        setDraftError("");
        let next;
        try {
          next = /** @type {any} */ (await invoke("analyze"));
        } catch (err) {
          setAnalysisError(err?.message || "Check access and retry.");
          throw err;
        }
        setAssessment(next);
        setIssueKey(next.root.key);
        setHasAnalyzed(true);
        const findings = next.checks.filter((c) => c.status === "finding");
        const unresolved =
          next.checks.filter((c) => c.status === "unable_to_verify").length +
          next.gaps.length;
        const partial =
          unresolved + next.counts.excluded + next.counts.unsupported > 0;
        setStatusText(
          `${partial ? "Partial assessment" : "Assessment complete"} · ${findings.length} potential findings · ${unresolved} unable to verify`,
        );
        onAfterMutation?.();
        setAiForRun("");
      },
    );
  }

  function scrollDraftIntoView() {
    setTimeout(() => {
      if (typeof draftRef.current?.scrollIntoView === "function") {
        draftRef.current.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }
    }, 20);
  }

  function handleOpenDraft(findingId, gap = undefined) {
    setActiveFindingId(findingId);
    setDraftError("");
    return runAction("Checking current evidence…", async () => {
      setDraftState(null);
      try {
        const d = /** @type {any} */ (
          await invoke("draft", { findingId, ...(gap ? { gap } : {}) })
        );
        if ("outcome" in d) {
          setDraftState({ mode: "outcome", findingId, row: d.outcome });
          setStatusText(OUTCOME_MESSAGES[d.outcome.state]);
          scrollDraftIntoView();
          return;
        }
        const preferredType =
          d.types.find((t) => /task|story|change|request/i.test(t.name))?.id ||
          d.types[0]?.id ||
          "";
        const preferredLink =
          d.links.find((l) => /relat/i.test(l.name))?.id ||
          d.links[0]?.id ||
          "";
        setDraftState({
          mode: "form",
          findingId,
          gap,
          data: d,
          requestId: makeUuid(),
          defaultType: preferredType,
          defaultLink: preferredLink,
          summary: `Review ${d.check.source.title}`.slice(0, 255),
          description: `${d.check.explanation}\n${d.check.action}\nChange: ${d.root.key} ${origin}${d.root.path}\nEvidence: ${origin}${d.check.source.path}${
            d.check.quotes
              ? `\nAI-found gap (unverified). Quotes:\n${d.check.quotes.map((q) => `- "${q.text}" (${origin}${q.path})`).join("\n")}`
              : ""
          }`,
        });
        setStatusText("Draft ready. No issue has been created.");
        scrollDraftIntoView();
      } catch (err) {
        setDraftError(
          err?.message || "Could not prepare follow-up draft in this project.",
        );
        scrollDraftIntoView();
        throw err;
      }
    });
  }

  function handleSubmitDraft(e) {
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

    setDraftError("");
    return runAction("Creating follow-up…", async () => {
      try {
        const row = /** @type {any} */ (
          await invoke("create", {
            findingId: draftState.findingId,
            ...(draftState.gap ? { gap: draftState.gap } : {}),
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
          findingId: draftState.findingId,
          row,
        });
        setDispositions((prev) => ({
          ...prev,
          [draftState.findingId]: "follow_up_created",
        }));
        setStatusText(OUTCOME_MESSAGES[row.state]);
        scrollDraftIntoView();
        onAfterMutation?.();
      } catch (err) {
        const msg = `Check Jira for a created task before reopening the draft. ${err.message}`;
        setDraftState(null);
        setDraftError(msg);
        throw new Error(msg, { cause: err });
      }
    });
  }

  function handleRetryLink(findingId) {
    return runAction("Linking existing issue…", async () => {
      const row = /** @type {any} */ (
        await invoke("retryLink", { findingId, confirm: true })
      );
      setDraftState({ mode: "outcome", findingId, row });
      setStatusText(OUTCOME_MESSAGES[row.state]);
      onAfterMutation?.();
    });
  }

  const findings =
    assessment?.checks.filter((c) => c.status === "finding") ?? [];
  const passedCount =
    assessment?.checks.filter((c) => c.status === "passed").length ?? 0;
  const unresolvedCount = assessment
    ? assessment.checks.filter((c) => c.status === "unable_to_verify").length +
      assessment.gaps.length
    : 0;
  const partial = assessment
    ? unresolvedCount +
        assessment.counts.excluded +
        assessment.counts.unsupported >
      0
    : false;
  const jiraChecks =
    assessment?.checks.filter((c) => c.source.path.startsWith("/browse/")) ??
    [];
  const pageChecks =
    assessment?.checks.filter((c) => c.source.path.startsWith("/wiki/")) ?? [];

  function renderStatusBadge(status) {
    if (status === "finding")
      return <span className="cl-badge cl-badge-warn">Needs review</span>;
    if (status === "passed")
      return <span className="cl-badge cl-badge-ok">Aligned</span>;
    if (status === "unable_to_verify")
      return <span className="cl-badge cl-badge-muted">Unable to verify</span>;
    return <span className="cl-badge cl-badge-neutral">Context</span>;
  }

  function renderDraftSection() {
    return (
      <section
        id="draft"
        ref={draftRef}
        aria-label="Follow-up"
        className="cl-inline-draft-anchor"
      >
        {draftError && (
          <div className="cl-gap-alert" style={{ marginBottom: "0.75rem" }}>
            <AlertTriangle size={15} />
            <span>{draftError}</span>
          </div>
        )}

        {draftState?.mode === "form" && (
          <form
            key={`${draftState.requestId}:${draftState.aiNonce || 0}`}
            onSubmit={handleSubmitDraft}
            className="cl-surface cl-form"
          >
            <div className="cl-form-header">
              <div className="cl-title-with-info">
                <div>
                  <span className="cl-kicker">HUMAN-CONFIRMED JIRA WRITE</span>
                  <h2>Create follow-up in {draftState.data.root.projectKey}</h2>
                </div>
                <button
                  type="button"
                  className="cl-info-pill-btn"
                  onClick={() => toggleInfo("followup")}
                  aria-expanded={Boolean(openInfo.followup)}
                >
                  <Info size={13} />
                  <span>Duplicate protection</span>
                </button>
              </div>
              <span className="cl-badge cl-badge-info">
                Draft · Not created yet
              </span>
            </div>

            {openInfo.followup && (
              <div className="cl-info-banner">
                <Info size={15} />
                <span>
                  ImpactTrail locks each confirmed follow-up using Forge KVS (
                  <code>FAIL_IF_EXISTS</code>) so accidental double-clicks won’t
                  create duplicate tasks. If issue linking fails after creation,
                  you can retry linking without creating a second ticket.
                </span>
              </div>
            )}

            <p className="cl-form-notice">
              Review what will be visible to readers of the new issue in{" "}
              <strong>{draftState.data.root.projectKey}</strong>. Remove any
              restricted details before confirming creation.
            </p>

            <div className="cl-form-grid">
              <label>
                <span>Issue type</span>
                <select required defaultValue={draftState.defaultType || ""}>
                  <option value="">Choose…</option>
                  {draftState.data.types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Link type (change → follow-up)</span>
                <select required defaultValue={draftState.defaultLink || ""}>
                  <option value="">Choose…</option>
                  {draftState.data.links.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.outward ? `${t.name} · ${t.outward}` : t.name}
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
                rows={5}
                maxLength={6000}
                defaultValue={draftState.description}
              />
            </label>

            <div className="cl-form-actions">
              <button
                type="submit"
                disabled={busy}
                className="cl-btn cl-btn-primary"
              >
                {busy ? (
                  <Loader2 size={15} className="cl-spin" />
                ) : (
                  <CheckCircle2 size={15} />
                )}
                <span>{busy ? "Creating in Jira…" : "Create follow-up"}</span>
              </button>
              {!String(draftState.findingId).startsWith("ai:") && (
                <button
                  type="button"
                  disabled={busy || !ai.canUse}
                  onClick={handleAiDraft}
                  title={
                    ai.hint ||
                    "Fill the summary and description from the cited sources"
                  }
                  className="cl-btn cl-btn-ghost"
                >
                  {ai.busyKey.startsWith("draft:") ? (
                    <Loader2 size={15} className="cl-spin" />
                  ) : (
                    <Sparkles size={15} />
                  )}
                  <span>Draft with AI</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDraftState(null);
                  setActiveFindingId("");
                  setDraftError("");
                  setStatusText("Draft dismissed.");
                }}
                className="cl-btn cl-btn-ghost"
              >
                <X size={15} />
                <span>Cancel</span>
              </button>
            </div>
            <AiConsentPrompt ai={ai} forKey={"draft:" + draftState.findingId} />
            {ai.errors["draft:" + draftState.findingId] && (
              <AiResult
                error={ai.errors["draft:" + draftState.findingId]}
                origin={origin}
                openSource={openSource}
              />
            )}
          </form>
        )}

        {draftState?.mode === "outcome" && (
          <div className="cl-surface cl-outcome-card">
            <div className="cl-section-header">
              <div>
                <span className="cl-kicker">TRACEABILITY RECORD</span>
                <h2>Follow-up outcome</h2>
              </div>
              <span
                className={`cl-badge ${
                  draftState.row.state === "linked"
                    ? "cl-badge-ok"
                    : "cl-badge-warn"
                }`}
              >
                {draftState.row.state.toUpperCase()}
              </span>
            </div>

            <p>{OUTCOME_MESSAGES[draftState.row.state]}</p>

            <div className="cl-outcome-actions">
              {draftState.row.path && (
                <a
                  href={origin + draftState.row.path}
                  onClick={(e) => openSource(e, draftState.row.path)}
                  className="cl-evidence-link"
                >
                  <span>Open {draftState.row.key}</span>
                  <ExternalLink size={14} />
                </a>
              )}
              {draftState.row.state === "unlinked" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRetryLink(draftState.findingId)}
                  className="cl-btn cl-btn-primary"
                >
                  <RefreshCw size={15} />
                  <span>Retry linking</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  const ch = assessment?.root.change ?? change;
  const isEpic = Boolean(assessment ? assessment.root.isEpic : info?.isEpic);
  const itemCount = assessment ? assessment.counts.jira : info?.itemCount;
  const workChecks =
    assessment?.checks.filter((c) => c.via === "child" || c.via === "linked") ??
    [];
  const childChecks = assessment?.checks.filter((c) => c.via === "child") ?? [];
  const linkedChecks =
    assessment?.checks.filter((c) => c.via === "linked") ?? [];
  const scope = isEpic ? "Epic" : "change";
  const hasChange = Boolean(
    ch && (ch.component || ch.proposedRevision || ch.currentRevision),
  );
  const unverifiedNote =
    "Unverified items are not counted as passing, and a result without findings is not an approval or a safety conclusion.";

  function toggleFinding(id) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function openCoverage() {
    setCoverageOpen(true);
    setTimeout(() => {
      const el = coverageRef.current;
      if (!el) return;
      if (typeof el.scrollIntoView === "function")
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      el.querySelector("summary")?.focus();
    }, 20);
  }

  function askAiAbout(findingId) {
    setContextId(findingId);
    setTimeout(() => {
      const el = aiInputRef.current;
      if (!el) return;
      if (typeof el.scrollIntoView === "function")
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      el.focus();
    }, 30);
  }

  function analyzeButton() {
    return (
      <button
        id="analyze"
        type="button"
        disabled={busy}
        onClick={handleAnalyze}
        className={`cl-btn cl-btn-primary ${hasAnalyzed ? "" : "cl-rv-analyze"}`}
      >
        {busy ? (
          <Loader2 size={16} className="cl-spin" />
        ) : hasAnalyzed ? (
          <RefreshCw size={16} />
        ) : (
          <Search size={16} />
        )}
        <span>{hasAnalyzed ? "Re-analyze" : "Analyze impact"}</span>
      </button>
    );
  }

  function renderChangeContext() {
    if (!hasChange) {
      if (!changeLoaded && !assessment)
        return (
          <p className="cl-coverage-meta" role="status">
            Reading change details…
          </p>
        );
      return (
        <div className="cl-rv-missing" role="note">
          <HelpCircle size={16} aria-hidden="true" />
          <div>
            <strong>Change details unavailable</strong>
            <p>
              ImpactTrail could not find <code>Component</code>,{" "}
              <code>Current Revision</code> or <code>Proposed Revision</code>{" "}
              lines in this issue&apos;s description. Revision checks will show
              as unable to verify; add those lines and analyze again.
              {isEpic && typeof itemCount === "number"
                ? ` This Epic has ${itemCount} child or linked work item${itemCount === 1 ? "" : "s"}.`
                : ""}
            </p>
          </div>
        </div>
      );
    }
    return (
      <dl className="cl-rv-context" aria-label="Change context">
        <div>
          <dt>Component</dt>
          <dd>{ch.component || "Not stated"}</dd>
        </div>
        <div>
          <dt>Revision</dt>
          <dd>
            <span className="cl-rv-rev">
              <span className="cl-visually-hidden">Current revision </span>
              {ch.currentRevision || "not stated"}
            </span>
            <ArrowRight size={14} aria-label="changes to" role="img" />
            <span className="cl-rv-rev is-proposed">
              <span className="cl-visually-hidden">Proposed revision </span>
              {ch.proposedRevision || "not stated"}
            </span>
          </dd>
        </div>
        {isEpic && typeof itemCount === "number" && (
          <div>
            <dt>Child &amp; linked issues</dt>
            <dd>{itemCount}</dd>
          </div>
        )}
      </dl>
    );
  }

  function renderFinding(c, index) {
    const meta = RULE_META[c.rule] || {
      title: "Finding needs review",
      why: "A configured check detected a discrepancy that needs human review.",
    };
    const disp = dispositions[c.id] || "needs_review";
    const open = Boolean(expanded[c.id]);
    const panelId = `finding-details-${index}`;
    const isOpeningThis = busy && activeFindingId === c.id;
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
                <span className={`cl-disp-chip is-${disp}`}>
                  {DISPOSITION_LABELS[disp]}
                </span>
              </div>
              <h3>{meta.title}</h3>
              <p className="cl-finding-explanation">{c.explanation}</p>
              <span className="cl-rv-ref">
                <FileText size={12} aria-hidden="true" />
                <span>
                  {isEpic && c.via === "child"
                    ? `Child issue: ${c.source.key || c.source.title}`
                    : isEpic && c.via === "linked"
                      ? `Linked issue: ${c.source.key || c.source.title}`
                      : `Source: ${c.source.title}`}
                </span>
              </span>
            </div>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-rv-toggle"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => toggleFinding(c.id)}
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
              {isEpic && (
                <>
                  <h4>Affected work item</h4>
                  {c.via === "child" || c.via === "linked" ? (
                    <p>
                      <a
                        href={origin + c.source.path}
                        onClick={(e) => openSource(e, c.source.path)}
                        className="cl-evidence-link"
                      >
                        <span>{c.source.key || c.source.title}</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    </p>
                  ) : (
                    <p>
                      None. This finding is on a page the Epic references, not
                      on a Jira work item.
                    </p>
                  )}
                </>
              )}
              <h4>Source</h4>
              <a
                href={origin + c.source.path}
                onClick={(e) => openSource(e, c.source.path)}
                className="cl-evidence-link"
              >
                <span>{c.source.title}</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>

              <div className="cl-finding-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleOpenDraft(c.id)}
                  className="cl-btn cl-btn-primary"
                >
                  {isOpeningThis ? (
                    <Loader2 size={15} className="cl-spin" />
                  ) : (
                    <PlusCircle size={15} />
                  )}
                  <span>
                    {isOpeningThis ? "Opening draft…" : "Create follow-up…"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => askAiAbout(c.id)}
                  className="cl-btn cl-btn-ghost"
                >
                  <Sparkles size={15} />
                  <span>Ask AI</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={disp === "reviewed"}
                  title="Kept in this panel only; nothing is saved to Jira."
                  onClick={() =>
                    setDispositions((prev) => ({
                      ...prev,
                      [c.id]:
                        prev[c.id] === "reviewed" ? "needs_review" : "reviewed",
                    }))
                  }
                  className="cl-btn cl-btn-ghost"
                >
                  <CheckCircle2 size={15} />
                  <span>
                    {disp === "reviewed"
                      ? "Mark needs review"
                      : "Mark reviewed"}
                  </span>
                </button>
              </div>
              <p className="cl-rv-note">
                Create follow-up opens a draft for you to edit. Nothing is
                created in Jira until you confirm.
              </p>
            </div>
          )}
        </article>
        {activeFindingId === c.id && renderDraftSection()}
      </React.Fragment>
    );
  }

  const aiResult = /** @type {any} */ (/** @type {any} */ (ai.results).gaps);
  const aiGaps = aiResult?.gaps ?? [];
  const aiRunning = ai.busyKey === "gaps";

  function renderAiGap(g, index) {
    const id = g.findingId;
    const disp = dispositions[id] || "needs_review";
    const open = Boolean(expanded[id]);
    const panelId = `ai-gap-details-${index}`;
    const isOpeningThis = busy && activeFindingId === id;
    return (
      <React.Fragment key={id}>
        <article className="cl-rv-finding is-review">
          <div className="cl-rv-fhead">
            <div className="cl-rv-ftext">
              <div className="cl-rv-fbadges">
                <span className="cl-badge cl-badge-info">
                  <Bot size={12} aria-hidden="true" /> AI-found · unverified
                </span>
                <span className={`cl-disp-chip is-${disp}`}>
                  {DISPOSITION_LABELS[disp]}
                </span>
              </div>
              <h3>{g.title}</h3>
              <p className="cl-finding-explanation">{g.detail}</p>
              <span className="cl-rv-ref">
                <FileText size={12} aria-hidden="true" />
                <span>
                  Quotes from {g.quotes.map((q) => q.ref).join(" and ")}
                </span>
              </span>
            </div>
            <button
              type="button"
              className="cl-btn cl-btn-ghost cl-rv-toggle"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => toggleFinding(id)}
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
              <h4>Evidence (word-for-word quotes)</h4>
              <div className="cl-ai-quotes">
                {g.quotes.map((q) => (
                  <blockquote key={q.ref}>
                    <a
                      href={origin + q.path}
                      onClick={(e) => openSource(e, q.path)}
                      className="cl-evidence-link"
                    >
                      <span>
                        {q.ref} · {q.title}
                      </span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                    <q>{q.text}</q>
                  </blockquote>
                ))}
              </div>
              <h4>Why the AI flagged it</h4>
              <p>{g.detail}</p>
              {g.reviewNote && (
                <p>
                  <small>Reviewer note: {g.reviewNote}</small>
                </p>
              )}
              <h4>Suggested next step</h4>
              <p>
                {g.nextStep ||
                  "Review the quoted sources and decide whether to act."}
              </p>
              <p className="cl-rv-note">
                Found by AI, not by a rule. ImpactTrail checked that both quotes
                exist in their sources; confirm the conflict yourself.
              </p>
              <div className="cl-finding-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleOpenDraft(id, g)}
                  className="cl-btn cl-btn-primary"
                >
                  {isOpeningThis ? (
                    <Loader2 size={15} className="cl-spin" />
                  ) : (
                    <PlusCircle size={15} />
                  )}
                  <span>
                    {isOpeningThis ? "Opening draft…" : "Create follow-up…"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={disp === "reviewed"}
                  title="Kept in this panel only; nothing is saved to Jira."
                  onClick={() =>
                    setDispositions((prev) => ({
                      ...prev,
                      [id]:
                        prev[id] === "reviewed" ? "needs_review" : "reviewed",
                    }))
                  }
                  className="cl-btn cl-btn-ghost"
                >
                  <CheckCircle2 size={15} />
                  <span>
                    {disp === "reviewed"
                      ? "Mark needs review"
                      : "Mark reviewed"}
                  </span>
                </button>
              </div>
              <p className="cl-rv-note">
                Create follow-up opens a draft for you to edit. Nothing is
                created in Jira until you confirm.
              </p>
            </div>
          )}
        </article>
        {activeFindingId === id && renderDraftSection()}
      </React.Fragment>
    );
  }

  function renderAiGaps() {
    if (!ai.status) return null;
    if (!ai.status.enabled)
      return (
        <p className="cl-rv-note" role="note">
          <Bot size={13} aria-hidden="true" /> AI gap analysis is off, so only
          rule-based findings are shown.
        </p>
      );
    const err = /** @type {any} */ (ai.errors).gaps;
    const dropped = aiResult?.dropped;
    const discarded = dropped
      ? dropped.unverifiedQuotes + dropped.rejectedByReview
      : 0;
    return (
      <section className="cl-findings-section" aria-label="AI-found gaps">
        <div className="cl-findings-head">
          <h2>
            AI-found gaps{aiResult && !aiRunning ? ` (${aiGaps.length})` : ""}
          </h2>
          <span className="cl-subtle-caption">
            Found by AI, not by rules. Unverified suggestions
          </span>
        </div>
        <AiConsentPrompt ai={ai} forKey="gaps" />
        {aiRunning && (
          <div className="cl-rv-loading" role="status">
            <Loader2 size={18} className="cl-spin" aria-hidden="true" />
            <span>
              AI is comparing the change with its linked sources for deeper
              gaps…
            </span>
          </div>
        )}
        {err && !aiRunning && (
          <div className="cl-gap-alert" role="alert">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{err} Rule-based findings above are unaffected.</span>
            <button
              type="button"
              className="cl-btn cl-btn-ghost"
              disabled={busy || !ai.canUse}
              onClick={() => ai.request("gaps", "aiGaps")}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry AI analysis</span>
            </button>
          </div>
        )}
        {aiResult && !aiRunning && (
          <>
            <p className="cl-coverage-meta">
              {aiGaps.length
                ? aiResult.reviewed
                  ? "A second AI pass reviewed each gap. "
                  : "Not independently reviewed. "
                : ""}
              ImpactTrail checked that every quote appears word for word in its
              source
              {discarded
                ? `; ${dropped.unverifiedQuotes} suggestion(s) with unmatched quotes and ${dropped.rejectedByReview} rejected on review were discarded`
                : ""}
              . These are suggestions to confirm yourself, not verified
              findings.
            </p>
            {aiResult.note && (
              <p className="cl-coverage-meta">{aiResult.note}</p>
            )}
            {aiGaps.length ? (
              <div className="cl-findings-list">
                {aiGaps.map((g, i) => renderAiGap(g, i))}
              </div>
            ) : (
              <p>
                No additional gaps are supported by word-for-word quotes from
                two sources.
              </p>
            )}
          </>
        )}
      </section>
    );
  }

  function renderStateOfFindings() {
    const noSources = !assessment.checks.length;
    return (
      <div
        className={`cl-surface cl-zero-state ${partial ? "is-partial" : "is-clean"}`}
      >
        {partial || noSources ? (
          <HelpCircle size={22} aria-hidden="true" />
        ) : (
          <CheckCircle2 size={22} aria-hidden="true" />
        )}
        <div>
          <h3>
            {partial
              ? "Incomplete verification"
              : noSources
                ? "Nothing to check yet"
                : aiGaps.length || aiRunning
                  ? "No rule-based findings"
                  : "No findings in the sources checked"}
          </h3>
          <p>
            {partial
              ? "No findings came from the checks that completed, but some sources could not be verified. "
              : noSources
                ? "No supported linked artifacts found. Link a Jira issue or add a Confluence Page ID line. "
                : assessment.checks.every((c) => c.status === "not_applicable")
                  ? "No applicable checks for these linked artifacts. "
                  : "No potential issues found in the supported sources checked. "}
            This is not an approval or a confirmation that the change is safe.
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="cl-panel cl-rv">
      <header className="cl-rv-header">
        <div className="cl-rv-title">
          <div className="cl-eyebrow-row">
            <span className="cl-brand-chip">
              <Sparkles size={13} aria-hidden="true" />
              ImpactTrail
            </span>
            <span id="key" className="cl-key-chip">
              {issueKey}
            </span>
            {isEpic && <span className="cl-badge cl-badge-info">Epic</span>}
          </div>
          <h1>
            {isEpic
              ? "Epic impact review."
              : "Engineering change impact review."}
          </h1>
        </div>
        <div className="cl-rv-header-actions">
          {hasAnalyzed && analyzeButton()}
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            title="How ImpactTrail works"
            className="cl-btn cl-btn-ghost"
          >
            <BookOpen size={15} aria-hidden="true" />
            <span>How it works</span>
          </button>
        </div>
      </header>

      {renderChangeContext()}

      {showGuide && (
        <section
          className="cl-surface cl-guide-drawer"
          aria-label="How ImpactTrail works"
        >
          <div className="cl-section-header">
            <div>
              <span className="cl-kicker">PLAIN-ENGLISH GUIDE</span>
              <h2>What ImpactTrail checks in 3 simple steps</h2>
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
              <strong>Reads this change</strong>
              <p>
                Extracts <code>Component</code>, <code>Current Revision</code>,{" "}
                <code>Proposed Revision</code> and any{" "}
                <code>Confluence Page ID</code> lines from the description.
              </p>
            </div>
            <div className="cl-guide-step">
              <span className="cl-step-num">2</span>
              <strong>Runs 3 rule-based checks</strong>
              <p>
                Whether linked <b>test plans</b> match the new revision, whether
                approved <b>decisions</b> still point to an old revision, and
                whether <b>validation issues</b> (
                <code>changelens-validation</code>) have an owner.
              </p>
            </div>
            <div className="cl-guide-step">
              <span className="cl-step-num">3</span>
              <strong>Drafts follow-ups for you</strong>
              <p>
                Lets you review and confirm a follow-up Jira task linked back to
                this change. Nothing is written without your confirmation.
              </p>
            </div>
          </div>

          <div className="cl-guide-formats">
            <div>
              <span className="cl-tile-label">
                JIRA CHANGE DESCRIPTION FORMAT
              </span>
              <pre>{`Component: USB-C Charging Port\nCurrent Revision: 1\nProposed Revision: 2\nConfluence Page ID: 12345`}</pre>
            </div>
            <div>
              <span className="cl-tile-label">
                CONFLUENCE TEST PLAN / DECISION FORMAT
              </span>
              <pre>{`Artifact Type: Test Plan\nComponent: USB-C Charging Port\nReferenced Revision: 1`}</pre>
            </div>
          </div>
        </section>
      )}

      {!hasAnalyzed && (
        <section className="cl-surface cl-rv-start" aria-label="Start analysis">
          <h2>
            {isEpic
              ? "Check this Epic, its child and linked issues, and its pages"
              : "Check this change against its linked sources"}
          </h2>
          <p>
            ImpactTrail compares the proposed revision with linked Jira issues
            and referenced Confluence pages, then lists what needs a decision.
          </p>
          {analyzeButton()}
          <p className="cl-rv-note">
            <ShieldCheck size={13} aria-hidden="true" /> Analysis is read-only.
            Creating a follow-up or sending anything to the AI always asks for
            your confirmation.
          </p>
        </section>
      )}

      <div
        className={`cl-status-strip ${
          busy
            ? "is-busy"
            : findings.length > 0
              ? "is-warn"
              : assessment && !partial
                ? "is-ok"
                : ""
        }`}
      >
        <span className="cl-status-indicator" aria-hidden="true" />
        <p id="status" role="status" aria-live="polite">
          {statusText}
        </p>
      </div>

      {analysisError && !busy && (
        <div className="cl-gap-alert" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            Analysis failed: {analysisError} Nothing was changed in Jira.
          </span>
          <button
            type="button"
            className="cl-btn cl-btn-ghost"
            onClick={handleAnalyze}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      )}

      <section id="results" aria-label="Assessment" aria-busy={busy}>
        {busy && !assessment && (
          <div className="cl-rv-loading" role="status">
            <Loader2 size={18} className="cl-spin" aria-hidden="true" />
            <span>Analyzing linked Jira issues and Confluence pages…</span>
          </div>
        )}

        {assessment && (
          <div className="cl-results-stack">
            <section className="cl-rv-summary" aria-label="Assessment summary">
              <dl className="cl-rv-stats">
                <div className={findings.length ? "is-warn" : ""}>
                  <dt>Findings</dt>
                  <dd>{findings.length}</dd>
                </div>
                {isEpic && (
                  <div>
                    <dt>Child &amp; linked issues analyzed</dt>
                    <dd>{assessment.counts.jira}</dd>
                  </div>
                )}
                {ai.status?.enabled && (
                  <div className={aiGaps.length ? "is-warn" : ""}>
                    <dt>AI-found gaps</dt>
                    <dd>{aiRunning ? "…" : aiGaps.length}</dd>
                  </div>
                )}
                <div>
                  <dt>Sources checked</dt>
                  <dd>{assessment.counts.jira + assessment.counts.page}</dd>
                </div>
                <div className={unresolvedCount ? "is-muted-warn" : ""}>
                  <dt>Unable to verify</dt>
                  <dd>{unresolvedCount}</dd>
                </div>
              </dl>
              <div className="cl-rv-summary-foot">
                {partial && (
                  <p className="cl-rv-partial" role="note">
                    <HelpCircle size={14} aria-hidden="true" />
                    <span>
                      <strong>Partial result.</strong> Some sources or checks
                      could not be verified. {unverifiedNote}
                    </span>
                  </p>
                )}
                <button
                  type="button"
                  className="cl-link-btn"
                  onClick={openCoverage}
                >
                  View coverage details
                </button>
              </div>
            </section>

            {findings.length === 0 ? (
              renderStateOfFindings()
            ) : (
              <div className="cl-findings-section">
                <div className="cl-findings-head">
                  <h2>Findings to review ({findings.length})</h2>
                  <span className="cl-subtle-caption">
                    Rule-based results, sorted by priority
                  </span>
                </div>
                <div className="cl-findings-list">
                  {findings.map((c, i) => renderFinding(c, i))}
                </div>
              </div>
            )}

            {renderAiGaps()}

            <AiSection
              ai={ai}
              origin={origin}
              openSource={openSource}
              scope={scope}
              findings={findings.map((c) => ({
                id: c.id,
                title: (RULE_META[c.rule] || { title: "Finding" }).title,
              }))}
              contextId={contextId}
              onContextChange={setContextId}
              inputRef={aiInputRef}
            />

            {isEpic && (
              <details className="cl-surface cl-ledger" id="child-issues">
                <summary>
                  <span>Child &amp; linked issues ({workChecks.length})</span>
                  <ChevronRight size={16} className="cl-chevron" />
                </summary>
                <div className="cl-rv-detail-body">
                  {workChecks.length ? (
                    <ul className="cl-node-list">
                      {workChecks.map((c) => (
                        <li key={c.id} className="cl-node-item">
                          <div className="cl-node-main">
                            <Link2 size={14} aria-hidden="true" />
                            <a
                              href={origin + c.source.path}
                              onClick={(e) => openSource(e, c.source.path)}
                            >
                              {c.source.title}
                            </a>
                            <span className="cl-badge cl-badge-neutral">
                              {c.via === "child" ? "Child" : "Linked"}
                            </span>
                          </div>
                          {renderStatusBadge(c.status)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="cl-lane-empty">
                      No readable child or linked issues were returned. If this
                      Epic has any, check Sources &amp; coverage for items that
                      could not be read.
                    </p>
                  )}
                </div>
              </details>
            )}

            <details
              id="coverage-details"
              ref={coverageRef}
              className="cl-surface cl-ledger"
              open={coverageOpen}
              onToggle={(e) => setCoverageOpen(e.currentTarget.open)}
            >
              <summary>
                <span>
                  Sources &amp; coverage ·{" "}
                  {partial ? "Partial coverage" : "All supported sources read"}
                </span>
                <ChevronRight size={16} className="cl-chevron" />
              </summary>
              <div className="cl-rv-detail-body">
                <p className="cl-coverage-meta">
                  Scanned {new Date(assessment.analyzedAt).toLocaleString()} ·{" "}
                  <strong>{assessment.counts.jira}</strong> linked issues and{" "}
                  <strong>{assessment.counts.page}</strong> Confluence pages
                  read · <strong>{assessment.counts.unsupported}</strong>{" "}
                  unsupported references ·{" "}
                  <strong>{assessment.counts.excluded}</strong> excluded above
                  the cap of {assessment.cap} per source type ·{" "}
                  <strong>{passedCount}</strong> checks aligned.
                </p>
                <p className="cl-coverage-meta">
                  ImpactTrail runs as <b>your Atlassian user</b>. A restricted or
                  incomplete source is reported as unable to verify, never as
                  passing.
                </p>
                {assessment.gaps.length > 0 && (
                  <div className="cl-gap-list">
                    {assessment.gaps.map((gap, idx) => (
                      <div key={idx} className="cl-rv-unverified">
                        <HelpCircle size={15} aria-hidden="true" />
                        <span>Unable to verify: {gap}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>

            <details className="cl-surface cl-ledger" id="connections">
              <summary>
                <span>
                  Source topology ({assessment.checks.length} linked sources)
                </span>
                <ChevronRight size={16} className="cl-chevron" />
              </summary>
              <div className="cl-rv-detail-body">
                <div className="cl-topology-graph">
                  <div className="cl-root-card">
                    <span className="cl-node-tag">
                      {isEpic
                        ? "ANALYSIS ROOT · JIRA EPIC"
                        : "ANALYSIS ROOT · JIRA CHANGE"}
                    </span>
                    <div className="cl-root-row">
                      <GitBranch size={16} aria-hidden="true" />
                      <a
                        href={origin + assessment.root.path}
                        onClick={(e) => openSource(e, assessment.root.path)}
                      >
                        {assessment.root.key}
                      </a>
                      <span className="cl-badge cl-badge-info">
                        Project {assessment.root.projectKey}
                      </span>
                    </div>
                  </div>
                  <div className="cl-branches-grid">
                    {(isEpic
                      ? [
                          ["Child issues", childChecks, Link2, "jira"],
                          ["Other linked issues", linkedChecks, Link2, "jira"],
                          [
                            "Confluence pages",
                            pageChecks,
                            FileText,
                            "confluence",
                          ],
                        ]
                      : [
                          ["Jira linked issues", jiraChecks, Link2, "jira"],
                          [
                            "Confluence pages",
                            pageChecks,
                            FileText,
                            "confluence",
                          ],
                        ]
                    ).map(([label, list, Icon, tone]) => (
                      <div key={label} className={`cl-branch-lane is-${tone}`}>
                        <div className="cl-lane-head">
                          <span className={`cl-lane-dot ${tone}`} />
                          <h3>{label}</h3>
                          <span className="cl-count-pill">{list.length}</span>
                        </div>
                        {list.length ? (
                          <ul className="cl-node-list">
                            {list.map((c) => (
                              <li key={c.id} className="cl-node-item">
                                <div className="cl-node-main">
                                  <Icon size={14} aria-hidden="true" />
                                  <a
                                    href={origin + c.source.path}
                                    onClick={(e) =>
                                      openSource(e, c.source.path)
                                    }
                                  >
                                    {c.source.title}
                                  </a>
                                </div>
                                {renderStatusBadge(c.status)}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="cl-lane-empty">
                            No readable {label.toLowerCase()} returned.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </details>

            {assessment.checks.length > 0 && (
              <details className="cl-surface cl-ledger">
                <summary>
                  <span>
                    Technical details: checks and rules (
                    {assessment.checks.length})
                  </span>
                  <ChevronRight size={16} className="cl-chevron" />
                </summary>
                <div className="cl-ledger-rows">
                  {assessment.checks.map((c) => (
                    <div key={c.id} className="cl-ledger-row">
                      <div className="cl-ledger-main">
                        <code>{assessment.root.key}</code>
                        <span>→</span>
                        <a
                          href={origin + c.source.path}
                          onClick={(e) => openSource(e, c.source.path)}
                        >
                          {c.source.title}
                        </a>
                      </div>
                      <div className="cl-ledger-detail">
                        {renderStatusBadge(c.status)}
                        <code className="cl-rule-code">{c.rule}</code>
                        <span className="cl-ledger-text">
                          {" "}
                          — {c.status.replaceAll("_", " ")}: {c.explanation}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </section>

      {(!activeFindingId ||
        (!findings.some((f) => f.id === activeFindingId) &&
          !aiGaps.some((g) => g.findingId === activeFindingId))) &&
        renderDraftSection()}

      <footer className="cl-footer">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          Coverage is limited to accessible direct Jira issue links and
          explicitly listed Confluence page IDs (up to 12 per source type).
          Findings support human engineering review; ImpactTrail never certifies
          safety or approves a change.
        </span>
      </footer>
    </main>
  );
}
