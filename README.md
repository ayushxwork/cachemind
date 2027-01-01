# CacheMind

A local-first semantic LLM response cache and developer playground. Compare
exact and similarity-based cache lookups, experiment with thresholds, and
measure cache misses, hits, token usage and request latency.

## Quick start

Node.js 24+ required. The default demo needs no dependencies or API keys.

```powershell
git clone https://github.com/ayushxwork/cachemind.git
cd cachemind
npm start
```

Open http://127.0.0.1:3000. Submit "How do I reverse an array in JavaScript?"
and then "How to reverse a JS array?" to see a miss and a similar hit.
Repeat the same prompt for an exact hit.

The default mode uses deterministic token hashing and canned responses,
not a trained AI model. All telemetry reflects the active mode.

## Real local embeddings (no paid API)

Run these commands in PowerShell:

```powershell
npm install @huggingface/transformers
$env:EMBEDDING_BACKEND = "local"
npm start
```

The first embedding request downloads the configured model (internet access
and disk space required). The default, Xenova/all-MiniLM-L6-v2, uses a pretrained
sentence transformer via [Transformers.js](https://huggingface.co/Xenova/all-MiniLM-L6-v2).
The model is loaded once and vector inference runs on the machine. For this mode,
generation is still canned; the meaning-based vector search is real.
You can configure a separate chat provider (below).

Try several thresholds; 0.94 is conservative and can reject even paraphrases.
Use the benchmark to select a threshold for your own use case. A trained model
does not prove two questions have equivalent answers.

## Connect a chat/embedding provider

Copy `.env.example` to `.env` and edit it (PowerShell: `Copy-Item .env.example .env`).

- EMBEDDING_BACKEND: demo, local, or remote
- EMBEDDING_MODEL: local model name or remote embedding model
- AI_BASE_URL: OpenAI-compatible service base URL, ending in /v1
- CHAT_MODEL: a chat model available on that service; if omitted, canned replies
- AI_API_KEY: optional server-side credential, never commit it
- PORT: local server port

A model service must be installed or accessible, and remote inference may
incur charges. To use both local embeddings and a configured chat model,
keep EMBEDDING_BACKEND=local and set AI_BASE_URL and CHAT_MODEL.
If using a remote embedding model, set EMBEDDING_BACKEND=remote.

The optional adapters are covered by interface tests using mocked model outputs
and HTTP responses. Live inference requires model weights or a configured
service; it was not run in the development environment.

## Benchmark: cache accuracy

```powershell
npm run benchmark -- --demo
# After installing Transformers.js and setting EMBEDDING_BACKEND=local:
npm run benchmark
# Machine-readable output:
npm run benchmark -- --json
```

A fixed corpus of six cached intents and 16 hand-labeled queries includes
paraphrases, confusing near-matches, changed constraints and unrelated prompts.
The runner embeds each text once, then evaluates five thresholds without any
generation calls. It shows correct and false hits, missed paraphrases,
hit rate, precision and recall. Remote embeddings require an explicit
`--allow-remote` flag. This is a small regression set, not a general accuracy
claim.

The dependency-free baseline produced 1 correct hit, 0 false hits, 6 missed
paraphrases and 9 correct misses at each tested threshold (0.80–0.97).
That low recall demonstrates why trained sentence embeddings matter.

## Benchmark: observed latency and usage

```powershell
npm run benchmark:latency
```

Runs five uncached baseline requests, one cache warm-up request and five
exact cache hits against a temporary in-memory cache. Reports latency and
provider-reported generation usage. Remote inference is blocked unless the
runner is explicitly invoked with `--allow-remote`; it can incur charges.

The dashboard also reports mean hit/miss latency and observed generation
input/output token counts. A missing token count is displayed as unavailable,
not zero. The dashboard measures avoided generation calls, not estimated
money saved. Embedding costs and remote pricing must be considered separately.

## Use as a library

The package exports its cache engine and provider factory. You can import
locally or install the GitHub repository as a package. It has not been
published to the npm registry.

```powershell
npm install github:ayushxwork/cachemind
```

```js
import { SemanticCache, makeProvider } from 'cachemind';

const cache = new SemanticCache({
  database: 'cache.sqlite',
  provider: makeProvider({ EMBEDDING_BACKEND: 'demo' })
});
try {
  const result = await cache.query({ prompt: 'How does binary search work?' });
  console.log(result.kind, result.answer);
} finally {
  cache.close();
}
```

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

The response includes answer, kind (miss, exact, semantic), hit, score, matched,
latency, embeddingMs, generationMs, usage (when available), and mode.
GET /api/stats?namespace=default returns metrics and history.
DELETE /api/cache?namespace=default clears the active namespace and provider scope.
GET /api/config returns provider configuration metadata, not API keys.

## Architecture

- src/server.js — loopback HTTP API and static dashboard
- src/cache.js — SQLite cache, TTL, namespace isolation, nearest-vector search, metrics
- src/embedding.js — cosine similarity and demo token hashing
- src/local-embedding.js — lazy CPU sentence-transformer adapter
- src/provider.js — independent embedding and generation providers
- src/index.js — importable library exports
- benchmark/ — labeled cases, threshold sweep, latency runner
- public/ — dashboard with no frontend build required
- test/ — automated cache, provider and benchmark tests

Exact hits skip both embedding and generation. Semantic lookup compares a
prompt against the 500 most recent unexpired entries in the active scope;
cache misses generate an answer and store it with its embedding. Bypass skips
cache reads/writes but still logs the request for statistics.

## Data handling and limitations

Local prototype, not a production multi-tenant gateway. Similar wording can
require a different answer, and keyword guardrails cannot guarantee safety.
Use independent, low-risk prompts only. No chat history, tools, user auth,
concurrency deduplication or access controls. The scope includes the backend,
model, generation mode and provider URL. The v0.2 provider scope differs from
v0.1; old entries remain in the SQLite file but are not reused by this version.

Prompts, responses and request history are persisted unencrypted in
data/cache.sqlite. Old log records stay until cleared. Do not submit private
data, secrets or high-stakes requests. Remote mode transmits prompts to the
configured service. The local model may download weights on first use; the
generation service is independent.

```powershell
npm test
npm pack --dry-run
```

Next: evaluate trained embeddings on a larger, domain-specific corpus,
validate live inference and cost measurements, and choose a package license
and name before publishing to npm.
