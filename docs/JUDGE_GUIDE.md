# Live walkthrough and acceptance test

Prerequisites: [install](../README.md), create demo data with the [setup wizard](DEMO_SETUP.md), and provide the actual root URLs and sandbox access privately. An install link alone grants neither project nor space permissions.

## Where to find ImpactTrail in Jira

| Where | How |
|---|---|
| **Epic Reports** | Project sidebar → **ImpactTrail Epic Reports** |
| **Toolbar button** | Click **ImpactTrail** next to **Create**. The panel opens below the toolbar and stays hidden until clicked. Jira shows this button per project |
| **Modal** | Top-right `•••` beside Share → **ImpactTrail Impact Review** |

Jira decides per project whether the ImpactTrail toolbar button (next to **Create**) is shown, and an app cannot force it. On the owner's `AH` project it appears on every ticket; on the `DEMO` project it does not. If the button is missing, use any of the locations above, which always work.

## Install on your own site

1. Open the [installation link](https://developer.atlassian.com/console/install/2f029425-4583-41ea-aa94-076512081dec?signature=AYABeGk1pAv%2FCWyIMhK1xD5j7OEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbQzG9DF%2F3Ya3AX7mdMYLAQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNidTCPqmDly%2FKf8QQIBEIA7A8HYzGWNo91AIL%2B6yNKQDmEn39e%2FM2L0OBOLfvjBq3eAK0RErNtusGMy%2BtkGfcOEavQ8yK2M8zw%2BU%2FcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGHaswS6aFuT9yX9AL%2BbFxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMJAJ%2FBH9UhwCGPf6bAgEQgDue9VNCLKZz0pMVSaGyMy4LCyejgbcY8tufPNSrm%2B0lAN6yIYImWrKMLePvJ60g1ykAiuywHwoFx4ZYFgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaCjmsJo3lc7rjMQXiwwTL4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyN5vgskpvQtGs8SrQCARCAO6GtNKRUo5MMuNGcSc720pbh0%2Bj1ANeb7w2e8XOIZ74vzscOI%2BXH%2F2xwYtCqblvLPmbCp96Mw9vc8E8UAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEXdXoCY%2BZBjlEpNGdNCoIX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8oxSY2HMKuOhtRF6lR0ZkGLVKLMbuF6vPfSrNG2GTvSqsjKZIiEasTKLuLTXpby9q%2FTZfb%2Fnl9wVmpR%2F5lTcBQYY%3D&product=jira&product=confluence) and sign in as a site admin.
2. Choose your Jira and Confluence site and install. Jira is required; Confluence is needed for the page checks.
3. Open **Apps → ImpactTrail Demo Setup**, choose a project and a space, select scenarios and click **Confirm & Create**. This creates fictional items only.
4. Follow the core flow below. An install link alone grants no project or space permissions, so use a project and space you can edit.

## Core flow (about 5 minutes)

| Step | Action and expected observation |
|---|---|
| 1 | Open **ImpactTrail Epic Reports**. A summary (Epics tracked, Need review, Aligned, Partial, Sources checked) sits above the Epic list; Epics with findings sort first, and each Epic expands with **View details**. |
| 2 | Expand `CORP-EPIC-01` with **View details**. The release brief lists what changed, what needs a decision (cited sources) and who owns validation. |
| 3 | Open a cited Confluence page and confirm it references the older revision. |
| 4 | Expand a finding with **View details**, then click **Create follow-up…**. Pick the issue type and link type, edit the draft and click **Create follow-up**. Nothing is created until that second click. Open the returned issue and verify the link. If linking fails, use **Retry linking**; the same key is reused. |
| 5 | Assign an owner to the unassigned validation ticket and click **Refresh Epic report**. That finding clears; the others remain. |
| 6 | Expand `CORP-EPIC-05`. Expect no findings and the scoped no-findings message, not "safe". |

## AI assistant (only if the key is configured)

On the issue panel for a demo Epic (the **ImpactTrail** toolbar button, or top-right `•••` → **ImpactTrail Impact Review**): run **Analyze impact**. The rule-based findings appear at once. If AI is configured, a consent prompt then appears once; confirm it and an **AI-found gaps** section lists deeper gaps the fixed rules cannot catch. Each AI-found gap shows two word-for-word quotes with links to their sources, says whether a second AI pass reviewed it, and is labelled an unverified suggestion. Expand any finding with **View details**, click **Ask AI**, then **Explain this finding**. You can also type a question about that finding or the entire change, click **Suggest extra risks**, or open **Create follow-up… → Draft with AI**. The classic **Demo A** (Battery Cooling Sensor) scenario is seeded with two conflicts no rule can catch (the change allows 85 C but the test plan only covers 70 C, and the CAN bus speed differs, 500 against 250 kbit/s), so the AI-found gaps section has something real to find. Scenarios created before this change do not contain them. AI works only on items created by the demo setup (label `changelens-demo-seed`) and is optional: the rule-based findings work without it. If AI says the model is busy, wait a minute and retry.

Expected: answers are labeled AI-generated, each lists cited sources that open the real Jira or Confluence item, and nothing is created in Jira until you click **Create follow-up**. On a free-tier key the AI refuses any item without the `changelens-demo-seed` label; that refusal is expected behavior.

**Cost and data note for the owner:** anyone who installs the app uses the owner's API key. Judges' clicks spend from it and send excerpts of the demo items to Google. If that is not acceptable, remove the key before sharing the install link; the rule-based features work without it.

## Permission check

Test as a second user who can edit the root but cannot read one of its pages. Verify the panel omits the page title and content, marks coverage partial, preserves other findings, and disallows a follow-up from the denied evidence. Record actual results, timing, site/environment and test date in the implementation status before sharing.
