# AI assistant setup (OpenAI-compatible endpoint, Google Gemini)

The AI assistant is **optional**. With no key set, ImpactTrail makes no AI calls and the rule-based findings work as before.

**Current state (December 17, 2026):** AI is **on** in production. The key is in `.env` and was pushed to Forge with `npm run env:sync`.

## What it does

| Action | Where | Writes to Jira? |
|---|---|---|
| Explain this finding | AI assistant section, with a finding selected (or **Ask AI** on a finding) | No |
| **AI-found gaps** | Runs automatically after **Analyze impact**, once you confirm the consent prompt (re-analyzing runs it again) | No. Read-only; uses **two** AI calls (propose, then review), both counted against the daily limit. Each gap must quote two different sources word for word, and ImpactTrail checks the quotes exist. |
| Suggest extra risks | AI assistant section, with "The entire change" selected | No |
| Ask a question | AI assistant section, about the entire change or one selected finding | No |
| Draft with AI | Inside the follow-up form | No. It only fills the editable fields. A ticket is created only when you click **Create follow-up**. |

Every AI answer is labeled as AI-generated. The model may cite only the numbered sources ImpactTrail sends it (S0, S1, ...). Any claim without a valid citation is dropped before you see it.

## Where the key lives: `.env`, pushed to Forge

You keep the key and settings in **`.env`** in the project folder (git-ignored). The code only refers to the variable names (`process.env.OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `AI_TIER`, `AI_DAILY_LIMIT`).

Forge does **not** read `.env` itself, and the key is deliberately not compiled into the code that gets uploaded. A small command copies `.env` into Forge's encrypted environment variables:

```powershell
cd "C:\Users\SDHANA16\OneDrive - azureford\Desktop\ImpactTrail"
npm.cmd run env:sync      # push .env into the Forge production environment
npm.cmd run env:deploy    # same, then redeploy so it takes effect
```

To change the key or any setting: edit `.env`, then run `npm.cmd run env:deploy`. Values are never printed. Only the five settings below are pushed; anything else in `.env` is ignored, and empty values are skipped.

**Heads up:** this folder syncs to your company OneDrive, so `.env` (with the key) is synced too. The key was also pasted into a chat earlier, so replace it with a new one when you can: put the new value in `.env`, run `npm.cmd run env:deploy`, then delete the old key in Google AI Studio.
## Configuration

The deployed app reads **Forge environment variables**, which `npm run env:sync` fills from `.env`. The local scripts below also read `.env`.

| Variable | Meaning | Value in use |
|---|---|---|
| `OPENAI_API_KEY` | API key (encrypted in Forge) | set from `.env` |
| `OPENAI_BASE_URL` | OpenAI-compatible base URL. Must be on `generativelanguage.googleapis.com`, the only host the manifest allows. | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `OPENAI_MODEL` | Model ID | `gemini-3.5-flash-lite` |
| `AI_TIER` | `free` or `paid` | `free` |
| `AI_DAILY_LIMIT` | Maximum AI calls per site per day (1-500) | default `40` |

### Free tier versus paid

| | `AI_TIER=free` (default) | `AI_TIER=paid` |
|---|---|---|
| Who can use it | Only on items labeled `changelens-demo-seed` (everything the demo wizards create) | Any item the user can read |
| Why | Google may use free-tier content to improve its products and let reviewers read it | Paid-tier content is not used that way, per Google's terms |
| Cost | $0, with rate limits | Billed per token to your Google account |

If you switch to a paid key, also set `AI_TIER=paid` in `.env` and run `npm.cmd run env:deploy`. Do not set `paid` while using a free key.

### Why `gemini-3.5-flash-lite`

`gemini-flash-latest` returned "high demand" (HTTP 503) repeatedly during testing. The Flash-Lite models answered immediately, and a pinned name will not change behavior before judging. `gemini-3.6-flash` spent its output budget on internal reasoning and returned empty answers, so avoid it unless you raise the token limit.

### Change a setting

Edit the value in `.env` (for example `OPENAI_MODEL=gemini-3.1-flash-lite`), then run `npm.cmd run env:deploy`.

To turn AI off: clear the value in `.env`, then run `npx.cmd forge variables unset OPENAI_API_KEY -e production` and redeploy (`env:sync` skips empty values, so it does not remove a key by itself).

## Local scripts

They read `.env` (copy `.env.example` if you do not have one).

```powershell
$env:NODE_USE_ENV_PROXY='1'   # needed behind the corporate proxy
node scripts/ai-smoke.js      # fictional evidence; runs explain, risks, draft, ask
node scripts/ai-probe.js gemini-3.5-flash-lite gemini-3.1-flash-lite   # which models respond
```

Both scripts never print the key.

## Data and cost you accept

- **Data leaves Atlassian.** Excerpts (up to about 1,200 characters per source) of the change and its linked Jira and Confluence sources the current user can read are sent to Google, only after the user confirms a consent prompt shown at the point of use (once per session). Names and emails are not sent; validation owners are reduced to "assigned" or "unassigned".
- **Linked pages are not labeled.** The free-tier gate checks the root item's label. A demo item that links to a non-demo page would still send that page's excerpt, so keep demo items linked only to demo pages.
- **Cost.** A free-tier key is $0 with rate limits. A paid key bills your Google account; set a spend cap at Google too. The in-app daily limit is a backstop, and its counter is best-effort, not atomic.
- **Shared key.** Everyone who uses the installation spends from this key, including judges.
- **Runs on Atlassian.** Outbound access to `generativelanguage.googleapis.com` makes the app ineligible for that badge.
- **Provider busy.** If Google returns 503, ImpactTrail retries once, then shows "The AI model is busy right now". Try again in a minute.
- **Prompt injection.** Source text is quoted and the model is told not to obey it, which lowers but does not eliminate the risk of a model following planted text. AI output never writes to Jira.

## Not covered

The AI assistant is in the issue panel (including on Epics). The Epic Reports page has no AI actions yet. The AI actions have not yet been run inside the Jira UI.











