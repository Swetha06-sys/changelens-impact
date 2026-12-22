# ImpactTrail

> Forge app for Jira and Confluence that checks engineering changes against linked issues and pages, flags gaps with cited sources, and drafts human-confirmed follow-ups.

Repository: `changelens-impact`. Built for Atlassian Codegeist 2026 in the **Apps for Software Teams** category (confirm the final category before submitting).

**Try it:** [install ImpactTrail on your own Jira and Confluence site](https://developer.atlassian.com/console/install/2f029425-4583-41ea-aa94-076512081dec?signature=AYABeGk1pAv%2FCWyIMhK1xD5j7OEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbQzG9DF%2F3Ya3AX7mdMYLAQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNidTCPqmDly%2FKf8QQIBEIA7A8HYzGWNo91AIL%2B6yNKQDmEn39e%2FM2L0OBOLfvjBq3eAK0RErNtusGMy%2BtkGfcOEavQ8yK2M8zw%2BU%2FcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGHaswS6aFuT9yX9AL%2BbFxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMJAJ%2FBH9UhwCGPf6bAgEQgDue9VNCLKZz0pMVSaGyMy4LCyejgbcY8tufPNSrm%2B0lAN6yIYImWrKMLePvJ60g1ykAiuywHwoFx4ZYFgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaCjmsJo3lc7rjMQXiwwTL4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyN5vgskpvQtGs8SrQCARCAO6GtNKRUo5MMuNGcSc720pbh0%2Bj1ANeb7w2e8XOIZ74vzscOI%2BXH%2F2xwYtCqblvLPmbCp96Mw9vc8E8UAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEXdXoCY%2BZBjlEpNGdNCoIX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8oxSY2HMKuOhtRF6lR0ZkGLVKLMbuF6vPfSrNG2GTvSqsjKZIiEasTKLuLTXpby9q%2FTZfb%2Fnl9wVmpR%2F5lTcBQYY%3D&product=jira&product=confluence). Then follow the [judge guide](docs/JUDGE_GUIDE.md): create the fictional demo items from **Apps → ImpactTrail Demo Setup**, open the change, click **ImpactTrail**, and run **Analyze impact**.

ImpactTrail helps an engineering team see what still needs a decision before a change ships. Open an Epic or change in Jira and it compares the proposed revision with the linked Jira tickets and Confluence pages, flags verifiable gaps with cited sources, and drafts a follow-up for you to review before anything is created. A result without findings is never treated as an approval.

- **Two layers of findings.** Fixed rules always run first and need no AI: a test plan on an older revision, an approved decision on an older revision, a validation ticket with no assignee. When AI is configured, **Analyze impact** then asks the AI for **AI-found gaps** the rules cannot catch, shown in a separate, clearly labelled section. Three checks: a test plan on an older revision, an approved decision on an older revision, a validation ticket with no assignee.
- **An optional AI assistant** (your own OpenAI-compatible key, Google Gemini) finds **AI-found gaps** (conflicts the fixed rules cannot catch), explains findings, suggests extra review points, answers questions and drafts ticket text. Every suggested gap must quote two different sources word for word; ImpactTrail checks the quotes exist, a second AI pass reviews them, and they are still shown as unverified suggestions. It cites only supplied sources, never writes to Jira, and is off until you add a key. See [docs/AI_SETUP.md](docs/AI_SETUP.md).
- Production code calls Jira and Confluence through Forge as the current user. The included fixtures run locally and never appear as live evidence.

**Where it appears in Jira:** the project sidebar item **ImpactTrail Epic Reports**; on any Epic or ticket via the **ImpactTrail** button next to **Create** (the panel stays hidden until you click it, where Jira shows the button); and from the top-right `•••` menu as **ImpactTrail Impact Review**.

## Format your own Epic or ticket

ImpactTrail does not infer meaning from a title. It reads only what is written down and linked:

- the **description** of the ticket or Epic you open,
- the **Jira issues linked** to it (and the **child issues**, for an Epic),
- the **Confluence pages whose IDs you list** in the description.

Items created by the demo setup already follow this format. For your own, use the templates below. Put each field on its own line, as normal text (not inside a macro, table or panel).

**1. Change description** (the ticket or Epic you analyze):

```text
Component: Battery Cooling Sensor
Current Revision: A
Proposed Revision: B
Confluence Page ID: 1015809
Confluence Page ID: 1015811
```

**2. Test plan page** (listed above by ID):

```text
Artifact Type: Test Plan
Component: Battery Cooling Sensor
Referenced Revision: A
```

**3. Decision page** (listed above by ID):

```text
Artifact Type: Decision
Component: Battery Cooling Sensor
Decision Status: Approved
Approved Revision: A
```

**4. Validation task:** a Jira issue linked to the change (or a child of the Epic) with the label `changelens-validation`. ImpactTrail checks only whether it has an assignee.

Rules that matter:

| Field | Rule |
|---|---|
| `Component` | Must appear exactly once. Compared without regard to case, so it must match across the change and each page. |
| Revisions | Letters and digits only, no spaces or dots: `B`, `REV2` and `THERMALV2` work; `1.2` and `rev 2` are treated as malformed. |
| `Confluence Page ID` | One line per page. The ID is the number in the page URL (`pageId=1015809`). Links, mentions and attachments are not followed. |
| `Decision Status` | Only `Approved` decisions are checked. `Rejected` and `Superseded` are skipped. |
| Limits | Up to 12 Jira issues and 12 pages are read per analysis. |

What you will see:

| Situation | Result |
|---|---|
| Change proposes `B`, test plan says `A` | Finding **Test plan revision differs**, with the component and both revisions as evidence. |
| Linked validation task has no assignee | Finding **Validation owner missing**. |
| All revisions match | **No findings in the sources checked**, with a note that this is not an approval or a safety conclusion. |
| `Component` or `Proposed Revision` missing from the description | **Change details unavailable**; revision checks report *unable to verify*. |
| A value is malformed or a field repeats (for example `Proposed Revision: 1.2`) | That check reports *unable to verify*. It is counted in the summary and listed under **Sources & coverage**. |
| A listed Confluence page cannot be opened as you | *Unable to verify*, and the result is marked **partial**. |
| A page has no `Artifact Type` line | *Unable to verify* (its role is unclear). A different type, for example `Artifact Type: Design`, is treated as context only and never produces a finding. |

Missing or unreadable sources are never treated as passing. The AI assistant works on this same evidence, and a free-tier key only runs on items labelled `changelens-demo-seed` (see [AI assistant](#ai-assistant)).

## Local development (Windows PowerShell)

Use Node.js 24 and npm. From this folder:

```powershell
npm.cmd ci
npm.cmd run fixture
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

The fixture command prints the two fictional assessments. For an interactive local UI, run `npm.cmd run preview` and open <http://127.0.0.1:4173/>. Choose scenario A or B and click **Analyze impact**. Evidence and follow-ups are fictional and reset when the preview server restarts. To use the panel with real Jira data, install the app on a test site.

## Register and install on an authorized sandbox

1. Select the app-owning Atlassian developer account and a sandbox with Jira and Confluence on the **same site**. You need app-install admin rights or help from an admin. Sign in manually using `npx.cmd forge login`; never put tokens in this repository or chat.
2. With the owner's approval, run `npx.cmd forge register` from this folder; give the new app the name `ImpactTrail`. Confirm that `manifest.yml` now contains the registered app ID in place of the all-zero placeholder. For an existing app, use its owner-supplied app ID only with authorization.
3. Run `npm.cmd run build`, then `npx.cmd forge lint` and `npx.cmd forge deploy -e development`. Install with `npx.cmd forge install -e development`, choosing the approved site and Jira first. Add the Confluence app connection via `npx.cmd forge install -e development --product confluence --site YOUR-SITE.atlassian.net` (use the current CLI prompts if it offers the optional app during initial installation). Accept the listed scopes only on the approved site.
4. Open an Epic or ticket and use one of the placements above. Grant user consent if prompted and click **Analyze impact**. Follow [demo setup](docs/DEMO_SETUP.md) and the [judge guide](docs/JUDGE_GUIDE.md).
5. After scope, egress or compatibility changes, deploy and upgrade the installation with admin consent (`forge install --upgrade`). For judge distribution, separately approve a production deployment, enable sharing in Developer Console, configure the required Jira and optional Confluence connection, and test the generated installation link with an independent admin. No installation link has been generated yet.

## AI assistant

Off until a key is set. Put `OPENAI_API_KEY` and the related settings in `.env` (git-ignored; copy `.env.example`), then run `npm run env:deploy`. That pushes them into Forge as environment variables (the key encrypted) and redeploys, because Forge does not read `.env` itself. The code only refers to the variable names. Settings, cost and data notes are in [docs/AI_SETUP.md](docs/AI_SETUP.md). Never commit `.env`. A free-tier key only works on items labeled `changelens-demo-seed`.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Panel missing | Development environment/site, Jira installation, new issue view, edit permission and issue actions. |
| Root cannot be read | Open the issue directly as the same user; check consent, scopes and Browse Projects permission. |
| Page unavailable | Verify the numeric ID, current published page, same-site Confluence connection, space/page visibility and consent. Restriction, deletion and a wrong ID can look alike. |
| No pages checked | Put one `Confluence Page ID: 12345` line per page in the **root description**. Arbitrary URLs, remote links, mentions, attachments and page trees aren't enumerated. |
| Unable to verify | Use simple text paragraphs, headings or lists. Remove duplicate fields, macros, unsupported rich blocks, or malformed revisions. A single unsupported node makes the document unreadable. |
| Create rejected | Choose an available non-subtask type with no additional mandatory fields. Check create/link permissions and project configuration. |
| Issue exists, link uncertain | Open the returned key. Use **Retry linking**, which only links that issue. For unknown creation outcomes inspect Jira first; a reserved operation is never automatically recreated. |

See [architecture and workflow](docs/ARCHITECTURE_AND_WORKFLOW.md), [permission boundaries](docs/ARCHITECTURE.md), [implementation status](docs/IMPLEMENTATION_STATUS.md) and [submission checklist](docs/SUBMISSION_CHECKLIST.md).

### AI troubleshooting

| Symptom | What to check |
|---|---|
| AI section says it is off | `OPENAI_API_KEY` is empty in `.env`, or `npm run env:deploy` has not been run since you set it. |
| "Free-tier AI is limited to ImpactTrail demo items" | `AI_TIER` is `free` and the item lacks the `changelens-demo-seed` label. Use a demo item, or use a paid key with `AI_TIER=paid`. |
| "The AI model is busy right now" | The provider returned HTTP 503 under load. Wait a minute, or switch `OPENAI_MODEL` (see AI_SETUP.md). |
| "rejected the request" | The key, base URL or model is wrong, or the key was deleted at the provider. |
| "daily AI limit" | `AI_DAILY_LIMIT` (default 40) was reached for the site today. |


