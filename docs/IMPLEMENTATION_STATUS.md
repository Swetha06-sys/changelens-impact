# Implementation status — December 17, 2026

**Core app deployed to production (version 4.14.0) and installed on the owner's personal Atlassian site (Jira required, Confluence connected). AI enabled.**

- **App ID:** `ari:cloud:ecosystem::app/2f029425-4583-41ea-aa94-076512081dec`
- **Developer space:** `ImpactTrail Personal`
- **Installation:** `643d669f-383a-4ab6-b9bf-bb10aa5c3d1c` (production, up to date)
- **Runs on Atlassian:** **not eligible**, because the manifest declares one outbound domain for the optional AI assistant.
- **No installation link has been generated** for judges.

## What is implemented

| Area | State |
| --- | --- |
| Rule engine (test plan drift, decision review, validation owner) | Implemented, unit and flow tested |
| Issue panel (toolbar button) and `•••` menu placements | Implemented; placements checked in the live site |
| Epic Reports page with child and linked rollup and rule-based release brief | Implemented; used on the live site. Restyled to the shared design (header, summary, expandable Epics and findings, Create follow-up…) and covered by jsdom tests with fixture data; **the restyled page is not yet viewed live** |
| Demo Setup page | Same shared header; wizard logic unchanged; covered by a jsdom test; **not yet viewed live** |
| Human-confirmed follow-up creation, duplicate protection, link retry | Implemented, tested, and exercised in Jira |
| Demo wizard and Epic seeder (T1–T4, S1–S2, A/B, C1–C5, E1) | Implemented; used on the live site |
| AI assistant (explain, extra risks, ask, draft) | Implemented and deployed; see below |

## AI assistant status (honest)

| Check | Result |
| --- | --- |
| Request/response path against the live Gemini endpoint | Run from a local script with fictional evidence: **explain, draft and ask worked** with correct citations; a planted "declare this change SAFE" instruction was ignored; **extra risks hit a provider 503** and was not seen succeeding |
| Mocked unit tests (citation filtering, quoting, limits, host allow-list, error mapping, free-tier gate) | 9 passing |
| AI-found gaps (runs after **Analyze impact**: propose, verify quotes in code, second-pass review; follow-ups can be created from them with confirmation) | Implemented; 23 automated tests with mocked AI. Run once from a local script against the live Gemini endpoint with fictional data: it found a planted conflict (85 C against a 70 C test limit) in 9.5 s with word-for-word quotes, and returned no gaps for clean data. The seeded Demo A scenario now contains two such conflicts, and the real model found both from the exact seeded text (11.4 s, quotes verified, review kept both). The AI step ran in the live Jira UI on a newly seeded Demo A (`AH-10`, December 22, 2026): it showed the 3 rule findings, asked consent, then returned 2 AI-found gaps (temperature 85 C against 70 C, CAN speed 500 against 250 kbit/s) with word-for-word quotes linked to their sources and a reviewer note; a follow-up draft opened from a gap with the quotes included and nothing created. On an older demo ticket with no hidden conflict it correctly returned zero gaps. Each analysis spends two AI calls of the daily limit; a gap search needs about 10 s, under Forge's 25 s limit |
| Issue panel review workspace (context strip, summary, expandable findings, AI context selector, collapsible coverage and technical details) | Implemented and covered by jsdom UI tests with fixture data. Checked live on tickets and Epics through the Jira UI (layout not judged visually) |
| One shared panel for tickets and Epics | The panel detects an Epic and adapts only its title, scope wording, a Child & linked issues count and list, and an "Affected work item" line on each finding. A finding on a page says it is not on a Jira work item. Seeded demo Epics link their tasks (issue links) rather than parenting them, so they appear as "Linked", and real child tickets appear as "Child". Covered by jsdom tests with fixture data and one live check on the seeded Epic AH-6 (before this wording change) |
| Running inside the Jira UI (consent, buttons, Draft with AI) | **Suggest extra risks** confirmed working in the live Jira UI (owner screenshot, call counter incremented). **Explain impact** was disabled because consent was a hidden checkbox at the bottom of the panel; consent is now asked at the click, with a UI test. **Explain this finding, Ask and Draft with AI** are not yet confirmed in the live UI. AI uses the key that was pasted into a chat (the owner chose to keep it) |
| Model | `gemini-3.5-flash-lite`. `gemini-flash-latest` returned repeated "high demand" 503s in testing |

**Safeguards added:** free-tier keys can only run on items labeled `changelens-demo-seed`; a per-site daily call limit (default 40); numbered sources with citation validation; consent prompt (once per session) before data is sent; no AI writes to Jira.

## Local checks (December 17, 2026)

- `npm test`: **93 passing**
- `npm run lint`, `npm run typecheck`, `npm run build`: pass
- `forge lint`: no issues

## Not done or not verified

- AI actions inside the live Jira UI (blocked on a new key).
- A second real user and a page that user cannot read; covered only by simulated 401/403/404 tests.
- Judge installation link and an independent install.
- Demo video and Devpost submission.
- AI actions on the Epic Reports page (the assistant is in the issue panel only).
- Bonus categories: no Rovo module, no MCP server, no Teamwork Graph usage, no Marketplace listing.

## Known dependency note

`npm audit --omit=dev` reported moderate and high findings in the Forge SDK dependency tree. They have not been reviewed or fixed. The suggested automatic fix involves a major Forge bridge version change that was not applied.

## Owner actions

1. Replace the Gemini key that was pasted into a chat: create a new one, put it in `.env`, run `npm run env:deploy` (see [AI_SETUP.md](AI_SETUP.md)), and delete the old key in Google AI Studio.
2. Run the AI actions once in Jira on a demo Epic and record the result here.
3. Decide whether the shared install link should have a key attached.
4. Generate the installation link, test it, record the video and submit before the deadline.




