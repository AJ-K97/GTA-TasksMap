// Google sign-in (Google Identity Services token model) and read-only API calls.
// Runs entirely in the browser: the access token stays in memory and is never stored.

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/tasks.readonly',
].join(' ');

let tokenClient = null;
let tokenClientId = null;
let accessToken = null;
let tokenExpiresAt = 0;

function waitForGis(timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    (function check() {
      if (window.google?.accounts?.oauth2) return resolve(window.google.accounts.oauth2);
      if (Date.now() - started > timeoutMs) return reject(new Error('Google sign-in script did not load. Check your connection or ad blocker.'));
      setTimeout(check, 100);
    })();
  });
}

/** Opens Google's consent popup (or reuses a still-valid token). */
export async function signIn(clientId, { silent = false } = {}) {
  if (!clientId) throw new Error('Add your Google OAuth client ID in Settings first.');
  if (accessToken && Date.now() < tokenExpiresAt - 60_000) return accessToken;
  const oauth2 = await waitForGis();
  return new Promise((resolve, reject) => {
    if (!tokenClient || tokenClientId !== clientId) {
      tokenClientId = clientId;
      tokenClient = oauth2.initTokenClient({ client_id: clientId, scope: SCOPES, callback: () => {} });
    }
    tokenClient.callback = (resp) => {
      if (resp.error) return reject(new Error(resp.error_description || resp.error));
      if (!oauth2.hasGrantedAllScopes(resp, ...SCOPES.split(' '))) {
        return reject(new Error('Please allow both Calendar and Tasks access so the map can show them.'));
      }
      accessToken = resp.access_token;
      tokenExpiresAt = Date.now() + Number(resp.expires_in || 3600) * 1000;
      resolve(accessToken);
    };
    tokenClient.error_callback = (err) => reject(new Error(err?.message || err?.type || 'Sign-in was cancelled.'));
    tokenClient.requestAccessToken({ prompt: silent ? '' : accessToken ? '' : 'consent' });
  });
}

export function signOut() {
  if (accessToken && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(accessToken, () => {});
  accessToken = null;
  tokenExpiresAt = 0;
}

export function isSignedIn() {
  return !!accessToken && Date.now() < tokenExpiresAt;
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (res.status === 401) {
    accessToken = null;
    throw new Error('Your Google session expired. Sign in again.');
  }
  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.json())?.error?.message || '';
    } catch { /* ignore */ }
    throw new Error(`Google API error ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  return res.json();
}

async function getAllPages(baseUrl, params) {
  const items = [];
  let pageToken = '';
  do {
    const p = new URLSearchParams(params);
    if (pageToken) p.set('pageToken', pageToken);
    const data = await getJson(`${baseUrl}?${p}`);
    items.push(...(data.items || []));
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return items;
}

/** Calendars ticked as visible in Google Calendar, plus the primary one. */
export async function fetchCalendars() {
  const all = await getAllPages('https://www.googleapis.com/calendar/v3/users/me/calendarList', { maxResults: '250' });
  return all.filter((c) => c.primary || c.selected);
}

export async function fetchEvents(calendarId, timeMin, timeMax) {
  return getAllPages(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`, {
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  });
}

export async function fetchTaskLists() {
  return getAllPages('https://tasks.googleapis.com/tasks/v1/users/@me/lists', { maxResults: '100' });
}

export async function fetchTasks(listId, { showCompleted = false } = {}) {
  return getAllPages(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`, {
    maxResults: '100',
    showCompleted: String(showCompleted),
    showHidden: String(showCompleted),
  });
}
