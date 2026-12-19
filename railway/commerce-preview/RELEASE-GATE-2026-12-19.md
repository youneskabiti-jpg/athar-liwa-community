# ATHAR launch evidence and unresolved gates

**Status: Demo preserved. Production remains closed to public onboarding and commerce.**

- The existing Railway deployment is commit `6de73bd2352bb33f600411b53547193ddc876f95` on `railway-candidate`. The public hostname contains “production”, but `/api/health` identifies it as a demo. Do not rename, relink, alter its volume, promote it, or change any credentials for the separate launch. The earlier ChatGPT Site is independently hosted; it is not a source database for the Railway deployment.
- The review candidate is `f400de224f66f4470b594ac29c4a37c90d4dd017`, a descendant of the Railway demo code in the same repository. It preserves the demo runtime and adds a separate, fail-closed SQLite runtime. Production mode rejects the existing Demo identities/origin/volume and starts empty. It does not expose the Demo UI or public onboarding; it is not an approved public launch candidate.
- Against the exact Demo revision on local Chromium, desktop geometry and a mobile touch viewport passed market browsing, Arabic RTL and language restore after reload, test seller registration/logout/login, the one-tap private judge workspace, unauthorized CRM denial, and bilingual marketing example. The exact revision passed 36 automated tests including adapter restart persistence. This is not physical Android/Safari verification and did not change the hosted Demo.
- The production review source passed 50 existing tests. The separate local recovery regression checks the online SQLite snapshot under WAL while a second connection commits, an authenticated CMS archive using OpenSSL 3, rejection of a different recipient and truncated archive, independent reopen and integrity/foreign-key checks, migration checksum agreement, and two-store stock consistency. The disposable restored copy revokes pre-restore tokens and outstanding invitations before use. Local restore timing is not hosted recovery time or evidence of retained offsite backup.
- Do not promote the review SHA as a user-facing Main. The separate Main release still needs a real storefront and browser authentication integrated with the isolated identity/commerce store, protected/bootstrap lifecycle and durable public-auth safeguards, approved seller catalogue and policies, production-only separately provisioned service and volume, securely provisioned variables, independently retained backup with restore evidence, and a tested release/rollback. The build introduces no real accounts, payments, messages or orders. Nothing in this document authorizes buying resources or handling real customer data.

Re-run recovery from repository root with Node 24 and OpenSSL 3:

```sh
node build.mjs
node --test railway/commerce-preview/recovery.test.mjs
```

Uses system-generated, ephemeral test credentials only and connects to no external service.
