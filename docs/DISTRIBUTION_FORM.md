# Distribution form: draft answers

Use these as starting text for the Developer Console **Distribution** page. Read each field before saving, and change anything that is not true for you. Sharing makes the app installable by anyone who has the link, so confirm that is what you want first.

## Facts to keep consistent

- **App:** ImpactTrail, a Forge app for Jira and Confluence. Compatible with Jira (required) and Confluence.
- **Purpose:** engineering-change impact review. It compares a proposed revision with linked Jira issues and referenced Confluence pages, lists verifiable gaps with cited sources, and drafts follow-up tickets that a person confirms before anything is created.
- **Data access:** reads Jira issues and Confluence pages as the current user. Writes to Jira only after an explicit confirmation click. Stores duplicate-protection records and an AI usage counter in Forge key-value storage.
- **External service:** an optional AI assistant sends excerpts of demo items to Google Gemini after the user confirms a consent prompt. The AI never changes Jira. The outbound domain is `generativelanguage.googleapis.com`.
- **Not claimed:** no Rovo agent, no MCP server, no Teamwork Graph, no Marketplace listing, and no Runs on Atlassian badge.

## Draft short description

ImpactTrail helps engineering teams see what still needs a decision before a change ships. It compares a proposed revision with linked Jira issues and Confluence pages, flags verifiable gaps with cited sources, and drafts follow-up tickets for a person to confirm.

## Draft longer description

Open a ticket or Epic and ImpactTrail reads the linked work and pages as you. It flags an older test-plan revision, an approved decision on an older revision, and a validation ticket with no owner. Every finding links to its source. Missing or unreadable sources are shown as "unable to verify" and are never counted as passing. A result with no findings is not an approval.

An optional AI assistant explains findings, answers questions and drafts ticket text. It is off unless an API key is configured, asks for consent before sending anything, cites its sources, and never changes Jira. Follow-up tickets are created only after you click confirm.

## Draft privacy and data notes

- ImpactTrail reads only what the signed-in user can read.
- With the AI assistant enabled, excerpts (up to about 1,200 characters per source) of the reviewed change and its linked sources are sent to Google Gemini after the user confirms. Names and emails are not sent.
- The demo build restricts AI to items labelled `changelens-demo-seed`, because free-tier provider content may be used to improve its products.
- The app stores follow-up records in Forge key-value storage under a hashed key derived from the user's account ID, the issue and the finding, plus a daily AI call counter. It stores no names or emails.

## Fields you must fill yourself

- Vendor or company name, support and privacy-policy URLs, and any contact email. Use your own; do not invent a company.
- Any acceptance of terms.
