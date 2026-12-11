import { loadSettings, saveSettings } from './settings.js';
import { geocode, clearGeocodeCache } from './geocode.js';
import { normalizeEvent, normalizeTask, sortItems, statusFor } from './extract.js';
import { spreadOverlapping } from './layout.js';
import * as gapi from './google.js';
import { DEMO_HOME, demoItems } from './demo.js';

const L = window.L;
const $ = (sel) => document.querySelector(sel);

// Optional, git-ignored js/config.js can pre-fill settings for your own deployment.
let fileConfig = {};
try {
  fileConfig = (await import('./config.js')).default || {};
} catch {
  /* no config.js: settings come from the Settings dialog */
}
let settings = loadSettings(fileConfig);
let home = null; // {lat, lng, label}
let markers = new Map(); // item id -> Leaflet marker
let currentItems = [];
let filter = { event: true, task: true };

// ---------- Map ----------

const map = L.map('map', { zoomControl: false, attributionControl: true, worldCopyJump: true })
  .setView([DEMO_HOME.lat, DEMO_HOME.lng], 11);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd',
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
}).addTo(map);
const markerLayer = L.layerGroup().addTo(map);

// ---------- Helpers ----------

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

function whenText(item) {
  if (item.kind === 'task') return item.due ? `Due ${dayFmt.format(item.due)}` : 'No due date';
  if (!item.start) return '';
  if (item.allDay) return `${dayFmt.format(item.start)} · all day`;
  return `${dayFmt.format(item.start)} · ${timeFmt.format(item.start)}`;
}

function setBusy(text) {
  const el = $('#busy');
  el.textContent = text || '';
  el.hidden = !text;
}

function toast(text, isError = false) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, isError ? 8000 : 3500);
}

// ---------- Markers ----------

function markerIcon(item) {
  const classes = ['mk', `mk-${item.kind}`, `mk-${item.status}`];
  if (item.usedDefault) classes.push('mk-default');
  return L.divIcon({
    className: 'mk-wrap',
    html: `<div class="${classes.join(' ')}"><span class="mk-pulse"></span><span class="mk-core"></span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function homeIcon() {
  return L.divIcon({
    className: 'mk-wrap',
    html: '<div class="mk mk-home"><span class="mk-pulse"></span><span class="mk-core"></span></div>',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function popupHtml(item) {
  const kindLabel = item.kind === 'event' ? 'Event' : 'Task';
  const where = item.usedDefault
    ? `<div class="pp-where dim">No location · shown at your default address</div>`
    : `<div class="pp-where">${escapeHtml(item.locationText)}</div>`;
  const notes = item.notes ? `<div class="pp-notes">${escapeHtml(item.notes.slice(0, 280))}${item.notes.length > 280 ? '…' : ''}</div>` : '';
  const link = item.link ? `<a class="pp-link" href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer">Open in Google</a>` : '';
  return `
    <div class="pp pp-${item.kind} pp-${item.status}">
      <div class="pp-kind">${kindLabel} · ${escapeHtml(item.source)}</div>
      <div class="pp-title">${escapeHtml(item.title)}</div>
      <div class="pp-when">${escapeHtml(whenText(item))}${item.status === 'overdue' ? ' · overdue' : ''}${item.status === 'now' ? ' · happening now' : ''}</div>
      ${where}${notes}${link}
    </div>`;
}

function render(items) {
  markerLayer.clearLayers();
  markers = new Map();
  if (home) {
    L.marker([home.lat, home.lng], { icon: homeIcon(), zIndexOffset: -1000, keyboard: false })
      .bindTooltip('Default address', { direction: 'top', className: 'tt' })
      .addTo(markerLayer);
  }
  const visible = items.filter((i) => filter[i.kind]);
  for (const item of visible) {
    const m = L.marker([item.lat, item.lng], { icon: markerIcon(item), title: item.title, riseOnHover: true })
      .bindPopup(popupHtml(item), { className: 'pp-wrap', maxWidth: 280 });
    m.addTo(markerLayer);
    markers.set(item.id, m);
  }
  renderList(visible);
  const counts = { event: 0, task: 0 };
  for (const i of items) counts[i.kind] += 1;
  $('#count-event').textContent = counts.event;
  $('#count-task').textContent = counts.task;
}

function renderList(items) {
  const list = $('#mission-list');
  list.innerHTML = '';
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Nothing to show yet. Sign in, or try the demo.';
    list.appendChild(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    li.className = `ml-item ml-${item.kind} ml-${item.status}`;
    li.tabIndex = 0;
    const dot = document.createElement('span');
    dot.className = 'ml-dot';
    const body = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'ml-title';
    title.textContent = item.title;
    const meta = document.createElement('div');
    meta.className = 'ml-meta';
    meta.textContent = `${whenText(item)}${item.usedDefault ? ' · no location' : ''}`;
    body.append(title, meta);
    li.append(dot, body);
    const open = () => {
      const m = markers.get(item.id);
      if (!m) return;
      map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 15), { duration: 0.8 });
      m.openPopup();
      if (window.matchMedia('(max-width: 720px)').matches) document.body.classList.remove('panel-open');
    };
    li.addEventListener('click', open);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    list.appendChild(li);
  }
}

function fitToItems(items) {
  const pts = items.map((i) => [i.lat, i.lng]);
  if (home) pts.push([home.lat, home.lng]);
  if (pts.length === 1) map.setView(pts[0], 14);
  else if (pts.length) map.fitBounds(pts, { padding: [60, 60], maxZoom: 15 });
}

// ---------- Loading data ----------

async function resolveHome() {
  if (!settings.defaultAddress) return null;
  const hit = await geocode(settings.defaultAddress);
  if (!hit) toast(`Couldn't find "${settings.defaultAddress}" on the map. Try a fuller address in Settings.`, true);
  return hit;
}

async function placeItems(rawItems, { useGeocoding = true } = {}) {
  const placed = [];
  let missing = 0;
  for (let n = 0; n < rawItems.length; n++) {
    const item = rawItems[n];
    if (item.lat != null && item.lng != null) {
      placed.push(item);
      continue;
    }
    let hit = null;
    if (useGeocoding && item.locationText) {
      setBusy(`Finding places… ${n + 1}/${rawItems.length}`);
      hit = await geocode(item.locationText, { near: home || undefined });
    }
    if (hit) {
      placed.push({ ...item, lat: hit.lat, lng: hit.lng, usedDefault: false });
    } else if (home) {
      placed.push({ ...item, lat: home.lat, lng: home.lng, usedDefault: true });
    } else {
      missing += 1;
    }
  }
  return { placed, missing };
}

async function loadFromGoogle({ interactive = true } = {}) {
  try {
    setBusy('Signing in…');
    await gapi.signIn(settings.clientId, { silent: !interactive });
    updateAuthUi();

    setBusy('Loading your calendar and tasks…');
    const now = new Date();
    const timeMin = new Date(now.getTime() - settings.daysBehind * 86400_000);
    const timeMax = new Date(now.getTime() + settings.daysAhead * 86400_000);

    const [calendars, taskLists] = await Promise.all([gapi.fetchCalendars(), gapi.fetchTaskLists()]);
    const eventBatches = await Promise.all(
      calendars.map(async (c) => (await gapi.fetchEvents(c.id, timeMin, timeMax))
        .filter((ev) => ev.status !== 'cancelled')
        .map((ev) => normalizeEvent(ev, c.summaryOverride || c.summary, now))),
    );
    const taskBatches = await Promise.all(
      taskLists.map(async (l) => (await gapi.fetchTasks(l.id, { showCompleted: settings.showCompletedTasks }))
        .filter((t) => !t.deleted && t.title)
        .map((t) => normalizeTask(t, l.title, now))),
    );
    let items = [...eventBatches.flat(), ...taskBatches.flat()];
    if (!settings.showPastEvents) items = items.filter((i) => !(i.kind === 'event' && i.status === 'done'));

    home = await resolveHome();
    const { placed, missing } = await placeItems(items);
    showItems(placed);
    if (missing) toast(`${missing} item(s) have no location. Set a default address in Settings to see them.`, true);
    else toast(`Loaded ${placed.length} item(s).`);
  } catch (err) {
    console.error(err);
    toast(err.message || String(err), true);
  } finally {
    setBusy('');
    updateAuthUi();
  }
}

async function loadDemo() {
  home = settings.defaultAddress ? (await resolveHome()) || DEMO_HOME : DEMO_HOME;
  const now = new Date();
  const items = demoItems().map((i) => ({ ...i, status: statusFor(i, now) }));
  const { placed } = await placeItems(items, { useGeocoding: false });
  showItems(placed);
  toast('Showing made-up demo data.');
}

function showItems(items) {
  currentItems = spreadOverlapping(sortItems(items));
  render(currentItems);
  fitToItems(currentItems);
}

// ---------- UI wiring ----------

function updateAuthUi() {
  const signedIn = gapi.isSignedIn();
  $('#btn-signin').hidden = signedIn;
  $('#btn-refresh').hidden = !signedIn;
  $('#btn-signout').hidden = !signedIn;
}

function openSettings() {
  $('#set-client-id').value = settings.clientId;
  $('#set-address').value = settings.defaultAddress;
  $('#set-days').value = settings.daysAhead;
  $('#set-completed').checked = settings.showCompletedTasks;
  $('#set-past').checked = settings.showPastEvents;
  $('#settings').showModal();
}

$('#settings-form').addEventListener('submit', (e) => {
  if (e.submitter?.value === 'cancel') return;
  const addressChanged = $('#set-address').value.trim() !== settings.defaultAddress;
  settings = {
    ...settings,
    clientId: $('#set-client-id').value.trim(),
    defaultAddress: $('#set-address').value.trim(),
    daysAhead: Math.min(365, Math.max(1, Number($('#set-days').value) || 30)),
    showCompletedTasks: $('#set-completed').checked,
    showPastEvents: $('#set-past').checked,
  };
  saveSettings(settings);
  toast('Settings saved.');
  if (gapi.isSignedIn()) loadFromGoogle({ interactive: false });
  else if (addressChanged && currentItems.length) loadDemo();
});

$('#btn-clear-cache').addEventListener('click', () => {
  clearGeocodeCache();
  toast('Saved place lookups cleared.');
});

$('#btn-settings').addEventListener('click', openSettings);
$('#btn-signin').addEventListener('click', () => {
  if (!settings.clientId) {
    toast('Add your Google OAuth client ID in Settings first. The README explains how.', true);
    openSettings();
    return;
  }
  loadFromGoogle({ interactive: true });
});
$('#btn-refresh').addEventListener('click', () => loadFromGoogle({ interactive: false }));
$('#btn-signout').addEventListener('click', () => {
  gapi.signOut();
  updateAuthUi();
  currentItems = [];
  render([]);
  toast('Signed out.');
});
$('#btn-demo').addEventListener('click', loadDemo);
$('#btn-panel').addEventListener('click', () => document.body.classList.toggle('panel-open'));
$('#btn-home').addEventListener('click', () => {
  if (home) map.flyTo([home.lat, home.lng], 15, { duration: 0.8 });
  else toast('No default address yet. Add one in Settings.', true);
});

for (const input of document.querySelectorAll('[data-filter]')) {
  input.addEventListener('change', () => {
    filter[input.dataset.filter] = input.checked;
    render(currentItems);
  });
}

// HUD clock
function tick() {
  $('#clock').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date());
}
tick();
setInterval(tick, 15_000);

// Installable later as a PWA (needs https or localhost).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

updateAuthUi();
render([]);
if (!settings.clientId) {
  $('#welcome').hidden = false;
} else if (settings.defaultAddress) {
  resolveHome().then((h) => { home = h; if (h) { render(currentItems); map.setView([h.lat, h.lng], 13); } });
}
$('#welcome-demo').addEventListener('click', () => { $('#welcome').hidden = true; loadDemo(); });
$('#welcome-setup').addEventListener('click', () => { $('#welcome').hidden = true; openSettings(); });

// Exposed for debugging in the browser console.
window.tasksMap = { map, get items() { return currentItems; }, loadDemo };
