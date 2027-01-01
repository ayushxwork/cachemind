# CacheMind

A local-first LLM response cache playground. Compare exact matching, approximate
matching, and uncached requests. Experiment with similarity thresholds and observe
cache hits, misses, candidate prompts, latency and avoided generation calls.

## Start

Requirements: Node.js 24 or later (includes SQLite), no npm dependencies.
From the extracted project folder, run:

```powershell
npm start
```

Open http://127.0.0.1:3000 in your browser. The default offline demo uses deterministic
hashed tokens, a small alias dictionary, and canned answers. It is **not a trained
semantic embedding model or an LLM**. Try the reverse-array example, then the similar
wording example. The first request misses, the second reuses an answer, and an exact
repeat hits the cache. The changed-intent example demonstrates conservative bypass
of approximate reuse.

```powershell
npm test
```

## Connect a real embedding model and LLM

Copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`).
Uncomment and set AI_BASE_URL, EMBEDDING_MODEL, CHAT_MODEL and optionally AI_API_KEY.
The URL must point to a running OpenAI-compatible service with /embeddings and
/chat/completions endpoints. It can be a local model server or a remote provider
you have permission to use. Make sure the selected models are installed / available
on that service. Restart CacheMind. No secret is exposed in the browser.

The real provider integration uses standard JSON HTTP request/response shapes.
It has not been verified against a live provider in this environment. A provider
can charge for both embeddings and completions.

## API

POST /api/query with JSON:

```json
{
  "prompt": "How do I reverse an array in JavaScript?",
  "namespace": "default",
  "threshold": 0.94,
  "strategy": "semantic",
  "ttl": 3600
}
```

The response contains answer, kind (miss, exact, semantic), hit, score, matched,
latency (milliseconds), usage (when supplied by the provider), and mode.
GET /api/stats?namespace=default returns request metrics.
DELETE /api/cache?namespace=default removes the namespace's entries and logs.
GET /api/config returns the provider mode and model names.

## Architecture

- src/server.js — loopback HTTP API and static dashboard
- src/cache.js — SQLite cache, TTL, namespace isolation, nearest-vector search, metrics
- src/embedding.js — cosine similarity and limited demo token embedding
- src/provider.js — demo provider and optional OpenAI-compatible adapter
- public/ — responsive dashboard, no frontend build required
- test/ — Node test runner suite

Exact matches skip generation and embedding. Semantic lookup embeds the incoming
prompt, compares against the 500 most recently created unexpired entries in the
same namespace/provider/model scope, and reuses a cached response only above the
threshold. No matches means a fresh generation and cache insert. Misses in exact
mode also create embeddings so the same cache can later be searched semantically.
Bypass disables cache reads and writes, but still logs the request for statistics.

## Limitations and data handling

This is a Day 1 developer prototype, not a production cache gateway. It assumes
independent, low-risk prompts; no conversation, tools, system prompt, user auth,
or multi-tenant security. It does not ensure semantic equivalence, and even the
conservative keyword checks can miss important differences. The retention setting
controls new entries, not past entries. The candidate search is capped at 500.
Caches and request histories live unencrypted in data/cache.sqlite; history is
retained until cleared. Do not use secrets, private or high-stakes prompts.
Remote provider mode sends prompts to that provider. The displayed avoided
generation count is not a cost-saving estimate (embedding calls still cost).
Demo mode counts simulated generation calls, not billed API requests.
For production, add access controls, request fingerprints covering user and
context, bounded storage, concurrent request deduplication, cost measurement,
and a benchmark for false cache hits.

## Offline accuracy benchmark

```powershell
node scripts/benchmark.js
```

Runs nine hand-labelled paraphrase and near-miss pairs against fresh in-memory
caches at six thresholds. The benchmark always uses the offline demo provider,
never sends prompts to a remote model, and does not modify the dashboard database.
It reports hit rate, false-hit rate (incorrect reuse among non-equivalent pairs),
precision, and individual false-hit examples. The token-based embedding ignores
word order, so even a threshold of 1 can incorrectly match reversed intent.
Treat these results as diagnostic examples, not a production accuracy estimate.
