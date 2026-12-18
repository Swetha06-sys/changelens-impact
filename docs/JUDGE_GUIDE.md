# Live walkthrough and acceptance test

Prerequisites: [install](../README.md), create demo data with the [setup wizard](DEMO_SETUP.md), and provide the actual root URLs and sandbox access privately. An install link alone grants neither project nor space permissions.

## Where to find ChangeLens in Jira

| Where | How |
|---|---|
| **Epic Reports** | Project sidebar → **ChangeLens Epic Reports** |
| **Toolbar button** | Click **ChangeLens** next to **Create**. The panel opens below the toolbar and stays hidden until clicked. Jira shows this button per project |
| **Modal** | Top-right `•••` beside Share → **ChangeLens Impact Review** |

Jira decides per project whether the ChangeLens toolbar button (next to **Create**) is shown, and an app cannot force it. On the owner's `AH` project it appears on every ticket; on the `DEMO` project it does not. If the button is missing, use any of the locations above, which always work.

## Install on your own site

1. Open the installation link supplied with the submission and sign in as a site admin.
2. Choose your Jira and Confluence site and install. Jira is required; Confluence is needed for the page checks.
3. Open **Apps → ChangeLens Demo Setup**, choose a project and a space, select scenarios and click **Confirm & Create**. This creates fictional items only.
4. Follow the core flow below. An install link alone grants no project or space permissions, so use a project and space you can edit.

## Core flow (about 5 minutes)

| Step | Action and expected observation |
|---|---|
| 1 | Open **ChangeLens Epic Reports**. A summary (Epics tracked, Need review, Aligned, Partial, Sources checked) sits above the Epic list; Epics with findings sort first, and each Epic expands with **View details**. |
| 2 | Expand `CORP-EPIC-01` with **View details**. The release brief lists what changed, what needs a decision (cited sources) and who owns validation. |
| 3 | Open a cited Confluence page and confirm it references the older revision. |
| 4 | Expand a finding with **View details**, then click **Create follow-up…**. Pick the issue type and link type, edit the draft and click **Create follow-up**. Nothing is created until that second click. Open the returned issue and verify the link. If linking fails, use **Retry linking**; the same key is reused. |
| 5 | Assign an owner to the unassigned validation ticket and click **Refresh Epic report**. That finding clears; the others remain. |
| 6 | Expand `CORP-EPIC-05`. Expect no findings and the scoped no-findings message, not "safe". |

## AI assistant (only if the key is configured)

On the issue panel for a demo Epic (the **ChangeLens** toolbar button, or top-right `•••` → **ChangeLens Impact Review**): run **Analyze impact**, expand a finding with **View details**, click **Ask AI**, then **Explain this finding** (confirm the one-time consent prompt). You can also type a question about that finding or the entire change, click **Suggest extra risks**, or open **Create follow-up… → Draft with AI**. AI works only on items created by the demo setup (label `changelens-demo-seed`) and is optional: the rule-based findings work without it. If AI says the model is busy, wait a minute and retry.

Expected: answers are labeled AI-generated, each lists cited sources that open the real Jira or Confluence item, and nothing is created in Jira until you click **Create follow-up**. On a free-tier key the AI refuses any item without the `changelens-demo-seed` label; that refusal is expected behavior.

**Cost and data note for the owner:** anyone who installs the app uses the owner's API key. Judges' clicks spend from it and send excerpts of the demo items to Google. If that is not acceptable, remove the key before sharing the install link; the rule-based features work without it.

## Permission check

Test as a second user who can edit the root but cannot read one of its pages. Verify the panel omits the page title and content, marks coverage partial, preserves other findings, and disallows a follow-up from the denied evidence. Record actual results, timing, site/environment and test date in the implementation status before sharing.
