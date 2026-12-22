# ImpactTrail — Architecture & End-to-End Workflow

**Product:** ImpactTrail — evidence-backed engineering change-impact review across Jira and Confluence  
**Findings:** Deterministic rules (no AI) always run first; **AI-found gaps** follow automatically after analysis, shown in a separate, unverified section  
**Assistant:** Optional AI explanations and ticket drafting through your own OpenAI-compatible key (Google Gemini)  
**Platform:** Atlassian Forge (`nodejs24.x`), one declared outbound domain (`generativelanguage.googleapis.com`)  
**UI stack:** React 19 + Lucide icons (Custom UI bundled with `esbuild`)

---

## 1. Executive Overview

In large engineering organizations, a component revision, API migration, schema change or program release lives in a **Jira Epic or change ticket**, while its **requirements**, **validation workstreams**, **test plans** and **architecture decisions (`ADR` / `RFC` / `ARB`)** live in separate Jira child/linked issues and Confluence pages.

ImpactTrail answers one question before sign-off: **what still needs a decision, and who owns the next step?**

It has two layers:

| Layer | Uses AI? | Purpose |
| --- | --- | --- |
| **Rule engine** (`src/domain.js`, `src/assessment.js`) | **No** | Finds verifiable gaps: test plan on an older revision, approved decision on an older revision, validation ticket with no assignee. Every finding cites its source. |
| **AI assistant** (`src/ai.js`) | **Yes, optional, off without a key** | Explains why a finding matters, suggests extra review points, answers questions, and drafts follow-up ticket text. Cites only sources ImpactTrail supplied. Never writes to Jira. |

ImpactTrail operates at two levels:

1. **Reports → Epics (`jira:projectPage` — *ImpactTrail Epic Reports*):** rolls up readiness across up to **12 Epics** in a project, traversing each Epic's child tickets (`parent = EPIC`), linked tickets and Confluence pages. Each Epic has a rule-based **release brief**: what changed, what needs a decision, who owns validation.
2. **Ticket and single Epic (`jira:issuePanel`, `jira:issueAction`):** the same analysis on one work item, with the AI assistant and human-confirmed follow-up creation.

---

## 2. System Architecture

### 2.1 Component and trust-boundary diagram

```mermaid
flowchart TB
  subgraph Browser["Atlassian Cloud browser (React 19 Custom UI)"]
    IP["Issue panel (toolbar button) / actions menu<br/>(ui/ChangeLensPanel.jsx + ui/ai.jsx)"]
    PR["Project page: Reports → Epics<br/>(ui/EpicReportPage.jsx)"]
    GS["Global page: Demo library<br/>(ui/DemoSeeder.jsx)"]
  end

  subgraph Forge["Atlassian Forge runtime (nodejs24.x)"]
    RES["Resolver and context guard<br/>(src/index.js)"]
    ER["Epic portfolio orchestrator<br/>(src/epic-report.js)"]
    AS["Bounded assessment service<br/>(src/assessment.js)"]
    DM["Pure rule engine and ADF parser<br/>(src/domain.js)"]
    FU["Human-confirmed follow-up service<br/>(src/followup.js)"]
    AI["AI assistant<br/>(src/ai.js)"]
    SD["Demo seeder<br/>(src/seeder.js)"]
    AD["Authorized product adapter — api.asUser()<br/>(src/atlassian.js)"]
  end

  subgraph Atlassian["Same-site Atlassian APIs and storage"]
    JIRA["Jira Cloud REST API v3"]
    CONF["Confluence Cloud REST API v2"]
    KVS["Forge KVS<br/>follow-up receipts, AI daily counter"]
  end

  subgraph External["Outside Atlassian (optional)"]
    LLM["Google Gemini<br/>OpenAI-compatible chat/completions"]
  end

  IP -->|"@forge/bridge invoke()"| RES
  PR -->|"@forge/bridge invoke()"| RES
  GS -->|"@forge/bridge invoke()"| RES

  RES --> ER
  RES --> AS
  RES --> FU
  RES --> AI
  RES --> SD

  ER --> AS
  AS --> DM
  AS --> AD
  FU --> AS
  FU --> AD
  FU --> KVS
  AI --> AS
  AI --> KVS
  SD --> AD

  AD -->|"api.asUser().requestJira"| JIRA
  AD -->|"api.asUser().requestConfluence"| CONF
  AI -.->|"excerpts only, after user consent"| LLM
```

The dotted line is the only path that leaves Atlassian. It is used only when an API key is configured and the user has confirmed the consent prompt shown the first time they click an AI action.

### 2.2 Forge manifest modules (`manifest.yml`)

| Module | Key | Where it appears | Purpose |
| --- | --- | --- | --- |
| `jira:projectPage` | `changelens-epic-report` | Project sidebar (**ImpactTrail Epic Reports**) | Epic readiness matrix, release brief, drill-down, inline follow-ups |
| `jira:issuePanel` | `changelens-panel` | Center column, added from **Add apps** | Single-item analysis, AI assistant, follow-ups |
| `jira:issueAction` | `changelens-action` | Top-right `•••` menu → **ImpactTrail Impact Review** | Same panel in a modal |
| `jira:globalPage` | `changelens-setup` | **Apps → ImpactTrail Demo Setup** | Dry-run, user-confirmed demo seeder |
| `function` | `resolver` | Forge backend | Context checks, orchestration, current-user API calls |
| `remotes` | `gemini-api` | Outbound only | The single external host the app may call |

Jira controls the toolbar next to **Create**; Forge cannot add a button there. The panel is hidden until its toolbar button is clicked, where Jira shows the button; the top-right `•••` menu entry always works.

---

## 3. Workflows

### 3.1 Rule-based analysis (Epic or ticket)

```text
[Epic Reports sidebar]            OR            [Single issue / Epic: ImpactTrail]
          │
          ▼
 1. DISCOVER ROOT(S)
    • Epic Reports: project Epics (`issuetype = Epic` OR label `changelens-epic`, cap 12)
    • Single issue: trusted issue ID from the Forge context
          │
          ▼
 2. ROLL UP EVIDENCE (api.asUser(): the caller's permissions apply)
    ├── Read Component, Current Revision, Proposed Revision from the root description
    ├── If Epic: child work items (`parent = EPIC`) via /rest/api/3/search/jql
    ├── Direct links (`fields.issuelinks`), cap 12 unique Jira items
    └── Confluence pages listed as `Confluence Page ID: <id>`, cap 12 pages
          │
          ▼
 3. EVALUATE THREE RULES (pure functions in src/domain.js)
    ├── TEST_REVISION_MISMATCH: test plan revision differs from Proposed Revision
    ├── DECISION_REVIEW: approved decision revision differs from Proposed Revision
    └── VALIDATION_OWNER_MISSING: `changelens-validation` ticket has no assignee
          │
          ▼
 4. RENDER
    ├── Findings, Aligned, Context and Unable to verify are kept separate
    ├── Restricted or unreadable sources become coverage gaps, never a green "safe"
    ├── An Epic with no completed alignment check shows "Insufficient evidence"
    └── Epic Reports adds the release brief (what changed / what needs a decision / who owns validation)
          │
          ▼
 5. HUMAN-CONFIRMED ACTION AND RE-VERIFY
    ├── Create follow-up… → edit summary and description → Create follow-up
    ├── Forge KVS reserves the operation (FAIL_IF_EXISTS) so a double click cannot duplicate it
    ├── Jira issue is created and linked; Retry linking repairs a failed link without a second issue
    └── Fix the source, click Re-analyze or Refresh, and the finding clears from fresh data
```

An assigned validation ticket means someone is responsible. ImpactTrail does not check that a test ran or passed, and it does not check deployment status.

### 3.2 Sequence: analyze, follow up, re-analyze

```mermaid
sequenceDiagram
  actor User as Reviewer
  participant UI as React Custom UI
  participant Res as Forge resolver
  participant Jira as Jira REST v3 (asUser)
  participant Conf as Confluence REST v2 (asUser)
  participant KVS as Forge KVS

  User->>UI: Open Epic Reports or the issue panel
  UI->>Res: invoke("epicReport") / invoke("analyze")
  Res->>Jira: Epic(s), child search, linked issues
  Res->>Conf: GET /wiki/api/v2/pages/{id}?body-format=atlas_doc_format
  Res-->>UI: Findings, aligned checks, coverage gaps

  User->>UI: Create follow-up…
  UI->>Res: invoke("draft", { findingId })
  Res->>Jira: Re-verify access, permissions, issue types, link types
  Res->>KVS: get(operationKey)
  Res-->>UI: Editable draft + version hash

  User->>UI: Create follow-up (confirmed)
  UI->>Res: invoke("create", { confirm: true, version, requestId })
  Res->>KVS: set(operationKey, pending, FAIL_IF_EXISTS)
  Res->>Jira: POST /rest/api/3/issue
  Res->>KVS: set(operationKey, unlinked + issueId)
  Res->>Jira: POST /rest/api/3/issueLink
  Res->>KVS: set(operationKey, linked)
  Res-->>UI: Created and linked issue key

  User->>Jira: Assign owner / update Confluence page
  User->>UI: Re-analyze
  UI->>Res: invoke("analyze")
  Res-->>UI: Updated results from fresh reads
```

### 3.3 AI assistant workflow

The AI never replaces the rules and never writes to Jira.

```text
 User clicks Explain this finding / Suggest extra risks / Ask / Draft with AI (a one-time consent prompt appears on the first click of the session)
          │
          ▼
 1. GATES (src/ai.js, before anything leaves Atlassian)
    ├── API key present?                       no  → "not configured", no request
    ├── Free-tier key and root not labeled `changelens-demo-seed`?  → refused, no request
    ├── Base URL host == generativelanguage.googleapis.com?          no → refused
    └── Daily counter (KVS) under AI_DAILY_LIMIT (default 40)?       no → refused
          │
          ▼
 2. BUILD EVIDENCE (re-runs the assessment as the current user)
    ├── Numbered sources S0…Sn: title, role, rule result, excerpt ≤ 1,200 characters
    ├── Owners reduced to "assigned" / "unassigned" / "unknown" (no names or emails)
    └── Every excerpt is JSON-quoted so source text cannot break out as an instruction
          │
          ▼
 3. CALL THE MODEL (POST {base}/chat/completions, JSON output, one retry on HTTP 503)
          │
          ▼
 4. VALIDATE THE ANSWER
    ├── Parse JSON; discard if unreadable
    ├── Map cited refs back to real sources; drop refs that do not exist
    ├── Drop any claim or risk without a valid citation
    ├── Strip inline [S1] markers; cap lengths; plain text only
    └── Labeled "AI-generated · inference, not a verified finding"
          │
          ▼
 5. USER DECIDES
    └── Draft with AI only fills the editable form. Jira creates the issue only when the reviewer clicks Create follow-up.
```

```mermaid
sequenceDiagram
  actor User as Reviewer
  participant UI as React Custom UI
  participant Res as Forge resolver
  participant AI as src/ai.js
  participant KVS as Forge KVS
  participant LLM as Gemini (OpenAI-compatible)

  User->>UI: Click "Explain this finding" and confirm the one-time consent prompt
  UI->>Res: invoke("aiExplain", { findingId })
  Res->>AI: runAi(explain)
  AI->>Res: assess(withEvidence) as the current user
  AI->>AI: key / free-tier demo-label / host / limit gates
  AI->>KVS: increment ai-usage:<date>
  AI->>LLM: POST chat/completions (system rules + quoted evidence)
  LLM-->>AI: JSON answer with refs
  AI->>AI: validate refs, drop uncited claims
  AI-->>UI: Explanation + cited sources
  Note over UI,Res: "Draft with AI" fills the form only. Create follow-up is a separate confirmed click.
```

---

## 4. Rule Specification and Data Contract

### 4.1 Structured source markers

| Artifact | Expected lines / labels | Purpose |
| --- | --- | --- |
| **Root Epic / change issue** (Jira description) | `Component: <Name>`<br/>`Current Revision: <Rev>`<br/>`Proposed Revision: <Rev>`<br/>`Confluence Page ID: <NumericID>` | Target component, proposed revision, explicit Confluence evidence |
| **Validation child / linked ticket** (labels) | `changelens-validation` (also `changelens-epic`, `changelens-requirement`) | Marks validation work that needs an owner |
| **Confluence test plan** (page body) | `Artifact Type: Test Plan`<br/>`Component: <Name>`<br/>`Referenced Revision: <Rev>` | Compared with the root |
| **Confluence decision / ADR** (page body) | `Artifact Type: Decision`<br/>`Component: <Name>`<br/>`Approved Revision: <Rev>`<br/>`Decision Status: Approved` | Flags approved decisions on an older revision (`Superseded` and `Rejected` are ignored) |
| **Demo data** (label) | `changelens-demo-seed` | Marks fictional demo items; required for AI on a free-tier key |

### 4.2 Rule truth table

| Rule | Severity | `finding` | `passed` | `unable_to_verify` |
| --- | --- | --- | --- | --- |
| `TEST_REVISION_MISMATCH` | Attention | Components match and `Referenced Revision != Proposed Revision` | Components match and revisions equal | Missing, repeated or non-alphanumeric revision; unreadable ADF; HTTP 401/403/404/5xx |
| `DECISION_REVIEW` | Review | `Approved`, components match, `Approved Revision != Proposed Revision` | `Approved`, components match, revisions equal | Missing or ambiguous status, component or revision; inaccessible page |
| `VALIDATION_OWNER_MISSING` | Attention | Label `changelens-validation` and `assignee === null` | Label present and `assignee.accountId` present | Assignee field not returned, or conflicting `changelens-*` role labels |

---

## 5. Permission, Privacy and Reliability Guardrails

1. **Caller authorization (`api.asUser()`):** every Jira and Confluence read and write runs as the signed-in user, never `asApp()`. Restricted items become generic `Unable to verify` gaps without leaking titles or content.
2. **One outbound domain, optional:** the manifest allows only `generativelanguage.googleapis.com`. With no key, no AI request is ever made. Declaring this domain makes the app **ineligible for the Runs on Atlassian badge**.
3. **Data sent to the model:** source excerpts (≤ 1,200 characters each, up to 12 Jira items and 12 pages plus the root) the current user can read. No names or emails; owners are reduced to "assigned" or "unassigned". Sent only after the user confirms a one-time, per-session consent prompt at the point of use.
4. **Free-tier protection:** Google's terms allow free-tier content to be used to improve its products. With `AI_TIER=free` (default), the AI refuses any root that lacks the `changelens-demo-seed` label. Linked pages are not labeled, so a demo item linking a non-demo page would still send that page's excerpt; keep demo items linked only to demo pages.
5. **Prompt-injection handling:** evidence is JSON-quoted and the system rules say never to obey it; the model can only cite supplied refs; uncited claims are dropped; output is plain text rendered through React. This lowers the risk but cannot guarantee a model never follows planted text.
6. **No AI writes:** AI actions are read-only. Draft with AI fills form fields only.
7. **Spend controls:** a per-site daily counter in KVS (default 40, max 500) is a best-effort, non-atomic backstop. Set a spend cap at the provider too. Everyone using the installation spends from the same key.
8. **Minimal storage (`storage:app`):** KVS holds follow-up receipts (`followup:<sha256>` with state, issue ID, link type, request ID) and the AI day counter (`ai-usage:<date>`). No descriptions, page bodies, prompts or answers are stored.
9. **Duplicate prevention and recovery:** `kvs.set(..., { keyPolicy: "FAIL_IF_EXISTS" })` allows one create per reviewer and finding. If the issue is created but the link fails, **Retry linking** repairs it without a second issue.
10. **Bounded execution and safe rendering:** 12 Epics per report, 12 Jira items and 12 pages per root, 32,000 extracted characters, 5,000 ADF nodes, depth 24. Source links are canonical paths only.
11. **Secrets:** the key lives in a git-ignored `.env`. `npm run env:sync` copies it into an encrypted Forge variable, because Forge does not read `.env` and the key is deliberately not compiled into the uploaded code. The code reads only `process.env.OPENAI_API_KEY`. It is never committed, logged or returned to the browser. Note that the project folder syncs to OneDrive, so `.env` syncs too.

---

## 6. Scopes, Egress and Configuration

| Scope | Why it is required |
| --- | --- |
| `read:jira-work` | Read the root, child and linked issues, permissions, issue types and link types |
| `write:jira-work` | Create user-confirmed follow-up tasks, link issues, run confirmed demo seeding |
| `read:page:confluence` | Read referenced test plan and decision pages (`atlas_doc_format`) |
| `read:space:confluence` | List spaces in the demo wizards |
| `write:page:confluence` | Create fictional demo pages when confirmed in the wizards |
| `storage:app` | Follow-up receipts and the AI daily counter |

| Egress | Value |
| --- | --- |
| `permissions.external.fetch.backend` | `remote: gemini-api` → `https://generativelanguage.googleapis.com` (`operations: fetch`) |

| Forge variable | Meaning | Value in use |
| --- | --- | --- |
| `OPENAI_API_KEY` | API key (encrypted), filled from `.env` by `npm run env:sync` | set; this key was pasted into a chat, so replace it |
| `OPENAI_BASE_URL` | OpenAI-compatible base URL, must be on the allowed host | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `OPENAI_MODEL` | Model ID | `gemini-3.5-flash-lite` |
| `AI_TIER` | `free` or `paid`; `free` enforces the demo-label gate | `free` |
| `AI_DAILY_LIMIT` | Calls per site per day | default `40` |

See [AI_SETUP.md](AI_SETUP.md) for the `.env` workflow and how to rotate the key.

---

## 7. Demo Walkthrough (about 2 minutes)

1. **Portfolio:** open **ImpactTrail Epic Reports**. Point to the summary (Epics tracked, Need review, Aligned, Partial, Sources checked), then use **View details** on an Epic and show the release brief.
2. **Finding:** on `CORP-EPIC-01` (`MT103V2 → ISO20022MX4`), show the unassigned SWIFT CBPR+ soak-test ticket, then open the Treasury reconciliation test plan and `RFC-412` to show both still reference `MT103V2`.
3. **AI explanation** (key configured): click **Ask AI** on an expanded finding, then **Explain this finding**, confirm the one-time consent prompt, and show the answer and its cited sources. Open **Create follow-up…** and click **Draft with AI** to show the filled draft.
4. **Human confirmation:** edit the draft, click **Create follow-up**, then open the new linked ticket.
5. **Re-verify:** assign an owner to the soak-test ticket, click **Refresh Epic report**, and show the finding clear.
6. **Baseline:** show `CORP-EPIC-05` with no findings and the human-review footer.

---

## 8. Verification Status and Limits

| Area | Status |
| --- | --- |
| Rule engine, follow-up creation, duplicate and partial-failure handling | Automated tests (93 passing) and exercised in the live Jira site |
| Placement as issue panel (toolbar button) and `•••` menu | Verified in the live Jira site |
| AI request/response path | Tested against the live Gemini endpoint from a local script with fictional data: explain, draft and ask worked; "suggest extra risks" hit a transient provider 503 |
| AI inside Jira (consent, buttons, Draft with AI) | **Suggest extra risks** confirmed working in the live Jira UI (owner screenshot). The consent used to be a checkbox at the bottom of the panel, which left Explain impact disabled; consent is now asked at the click (UI-tested). **Explain impact, Ask and Draft with AI** are not yet confirmed in the live UI |
| Epic Reports page | Rule-based release brief only; no AI actions there yet |
| Second-user and restricted-page behavior | Covered by automated tests with simulated 401/403/404; not yet tested with a second real user |
| Provider availability | Free-tier models can return HTTP 503 under load; the app retries once and shows a clear message |






