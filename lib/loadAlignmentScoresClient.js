// Batch alignment-score lookups for cards that were rendered without them.

const cache = new Map();
let pending = [];
let timer = null;

function cacheKey(story = {}) {
  return story.politicianId || story.politician_id || story.politicianSlug || "";
}

function flush() {
  const batch = pending;
  pending = [];
  timer = null;
  const ids = [...new Set(batch.map((item) => item.id).filter(Boolean))];
  const slugs = [...new Set(batch.map((item) => item.slug).filter(Boolean))];
  const params = new URLSearchParams();
  if (ids.length) params.set("ids", ids.join(","));
  if (slugs.length) params.set("slugs", slugs.join(","));
  fetch(`/api/alignment-scores?${params.toString()}`)
    .then((res) => res.json())
    .then((body) => {
      const scores = body.scores || {};
      for (const item of batch) {
        const row = (item.id && scores[item.id]) || (item.slug && scores[item.slug]) || {};
        cache.set(item.key, row);
        item.resolve(row);
      }
    })
    .catch(() => {
      for (const item of batch) item.resolve({});
    });
}

export function loadAlignmentScores(story = {}) {
  const key = cacheKey(story);
  if (!key) return Promise.resolve({});
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  return new Promise((resolve) => {
    pending.push({
      key,
      id: story.politicianId || story.politician_id || null,
      slug: story.politicianSlug || story.politician_slug || null,
      resolve,
    });
    if (!timer) timer = setTimeout(flush, 20);
  });
}
