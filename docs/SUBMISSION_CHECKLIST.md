# Codegeist 2026 submission checklist

[Official rules](https://codegeist2026.devpost.com/rules), last checked December 14, 2026: submission closes **December 22, 2026 at noon Pacific**. Re-check the rules, your eligibility and any employer permission before entering.

## Category and bonus claims

- **Category:** Apps for Software Teams (release-impact review and issue triage). The automotive scenarios are a second use case. An earlier plan named Apps for Specialized Industries; confirm the final choice before submitting.
- **Do not claim** Best Agents, Atlassian MCP, Teamwork Graph or Marketplace. The app has no `rovo:*` module, exposes no MCP server, uses no Teamwork Graph API, and has no Marketplace listing or review ticket.
- The AI assistant uses an external model through the owner's key. It is a feature, not a bonus-prize claim.
- The app is **not** eligible for the Runs on Atlassian badge because it declares an outbound domain. Do not claim the badge.

## Required before submitting

- [ ] Replace the API key that was pasted into a chat (see [AI_SETUP.md](AI_SETUP.md)) before sharing the install link (edit `.env`, run `npm run env:deploy`), or submit without AI and say so.
- [x] AI actions in Jira: **Explain this finding, Ask and Draft with AI** were run live on ticket `AH-2` on December 17, 2026 (cited answers, consent prompt shown first, draft left uncreated). **Not yet run on an Epic.**
- [ ] Run the [judge walkthrough](JUDGE_GUIDE.md) on fictional data, including an actual Jira write.
- [ ] Test with a second real user, including a page that user cannot read.
- [ ] Set Distribution to shareable in the Developer Console, generate the installation link, install it on a second account or site as a judge would, and supply setup steps and demo URLs. The Console shows "Not sharing" and one installation (the owner's). Draft form answers are in [DISTRIBUTION_FORM.md](DISTRIBUTION_FORM.md).
- [ ] Decide whether the shared install should have a key attached (judges spend from it and send demo excerpts to Google).
- [ ] Record the deployed workflow in under five minutes and upload a public YouTube video using only fictional or approved data.
- [ ] Write the Devpost description: Forge panel and Epic reports, current-user reads, deterministic findings, optional AI explanations and drafting, human-confirmed Jira action, and the limits below.
- [ ] Owner approves public material and submits before the deadline.

## Verification log (December 18, 2026)

Verified live in Jira with the owner's session (accessibility snapshots only):

- [x] v4.11.0 wording on seeded Epic `AH-6`: "Child & linked issues analyzed 2", with AH-8 and AH-7 both shown with a **Linked** badge.
- [x] A real child ticket (parent link to a real Epic) shows the **Child** badge: `DEMO-1` lists DEMO-2, DEMO-3 and the new `DEMO-4` as **Child**. DEMO-4 is a fictional task created for this check and can be deleted.
- [x] AI actions on an Epic in the live panel (`AH-6`): Explain this finding (consent first), Ask about the entire Epic, and Draft with AI all returned cited, AI-labelled results. The draft was cancelled, so nothing was created.

Still open:

- [ ] Panel layout checked visually in the real Jira panel width, including a narrow window.
- [ ] Second site or account: install works and AI uses the shared key.
- [ ] Key replaced and the old key deleted in Google AI Studio.

## State the limits honestly

- Findings cover supported, accessible, linked artifacts only.
- An assignee confirms responsibility, not that a test ran or passed. Deployment status is not checked.
- AI output is an inference, shown with citations, and is not a verified finding.
- Free-tier model content may be used by the provider, so AI is restricted to demo-labeled items.


