// In-browser semantic search. Loads a small sentence-embedding model (all-MiniLM-L6-v2, int8 ~23 MB) through
// transformers.js on demand; the model is cached by the browser, and nothing is sent to our backend.
const MODEL = 'Xenova/all-MiniLM-L6-v2';

let extractorPromise = null;

export function isSupported() {
  return typeof WebAssembly !== 'undefined' && typeof fetch === 'function';
}

export function loadExtractor(onProgress) {
  extractorPromise ??= import('@huggingface/transformers').then(async ({ pipeline, env }) => {
    env.allowLocalModels = false;
    env.useBrowserCache = typeof caches !== 'undefined';
    return pipeline('feature-extraction', MODEL, {
      dtype: 'q8',
      progress_callback: (p) => {
        if (p.status === 'progress' && onProgress) onProgress(Math.round(p.progress || 0));
      },
    });
  });
  extractorPromise.catch(() => { extractorPromise = null; });
  return extractorPromise;
}

/** Returns an array of normalized Float32Array embeddings. */
export async function embed(extractor, texts) {
  const out = await extractor(texts, { pooling: 'mean', normalize: true });
  const [n, dim] = out.dims;
  const data = out.data;
  return Array.from({ length: n }, (_, i) => data.slice(i * dim, (i + 1) * dim));
}

export function cosine(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export const itemText = (item) => {
  const name = [item.nameEn ?? item.name, item.nameEs].filter((v, i, a) => v && a.indexOf(v) === i).join(' / ');
  const category = item.categoryEn ?? item.category;
  const description = item.descriptionEn ?? item.description ?? '';
  return `${name}. ${category}. ${description} Tags: ${(item.tags ?? '').replace(/,/g, ', ')}`;
};
