// Hybrid search: keyword matching is always available; semantic scores are blended in once the model is ready.
import { buildKeywordIndex, keywordSearch } from './keyword.js';
import * as semantic from './semantic.js';
import { englishFor } from './lexicon.js';

const SEMANTIC_MIN = 0.3; // cosine similarity below this is treated as unrelated
const RELATIVE_CUTOFF = 0.8; // keep semantic hits within this fraction of the best score
const KEYWORD_ONLY_MIN = 0.34; // keyword-only hits need a solid match, not one stray word

/**
 * @param {Array} items menu items
 * @param {(status: {state: 'idle'|'loading'|'ready'|'unavailable', progress?: number}) => void} onStatus
 */
export function createSearch(items, onStatus = () => {}) {
  const keywordIndex = buildKeywordIndex(items);
  let status = { state: 'idle' };
  let extractor = null;
  let vectors = null;
  const queryCache = new Map();

  const setStatus = (s) => {
    status = s;
    onStatus(s);
  };

  async function enable() {
    if (status.state !== 'idle') return;
    if (!semantic.isSupported()) return setStatus({ state: 'unavailable' });
    setStatus({ state: 'loading', progress: 0 });
    try {
      extractor = await semantic.loadExtractor((progress) => setStatus({ state: 'loading', progress }));
      vectors = await semantic.embed(extractor, items.map(semantic.itemText));
      setStatus({ state: 'ready' });
    } catch (err) {
      console.warn('Semantic search unavailable, using keyword search', err);
      setStatus({ state: 'unavailable' });
    }
  }

  /** Returns an ordered array of item ids (best first). Empty query returns null (show everything). */
  async function search(query) {
    const q = query.trim();
    if (!q) return null;
    const kw = keywordSearch(keywordIndex, q);
    if (status.state !== 'ready') return [...kw].sort((a, b) => b[1] - a[1]).map(([id]) => id);

    let qv = queryCache.get(q);
    if (!qv) {
      [qv] = await semantic.embed(extractor, [`${q} ${englishFor(q)}`.trim()]);
      queryCache.set(q, qv);
    }
    const sims = items.map((item, i) => ({ id: item.id, sim: semantic.cosine(qv, vectors[i]) }));
    const best = Math.max(...sims.map((s) => s.sim));
    const scored = [];
    for (const { id, sim } of sims) {
      const k = kw.get(id) ?? 0;
      const semOk = sim >= SEMANTIC_MIN && sim >= best * RELATIVE_CUTOFF;
      if (!semOk && k < KEYWORD_ONLY_MIN) continue;
      scored.push({ id, score: 0.55 * Math.max(0, sim) + 0.45 * k });
    }
    return scored.sort((a, b) => b.score - a.score).map((s) => s.id);
  }

  return { search, enable, get status() { return status; } };
}
