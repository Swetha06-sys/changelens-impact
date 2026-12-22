# Devpost summary (draft)

Draft text for the Codegeist 2026 submission. Edit anything that is not true for you. Do not claim a bonus category the app does not have.

## Tagline

Check an engineering change against its linked Jira issues and Confluence pages, and see what still needs a decision before it ships.

## Inspiration

In engineering teams, a change lives in one Jira ticket or Epic while its test plans, validation tasks and architecture decisions live in other tickets and Confluence pages. When the change moves from revision A to revision B, nobody can easily tell whether the test plan still covers A, an approved decision still points at A, or a validation task has no owner.

## What it does

Open a ticket or Epic and ImpactTrail reads the linked work and pages as the current user. It reports three kinds of verifiable gaps:

- a test plan that references an older revision,
- an approved decision that references an older revision,
- a validation task with no assignee.

Every finding shows its evidence and links to its source. Missing or unreadable sources are shown as "unable to verify" and are never counted as passing, and a result with no findings is never presented as an approval. You can draft a follow-up ticket from a finding, edit it, and confirm it. Nothing is created in Jira until you do.

An Epic gets the same panel with its child and linked issues, plus an Epic report page that rolls up readiness across a project.

An optional AI assistant looks for gaps the fixed rules cannot catch (for example a test plan whose limits conflict with the change's stated values). Each suggested gap must quote two different sources word for word; ImpactTrail checks the quotes exist and a second AI pass reviews them, and the result is still labelled an unverified suggestion. The assistant also explains a finding, answers a question about one finding or the whole change, suggests extra review points and drafts ticket text. It uses only the supplied evidence, cites its sources, is labelled as not a verified conclusion, asks for consent before sending anything, and never changes Jira.

## How we built it

- **Forge app** with an issue panel, a work item action, a project page for Epic reports, and a global page for demo setup.
- **Deterministic rule engine** for the three checks, so findings are repeatable and explainable. The AI is not involved in them. AI-found gaps run after them and are kept in a separate, labelled section.
- **React UI** with a shared design across the panel, the Epic report and demo setup.
- **Guardrails:** human-confirmed Jira writes, duplicate protection through Forge key-value storage, a daily AI call limit, and AI answers discarded when they cite no valid source.
- **Tests:** 70 automated tests, including browser-simulated UI tests with fictional data.

## Challenges

- Keeping findings honest: treating "could not read" as "unable to verify" rather than a pass.
- Keeping AI answers grounded: every claim must cite a numbered source, and uncited claims are dropped.
- Jira decides per project whether the toolbar button next to Create appears, so there is also a menu entry that always works.

## What's next

- AI actions on the Epic report page.
- Saving "reviewed" decisions back to Jira.
- More rules beyond revision and ownership checks.

## Honest limits

- Checks cover supported, accessible, linked artifacts only. An assignee confirms responsibility, not that a test ran.
- AI output is an inference to verify. The free-tier Gemini key is restricted to items labelled `changelens-demo-seed`.
- The app declares an outbound domain for the AI, so it is not eligible for the Runs on Atlassian badge. It has no Rovo agent, MCP server, Teamwork Graph usage or Marketplace listing.
- All demo data is fictional.

## Built with

Atlassian Forge, Jira, Confluence, React, Node.js, Google Gemini (optional).

## Try it

See [JUDGE_GUIDE.md](JUDGE_GUIDE.md) for install and a five-minute walkthrough. The installation link is not generated yet (see [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md)).
