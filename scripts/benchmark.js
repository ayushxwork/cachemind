import { SemanticCache } from '../src/cache.js';
import { makeProvider } from '../src/provider.js';

// Each pair is evaluated with a fresh in-memory cache. Expected reuse is
// hand-labelled by intent, not by whether the canned demo answers match.
const cases = [
  { seed: 'How do I reverse an array in JavaScript?', probe: 'How to reverse a JS array?', reuse: true },
  { seed: 'Explain binary search', probe: 'What is binary search?', reuse: true },
  { seed: 'Explain binary search', probe: 'Explain binary search algorithm', reuse: true },
  { seed: 'Explain asynchronous functions', probe: 'Explain async function', reuse: true },
  { seed: 'How to sort an array in JavaScript?', probe: 'How to reverse an array in JavaScript?', reuse: false },
  { seed: 'How do I reverse an array in JavaScript?', probe: 'How to reverse a JS array without mutation?', reuse: false },
  { seed: 'Convert JavaScript arrays to strings', probe: 'Convert JavaScript strings to arrays', reuse: false },
  { seed: 'Sort an array in JavaScript using ascending numeric order', probe: 'Sort an array in JavaScript using descending numeric order', reuse: false },
  { seed: 'Explain binary search', probe: 'Explain promises in JavaScript', reuse: false },
];

const thresholds = [0.8, 0.85, 0.9, 0.94, 0.98, 1];
const rows = [];
for (const threshold of thresholds) {
  const counts = { correctHits: 0, falseHits: 0, missedReuse: 0, correctMisses: 0 };
  const falseHits = [];
  for (const { seed, probe, reuse } of cases) {
    // Explicitly select demo mode even if the user's shell has provider settings.
    const cache = new SemanticCache({ provider: makeProvider({}) });
    try {
      await cache.query({ prompt: seed, threshold });
      const result = await cache.query({ prompt: probe, threshold });
      if (result.hit) {
        if (reuse) counts.correctHits++;
        else {
          counts.falseHits++;
          falseHits.push(probe);
        }
      } else if (reuse) counts.missedReuse++;
      else counts.correctMisses++;
    } finally {
      cache.close();
    }
  }
  const hits = counts.correctHits + counts.falseHits;
  rows.push({ threshold, ...counts,
    hitRate: (hits / cases.length * 100).toFixed(1) + '%',
    falseHitRate: (counts.falseHits / cases.filter(c => !c.reuse).length * 100).toFixed(1) + '%',
    precision: hits ? (counts.correctHits / hits * 100).toFixed(1) + '%' : 'n/a',
  });
  if (falseHits.length) console.log('False hits at ' + threshold + ': ' + falseHits.join('; '));
}

console.table(rows);
console.log('False-hit rate = incorrectly reused / non-equivalent pairs. Precision = correct hits / all hits.');
console.log('Small, hand-labelled offline sample; results are not a production accuracy estimate.');
