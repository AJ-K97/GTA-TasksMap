// Pure helpers that turn Google Calendar events and Google Tasks into map items.
// No DOM or network access here, so everything is unit-testable with `node --test`.

const STREET_TYPES = [
  'St', 'Street', 'Rd', 'Road', 'Ave', 'Avenue', 'Dr', 'Drive', 'Hwy', 'Highway',
  'Pl', 'Place', 'Ct', 'Court', 'Cres', 'Crescent', 'Way', 'Blvd', 'Boulevard',
  'Ln', 'Lane', 'Tce', 'Terrace', 'Pde', 'Parade', 'Cl', 'Close', 'Cct', 'Circuit',
  'Gr', 'Grove', 'Bvd', 'Esp', 'Esplanade', 'Mews', 'Loop', 'Rise', 'View', 'Sq', 'Square',
];

// "12 Smith St, Armadale WA 6112" or "4/120 Albany Hwy, Kelmscott"
const STREET_ADDRESS_RE = new RegExp(
  String.raw`\b(?:\d+[A-Za-z]?\/)?\d+[A-Za-z]?(?:-\d+)?\s+(?:[A-Z][\w'’.-]*\s+){1,4}(?:${STREET_TYPES.join('|')})\b\.?(?:,\s*[^\n,;]+){0,3}`,
);

// "Location: Bunnings Armadale" / "Address - 1 Main Rd" / "Where: Kmart Carousel"
const LABELLED_RE = /^\s*(?:location|address|where|place|venue)\s*[:\-–]\s*(.+?)\s*$/im;

// "📍 Bunnings Armadale"
const PIN_RE = /📍\s*([^\n]+)/u;

const ONLINE_RE = /(https?:\/\/|www\.|zoom\.us|meet\.google|teams\.microsoft|teams\.live|webex|skype|\bonline\b|\bvirtual\b)/i;

/** True when an event location is really a video call or link, not a place. */
export function isOnlineLocation(text) {
  return !!text && ONLINE_RE.test(text);
}

/**
 * Look for a real address in a task's title or notes.
 * Returns the address text, or null if there is nothing that clearly looks like one.
 */
export function findAddressInText(title = '', notes = '') {
  for (const text of [notes, title]) {
    if (!text) continue;
    const labelled = text.match(LABELLED_RE);
    if (labelled && !isOnlineLocation(labelled[1])) return labelled[1].trim();
    const pin = text.match(PIN_RE);
    if (pin && !isOnlineLocation(pin[1])) return pin[1].trim();
  }
  for (const text of [notes, title]) {
    if (!text) continue;
    const street = text.match(STREET_ADDRESS_RE);
    if (street) return street[0].trim().replace(/[.,;]+$/, '');
  }
  return null;
}

function parseGoogleDate(value) {
  if (!value) return null;
  // All-day dates come as "2026-12-24"; treat them as local midnight, not UTC.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value);
}

function safeLink(url) {
  return typeof url === 'string' && url.startsWith('https://') ? url : null;
}

/** Status shown on the marker: now, upcoming, overdue (tasks only) or done. */
export function statusFor(item, now = new Date()) {
  if (item.kind === 'task') {
    if (item.completed) return 'done';
    if (item.due) {
      const endOfDue = new Date(item.due);
      endOfDue.setHours(23, 59, 59, 999);
      if (endOfDue < now) return 'overdue';
    }
    return 'upcoming';
  }
  if (item.start && item.end && item.start <= now && now < item.end) return 'now';
  if (item.end && item.end <= now) return 'done';
  return 'upcoming';
}

/** Google Calendar event -> map item. */
export function normalizeEvent(ev, calendarName = 'Calendar', now = new Date()) {
  const allDay = !!(ev.start && ev.start.date && !ev.start.dateTime);
  const start = parseGoogleDate(ev.start?.dateTime || ev.start?.date);
  const end = parseGoogleDate(ev.end?.dateTime || ev.end?.date);
  const rawLocation = (ev.location || '').trim();
  const locationText = rawLocation && !isOnlineLocation(rawLocation)
    ? rawLocation
    : findAddressInText(ev.summary, ev.description);
  const item = {
    id: `event:${ev.id}`,
    kind: 'event',
    title: ev.summary || '(No title)',
    notes: ev.description || '',
    start,
    end,
    allDay,
    due: null,
    completed: false,
    locationText: locationText || null,
    online: !!rawLocation && isOnlineLocation(rawLocation),
    source: calendarName,
    link: safeLink(ev.htmlLink),
  };
  item.status = statusFor(item, now);
  return item;
}

/** Google Tasks task -> map item. Tasks have no location field, so we look in the text. */
export function normalizeTask(task, listName = 'Tasks', now = new Date()) {
  // Google Tasks stores due dates as midnight UTC of the chosen day; keep only the date part.
  const due = task.due ? parseGoogleDate(task.due.slice(0, 10)) : null;
  const item = {
    id: `task:${task.id}`,
    kind: 'task',
    title: task.title || '(No title)',
    notes: task.notes || '',
    start: null,
    end: null,
    allDay: true,
    due,
    completed: task.status === 'completed',
    locationText: findAddressInText(task.title, task.notes),
    online: false,
    source: listName,
    link: safeLink(task.webViewLink),
  };
  item.status = statusFor(item, now);
  return item;
}

/** Sort key: live events first, then by time, undated tasks last. */
export function sortItems(items) {
  const rank = { now: 0, overdue: 1, upcoming: 2, done: 3 };
  return [...items].sort((a, b) => {
    const r = rank[a.status] - rank[b.status];
    if (r) return r;
    const ta = (a.start || a.due)?.getTime() ?? Infinity;
    const tb = (b.start || b.due)?.getTime() ?? Infinity;
    return ta - tb;
  });
}
