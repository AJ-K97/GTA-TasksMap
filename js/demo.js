// Made-up sample data so you can see the map without signing in.
// Coordinates are filled in directly, so demo mode needs no geocoding.

export const DEMO_HOME = { lat: -31.9523, lng: 115.8613, label: 'Perth CBD (demo home)' };

const places = {
  park: { lat: -31.9606, lng: 115.8314, text: 'Kings Park, Perth' },
  beach: { lat: -31.9576, lng: 115.7509, text: 'Cottesloe Beach' },
  airport: { lat: -31.9385, lng: 115.9672, text: 'Perth Airport' },
  market: { lat: -32.0569, lng: 115.7439, text: 'Fremantle Markets' },
  stadium: { lat: -31.9512, lng: 115.8891, text: 'Optus Stadium' },
};

function at(dayOffset, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function event(id, title, place, start, hours, notes = '') {
  const end = new Date(start.getTime() + hours * 3600_000);
  return {
    id: `demo-event:${id}`, kind: 'event', title, notes, start, end, allDay: false,
    due: null, completed: false, online: false, source: 'Demo calendar', link: null,
    locationText: place ? place.text : null,
    ...(place ? { lat: place.lat, lng: place.lng, usedDefault: false } : {}),
  };
}

function task(id, title, dueOffset, place = null, notes = '') {
  const due = dueOffset == null ? null : at(dueOffset, 0);
  return {
    id: `demo-task:${id}`, kind: 'task', title, notes, start: null, end: null, allDay: true,
    due, completed: false, online: false, source: 'Demo tasks', link: null,
    locationText: place ? place.text : null,
    ...(place ? { lat: place.lat, lng: place.lng, usedDefault: false } : {}),
  };
}

export function demoItems() {
  const now = new Date();
  return [
    event('1', 'Morning run', places.park, at(0, now.getHours(), 0), 1.5),
    event('2', 'Lunch with friends', places.market, at(1, 12, 30), 2),
    event('3', 'Pick up visitors', places.airport, at(2, 18, 0), 1),
    event('4', 'Football match', places.stadium, at(4, 19, 30), 3),
    event('5', 'Video call with the bank', null, at(1, 9, 0), 0.5, 'Online meeting'),
    event('6', 'Sunset swim', places.beach, at(3, 17, 45), 1.5),
    task('1', 'Renew car registration', -2),
    task('2', 'Water the garden', 0),
    task('3', 'Book dentist', 5),
    task('4', 'Return library books', 1, null, 'Location: Perth CBD library'),
    task('5', 'Sort out the shed', null),
  ];
}
