// Spread out items that share the same spot (most often the default address),
// so every marker stays visible and clickable instead of stacking on one point.

const METERS_PER_DEG_LAT = 111320;

function keyFor(lat, lng) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

/**
 * Returns new items with `lat`/`lng` nudged onto rings around their shared point.
 * The first ring holds 6 markers, each ring after it holds 6 more.
 * @param {Array<{lat:number,lng:number}>} items
 * @param {number} spacingMeters distance between rings
 */
export function spreadOverlapping(items, spacingMeters = 45) {
  const groups = new Map();
  for (const item of items) {
    const k = keyFor(item.lat, item.lng);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(item);
  }
  const out = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.push({ ...group[0] });
      continue;
    }
    const { lat, lng } = group[0];
    const metersPerDegLng = METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
    let ring = 1;
    let slot = 0;
    for (const item of group) {
      const perRing = 6 * ring;
      const angle = (2 * Math.PI * slot) / perRing + (ring % 2 ? 0 : Math.PI / perRing);
      const r = spacingMeters * ring;
      out.push({
        ...item,
        lat: lat + (r * Math.sin(angle)) / METERS_PER_DEG_LAT,
        lng: lng + (r * Math.cos(angle)) / metersPerDegLng,
      });
      slot += 1;
      if (slot >= perRing) {
        ring += 1;
        slot = 0;
      }
    }
  }
  return out;
}
