// Settings live in this browser's localStorage. Nothing is sent anywhere.

const KEY = 'tasksmap.settings.v1';

export const DEFAULTS = {
  clientId: '', // your Google OAuth Web client ID (not a secret, but keep it out of the repo)
  defaultAddress: '', // where items without a location go
  daysAhead: 30, // how far ahead to load calendar events
  daysBehind: 1, // how far back to load calendar events
  showCompletedTasks: false,
  showPastEvents: true,
};

export function loadSettings(fromConfig = {}) {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    saved = {};
  }
  // fromConfig comes from the optional, git-ignored js/config.js (see config.example.js).
  return { ...DEFAULTS, ...fromConfig, ...saved };
}

export function saveSettings(settings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
