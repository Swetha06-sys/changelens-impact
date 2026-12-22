import React, { useEffect, useState } from "react";
import { invoke } from "@forge/bridge";
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

export function consentText(status) {
  return status?.tier === "paid"
    ? "Excerpts of this change and the linked sources you can access will be sent to Google Gemini."
    : "Free-tier key: AI runs only on ImpactTrail demo items (label changelens-demo-seed), because Google may use free-tier content to improve its products. Excerpts of this change and its linked sources will be sent to Google Gemini.";
}

export function useAi() {
  const [status, setStatus] = useState(null);
  const [consent, setConsent] = useState(false);
  const [busyKey, setBusyKey] = useState("");
  const [pending, setPending] = useState(null);
  const [results, setResults] = useState({});
  const [errors, setErrors] = useState({});

  useEffect(() => {
    let on = true;
    Promise.resolve()
      .then(() => invoke("aiStatus"))
      .then((s) => on && setStatus(s))
      .catch(() => on && setStatus({ enabled: false }));
    return () => {
      on = false;
    };
  }, []);

  async function run(key, fn, payload = {}) {
    if (busyKey) return null;
    setBusyKey(key);
    setErrors((e) => ({ ...e, [key]: "" }));
    try {
      const result = /** @type {any} */ (await invoke(fn, payload));
      setResults((r) => ({ ...r, [key]: result }));
      setStatus((s) =>
        s
          ? {
              ...s,
              usedToday:
                (s.usedToday || 0) +
                (typeof result?.calls === "number" ? result.calls : 1),
            }
          : s,
      );
      return result;
    } catch (e) {
      setErrors((x) => ({
        ...x,
        [key]: e?.message || "The AI request failed.",
      }));
      return null;
    } finally {
      setBusyKey("");
    }
  }

  async function runThen(key, fn, payload, after) {
    const result = await run(key, fn, payload);
    if (result && after) after(result);
    return result;
  }

  // Asks for consent once, at the moment of use, then runs the action.
  function request(key, fn, payload = {}, after = undefined) {
    if (busyKey || !status?.enabled) return null;
    if (!consent) {
      setPending({ key, fn, payload, after });
      return null;
    }
    return runThen(key, fn, payload, after);
  }

  function reset(key) {
    setResults((r) => {
      const next = { ...r };
      delete next[key];
      return next;
    });
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  function confirmPending() {
    const p = pending;
    setPending(null);
    setConsent(true);
    if (p) return runThen(p.key, p.fn, p.payload, p.after);
    return null;
  }

  function cancelPending() {
    setPending(null);
  }

  const hint = !status
    ? "Checking AI settings…"
    : !status.enabled
      ? "The AI assistant is off. An admin can enable it by adding an AI API key."
      : "";

  return {
    status,
    consent,
    busyKey,
    pending,
    results,
    errors,
    run,
    request,
    reset,
    confirmPending,
    cancelPending,
    hint,
    canUse: Boolean(status?.enabled) && !busyKey,
  };
}

export function AiConsentPrompt({ ai, forKey }) {
  if (!ai.pending || ai.pending.key !== forKey) return null;
  return (
    <div
      className="cl-ai-consent"
      role="alertdialog"
      aria-label="Confirm AI use"
    >
      <div className="cl-gap-alert">
        <ShieldAlert size={15} />
        <span>{consentText(ai.status)}</span>
      </div>
      <div className="cl-form-actions">
        <button
          type="button"
          onClick={ai.confirmPending}
          className="cl-btn cl-btn-primary"
        >
          <Sparkles size={15} />
          <span>Send and continue</span>
        </button>
        <button
          type="button"
          onClick={ai.cancelPending}
          className="cl-btn cl-btn-ghost"
        >
          <span>Cancel</span>
        </button>
      </div>
    </div>
  );
}

function Citations({ items, origin, openSource }) {
  if (!items?.length) return null;
  return (
    <div className="cl-ai-cites">
      <span className="cl-evidence-label">CITED SOURCES</span>
      {items.map((c) => (
        <a
          key={c.path}
          href={origin + c.path}
          onClick={(e) => openSource(e, c.path)}
          className="cl-evidence-link"
        >
          <span>
            {c.ref} · {c.title}
          </span>
          <ExternalLink size={12} />
        </a>
      ))}
    </div>
  );
}

export function AiResult({
  result = undefined,
  error = undefined,
  origin,
  openSource,
}) {
  if (!result && !error) return null;
  return (
    <div
      className="cl-ai-result"
      role="region"
      aria-label="AI-generated answer"
    >
      <div className="cl-ai-badge-row">
        <span className="cl-badge cl-badge-info">
          <Sparkles size={12} /> AI-generated
        </span>
        <small>
          AI suggestion based on the cited sources. It is not a verified
          engineering conclusion; confirm it yourself. Rule-based findings are
          listed separately.
        </small>
      </div>
      {error && (
        <div className="cl-gap-alert">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}
      {result?.kind === "explain" && (
        <>
          <p>
            <strong>{result.summary}</strong>
          </p>
          <p>{result.whyItMatters}</p>
          {result.nextSteps?.length > 0 && (
            <ul>
              {result.nextSteps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {result?.kind === "ask" && <p>{result.answer}</p>}
      {result?.kind === "risks" &&
        (result.risks.length ? (
          <ul>
            {result.risks.map((r, i) => (
              <li key={i}>
                <strong>{r.title}</strong> — {r.detail}
                <Citations
                  items={r.citations}
                  origin={origin}
                  openSource={openSource}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p>No additional risks are supported by the cited evidence.</p>
        ))}
      {result?.kind !== "risks" && (
        <Citations
          items={result?.citations}
          origin={origin}
          openSource={openSource}
        />
      )}
    </div>
  );
}

export function AiSection({
  ai,
  origin,
  openSource,
  findings = [],
  contextId = "",
  onContextChange = /** @type {(id: string) => void} */ (() => {}),
  inputRef = undefined,
  scope = "change",
}) {
  const [question, setQuestion] = useState("");
  const { status } = ai;
  const selected = findings.find((f) => f.id === contextId);
  const askKey = "ask:" + (selected ? selected.id : "change");
  const explainKey = selected ? "explain:" + selected.id : "";

  return (
    <section
      id="ai-assistant"
      className="cl-surface cl-rv-ai"
      aria-label="Ask ImpactTrail AI"
    >
      <div className="cl-section-header">
        <div>
          <span className="cl-kicker">AI ASSISTANT · OPTIONAL</span>
          <h2>Ask ImpactTrail AI</h2>
        </div>
        {status?.enabled && (
          <span className="cl-badge cl-badge-neutral">
            {status.usedToday || 0} of {status.dailyLimit} AI calls today
          </span>
        )}
      </div>

      {!status ? (
        <p className="cl-coverage-meta">Checking AI settings…</p>
      ) : !status.enabled ? (
        <div className="cl-info-banner">
          <Bot size={15} />
          <span>
            The AI assistant is off. Rule-based findings are unaffected. An
            admin can turn it on by adding an AI API key (see docs/AI_SETUP.md).
          </span>
        </div>
      ) : (
        <>
          <p className="cl-coverage-meta">
            AI suggestions are not verified conclusions. Source excerpts are
            sent to the AI provider only after you confirm, once per session.
            The AI never changes Jira.
          </p>

          <label className="cl-rv-field">
            <span>What do you want to ask about?</span>
            <select
              value={selected ? selected.id : ""}
              onChange={(e) => onContextChange(e.target.value)}
              disabled={Boolean(ai.busyKey)}
            >
              <option value="">The entire {scope}</option>
              {findings.map((f) => (
                <option key={f.id} value={f.id}>
                  Finding: {f.title}
                </option>
              ))}
            </select>
          </label>

          <div className="cl-form-actions" style={{ marginTop: "0.6rem" }}>
            {selected ? (
              <button
                type="button"
                disabled={!ai.canUse}
                onClick={() =>
                  ai.request(explainKey, "aiExplain", {
                    findingId: selected.id,
                  })
                }
                className="cl-btn cl-btn-primary"
              >
                {ai.busyKey === explainKey ? (
                  <Loader2 size={15} className="cl-spin" />
                ) : (
                  <Sparkles size={15} />
                )}
                <span>Explain this finding</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!ai.canUse}
                onClick={() => ai.request("risks", "aiRisks")}
                className="cl-btn cl-btn-primary"
              >
                {ai.busyKey === "risks" ? (
                  <Loader2 size={15} className="cl-spin" />
                ) : (
                  <Sparkles size={15} />
                )}
                <span>Suggest extra risks</span>
              </button>
            )}
          </div>
          {selected ? (
            <>
              <AiConsentPrompt ai={ai} forKey={explainKey} />
              <AiResult
                result={ai.results[explainKey]}
                error={ai.errors[explainKey]}
                origin={origin}
                openSource={openSource}
              />
            </>
          ) : (
            <>
              <AiConsentPrompt ai={ai} forKey="risks" />
              <AiResult
                result={ai.results.risks}
                error={ai.errors.risks}
                origin={origin}
                openSource={openSource}
              />
            </>
          )}

          <form
            className="cl-ai-ask"
            onSubmit={(e) => {
              e.preventDefault();
              if (ai.canUse && question.trim())
                ai.request(
                  askKey,
                  "aiAsk",
                  selected
                    ? { question, findingId: selected.id }
                    : { question },
                );
            }}
          >
            <input
              ref={inputRef}
              aria-label={
                selected
                  ? "Question about the selected finding"
                  : `Question about this ${scope}`
              }
              value={question}
              maxLength={500}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                selected
                  ? "e.g. What should I check first?"
                  : "e.g. Which sources still reference the old revision?"
              }
            />
            <button
              type="submit"
              disabled={!ai.canUse || !question.trim()}
              className="cl-btn cl-btn-primary"
            >
              {ai.busyKey === askKey ? (
                <Loader2 size={15} className="cl-spin" />
              ) : (
                <Send size={15} />
              )}
              <span>Ask</span>
            </button>
          </form>
          <AiConsentPrompt ai={ai} forKey={askKey} />
          <AiResult
            result={ai.results[askKey]}
            error={ai.errors[askKey]}
            origin={origin}
            openSource={openSource}
          />
        </>
      )}
    </section>
  );
}
