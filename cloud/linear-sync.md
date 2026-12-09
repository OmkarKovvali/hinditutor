# Linear + Greptile + Blaxel/Modal Integration Guide

## 1. Greptile (2nd-Model Automated PR Reviewer — 500 Free Credits)
1. Redeem your YC Greptile deal and install the **Greptile GitHub App** on `OmkarKovvali/hinditutor`.
2. Greptile automatically reads `greptile.json` at the repo root—every agent or collaborator PR gets reviewed against `AGENTS.md` before you look at it.

## 2. Linear (Phone Kanban Board + GitHub Auto-Sync)
1. In Linear → **Settings → Integrations → GitHub**, connect `OmkarKovvali/hinditutor`.
2. Enable auto-transitions:
   - PR opened referencing `HIN-XX` → moves issue to **In Review**
   - PR merged → moves issue to **Done**
3. Keep Linear descriptions short (goal + `owned_paths` + acceptance check); keep technical specs and contracts in git (`AGENTS.md` + `packages/contracts/`).

## 3. Dispatching Cloud Waves + Phone Pings
Write tickets in `tickets/TXX-*.md` with YAML frontmatter:
```yaml
---
id: T05
status: ready
depends_on: [T04]
owned_paths: [packages/web/]
---
```
Preview the next runnable wave (zero cost):
```bash
node cloud/wave_runner.mjs --dry-run
```
Run the wave in parallel cloud containers + ping your phone on completion:
```bash
TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... node cloud/wave_runner.mjs
```
*(Or swap the Modal command in `cloud/wave_runner.mjs` to your **Blaxel** sandbox CLI once redeemed from your YC credits!)*

## 4. Inviting a Collaborator (2-Minute Onboarding)
1. Invite them to GitHub + Linear.
2. They clone the repo (or open in GitHub Codespaces using `.devcontainer/devcontainer.json`), run `npm run dev`, and open **`http://localhost:3000/?canvas=1`** — works immediately with **zero API keys** via Mock Relay mode!
3. Before opening a PR, they run `npm run verify && npm run test:e2e`.
