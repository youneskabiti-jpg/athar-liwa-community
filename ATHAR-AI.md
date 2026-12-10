# ATHAR AI beta: evidence, limits and development disclosure

The original public contest link and original Git branch are not changed by this candidate. This version is built on the existing independent Railway app and uses the same persistent SQLite schema. It has no new subscription, credentials, or commercial API. No changes to BALGH or KBT.

## What the beta does

- Shopping: a bilingual character n-gram Naive Bayes model, trained on 80 authored fictional phrases, infers common catalog interests and may abstain. The server combines it with verified product facts, explicit ceilings, location and the current optional Passport session. The model cannot create price or stock facts. QR routes still lead to real listed demo sellers and products. Preferences are evaluated on demand; there is no silent tracking, GPS or campaign scheduler.
- Group and monthly suggestions: local cohorts need three distinct opted-in demo browsers, and withdrawn or declined requests are excluded. Pickup/consolidation is a suggestion, with no verified capacity, route, shipping fees or savings. Box is nonbinding interest, not a subscription or confirmed price.
- Business and economic insights: first-party observed demo events, weekly trends, protected seller follow-up lists and privacy-preserving aggregates. Forecasts concern **demo requests**, use the mean of the previous four full weeks only after eight fully observed weeks, at least 24 eligible requests and four active weeks. Accepted requests are not paid orders. Real sales, repeat purchases, realized economic impact and satisfaction are not collected. Pricing and retention suggestions are for human review.
- Local generative beta: the browser may download a public, pinned ~491 MB Qwen GGUF model once, on request. Qwen runs with lockfile-pinned wllama (MIT, llama.cpp) via WebAssembly. It can draft copy, campaigns, translations, catalog explanations and aggregate business suggestions. Smarter prompts are not server actions. Review the drafts for mistakes. If browser support, storage, connectivity, or selected-language output is insufficient, the app reports this; it does not fake a model response. Ordinary recommendations work without downloading weights.
- CRM consent: generation is just a draft, never a send. Follow-up verifies active consent in the authenticated seller's own workspace. Explicit known personal fields, consent IDs, raw contacts and CRM notes are never part of the model request. Do not input real personal data in the demo.
- No model API key, remote inference or token charges. The first download contacts the model host for public weights; the model never receives data over that network. The Railway host serves only static app/runner assets and the normal first-party API. For the model, end-device browser/processor and storage determine support; do not assume it works on every mobile.
- Model artifact: Qwen2.5-0.5B-Instruct GGUF, Apache-2.0. Published revision `9217f5db79a29953eb74d5343926648285ec7e67`, q4_k_m artifact, 491400032 bytes, locally verified SHA-256 `74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db`. Weights are not redistributed in this repository.

## Verification and reproduction

Use Node 24 and run `npm ci --ignore-scripts`, `npm test`, then `node --test railway/restart.test.mjs`. Use a disposable Railway local-test data directory and `/?view=ai` to test the browser. Test product discovery without loading a model. To test generation, use fictional catalog details only, allow the download, and compare output in both languages. Verify ordinary Market, QR, Passport, Box, Demand and CRM flows still work. The default developer Worker remains useful for recommendation routes, but the Railway adapter serves the browser inference runtime.

## Hackathon disclosure

OpenAI's assistant helped implement, document and test this upgrade from the owner's brief. This is development assistance, not the app's production model provider. Commit history, tests, data provenance and model notices are in the source. No field user test, real sales or measured economic outcome is claimed here.
