# ImpactTrail privacy policy

Last updated: December 22, 2026.

ImpactTrail is a Forge app for Jira and Confluence built for a hackathon. This page explains what it reads, what it stores and where data goes.

## What ImpactTrail reads

When a signed-in user opens ImpactTrail or clicks **Analyze impact**, the app reads, as that user and with that user's permissions:

- the Jira issue they are viewing, its linked issues and, for an Epic, its child issues,
- the Confluence pages whose IDs are listed in that issue's description.

It never reads anything the user cannot already see. Content the user cannot read is reported as "unable to verify".

## What ImpactTrail stores

ImpactTrail runs entirely on Atlassian's Forge platform and has no servers or databases of its own. It stores two kinds of records in Forge hosted storage:

- **Follow-up records:** a record, under a hashed key derived from the user's account ID, the issue and the finding, so that confirming the same follow-up twice does not create a duplicate. The record holds the created issue's ID and link state. It does not hold the account ID, name or email.
- **A daily AI call counter** per site.

ImpactTrail does not copy Jira or Confluence content into any storage of its own. Retention of Forge storage is controlled by Atlassian, including on uninstall; see Atlassian's Forge documentation.

## What ImpactTrail writes

ImpactTrail creates a Jira issue and a link only after the user reviews a draft and clicks confirm. It never changes Jira or Confluence on its own.

## The optional AI assistant

The AI assistant is off unless the app administrator configures an API key. When it is on, and only after the user confirms a consent prompt, ImpactTrail sends excerpts of the reviewed change and its linked sources (up to about 1,200 characters per source) to Google's Gemini API at `generativelanguage.googleapis.com`. Names and email addresses are not added to what is sent, but the excerpts are text from the user's own issues and pages, so they may contain whatever those contain.

With the free-tier key used in the hackathon build, the AI only runs on items labelled `changelens-demo-seed`, because Google may use free-tier content to improve its products. Do not use the AI on confidential content with a free-tier key.

ImpactTrail does not sell data, does not use it for advertising and does not send it to any other third party.

## Contact

Questions or requests: open an issue at https://github.com/Swetha06-sys/changelens-impact/issues.
