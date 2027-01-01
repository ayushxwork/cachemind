import { createHash } from 'node:crypto';

const stop = new Set('a an the in on to of how do i can please you me is what are using for with explain tell'.split(' '));
const aliases = { javascript:'js', array:'array', arrays:'array', list:'array', lists:'array', reversing:'reverse', reversed:'reverse', sort:'sort', sorting:'sort', ordered:'sort', search:'search', searching:'search', lookup:'search', quicksort:'quicksort', asynchronous:'async', asynchronousness:'async', promises:'promise', promise:'promise', functions:'function', function:'function', python:'python', js:'js' };
export function demoEmbedding(prompt) {
  const v = Array(512).fill(0);
  const tokens = prompt.toLowerCase().match(/[a-z0-9_]+/g) || [];
  for (const raw of tokens) {
    if (stop.has(raw)) continue;
    const word = aliases[raw] ?? raw;
    const hash = createHash('sha256').update(word).digest();
    v[hash.readUInt32LE(0) % v.length] += 1;
  }
  return v;
}
export function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return 0;
  let dot = 0, aa = 0, bb = 0;
  for (let i=0;i<a.length;i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) return 0;
    dot += a[i]*b[i]; aa += a[i]*a[i]; bb += b[i]*b[i];
  }
  return aa && bb ? Math.max(-1,Math.min(1,dot/Math.sqrt(aa*bb))) : 0;
}
export function unsafeForSemanticReuse(prompt) {
  // Conservative guardrails; not a guarantee of semantic equivalence.
  return /\b(?:not|never|without|except|only|instead|avoid|mutat\w*|in-place|latest|current|today|now|yesterday|tomorrow|private|password|secret|token|credential)\b|\d|[<>=]/i.test(prompt);
}
