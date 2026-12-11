// Address -> coordinates using OpenStreetMap's free Nominatim service.
// Results are cached in localStorage, and requests are spaced at least 1.1 s apart
// to respect Nominatim's usage policy (max 1 request per second).

const CACHE_KEY = 'tasksmap.geocodeCache.v1';
const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const MIN_GAP_MS = 1100;

let cache = loadCache();
let lastRequestAt = 0;
let queue = Promise.resolve();

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* storage full or blocked: keep the in-memory cache only */
  }
}

export function clearGeocodeCache() {
  cache = {};
  localStorage.removeItem(CACHE_KEY);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {string} query free-text address or place name
 * @param {{near?: {lat:number,lng:number}}} opts bias results toward a point (e.g. home)
 * @returns {Promise<{lat:number,lng:number,label:string}|null>}
 */
export function geocode(query, opts = {}) {
  const q = (query || '').trim();
  if (!q) return Promise.resolve(null);
  const key = q.toLowerCase();
  if (key in cache) return Promise.resolve(cache[key]);

  // Chain onto the queue so requests go out one at a time.
  const job = queue.then(async () => {
    if (key in cache) return cache[key];
    const wait = lastRequestAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();

    const params = new URLSearchParams({ q, format: 'jsonv2', limit: '1' });
    if (opts.near) {
      // Prefer results within about 100 km of home, but don't exclude others.
      const d = 1;
      params.set('viewbox', [opts.near.lng - d, opts.near.lat + d, opts.near.lng + d, opts.near.lat - d].join(','));
      params.set('bounded', '0');
    }
    let result = null;
    try {
      const res = await fetch(`${ENDPOINT}?${params}`, { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const [hit] = await res.json();
        if (hit) result = { lat: Number(hit.lat), lng: Number(hit.lon), label: hit.display_name };
      } else {
        // Don't cache server errors; try again next refresh.
        return null;
      }
    } catch {
      return null;
    }
    cache[key] = result; // cache misses too, so we don't hammer the service
    saveCache();
    return result;
  });
  queue = job.catch(() => null);
  return job;
}
