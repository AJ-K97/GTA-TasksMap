import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findAddressInText, isOnlineLocation, normalizeEvent, normalizeTask, sortItems, statusFor } from '../js/extract.js';

test('finds a labelled location in task notes', () => {
  assert.equal(findAddressInText('Buy paint', 'Location: Bunnings Armadale'), 'Bunnings Armadale');
  assert.equal(findAddressInText('Buy paint', 'call first\nWhere - Kmart Carousel'), 'Kmart Carousel');
});

test('finds a street address in a task title', () => {
  assert.equal(
    findAddressInText('Drop off parcel at 12 Smith St, Armadale WA 6112'),
    '12 Smith St, Armadale WA 6112',
  );
  assert.equal(findAddressInText('Visit 4/120 Albany Highway'), '4/120 Albany Highway');
});

test('finds a pinned place', () => {
  assert.equal(findAddressInText('Dinner 📍 Fremantle Markets'), 'Fremantle Markets');
});

test('returns null when there is no clear address', () => {
  assert.equal(findAddressInText('Call mum', 'about 3 things'), null);
  assert.equal(findAddressInText('Buy 2 apples'), null);
  assert.equal(findAddressInText('Pay bill', 'Location: https://example.com/pay'), null);
});

test('detects video-call locations', () => {
  assert.ok(isOnlineLocation('https://zoom.us/j/123'));
  assert.ok(isOnlineLocation('Microsoft Teams Meeting teams.microsoft.com'));
  assert.ok(!isOnlineLocation('Perth Airport'));
});

test('normalizes a timed calendar event', () => {
  const now = new Date('2026-12-11T23:00:00Z');
  const item = normalizeEvent({
    id: 'abc', summary: 'Dentist', location: '1 Example St, Perth WA',
    start: { dateTime: '2026-12-12T09:00:00+08:00' }, end: { dateTime: '2026-12-12T10:00:00+08:00' },
    htmlLink: 'https://www.google.com/calendar/event?eid=abc',
  }, 'Personal', now);
  assert.equal(item.kind, 'event');
  assert.equal(item.locationText, '1 Example St, Perth WA');
  assert.equal(item.status, 'upcoming');
  assert.equal(item.source, 'Personal');
  assert.ok(item.link.startsWith('https://'));
});

test('an event with a video link has no physical location', () => {
  const item = normalizeEvent({
    id: 'v', summary: 'Standup', location: 'https://meet.google.com/xyz',
    start: { dateTime: '2026-12-12T09:00:00+08:00' }, end: { dateTime: '2026-12-12T09:15:00+08:00' },
  });
  assert.equal(item.locationText, null);
  assert.equal(item.online, true);
});

test('event happening now gets the now status', () => {
  const now = new Date('2026-12-12T01:30:00Z');
  const item = normalizeEvent({
    id: 'n', summary: 'Gym', start: { dateTime: '2026-12-12T09:00:00+08:00' }, end: { dateTime: '2026-12-12T10:00:00+08:00' },
  }, 'Cal', now);
  assert.equal(item.status, 'now');
});

test('unsafe links are dropped', () => {
  const item = normalizeEvent({ id: 'x', summary: 'x', start: { date: '2026-12-12' }, end: { date: '2026-12-13' }, htmlLink: 'javascript:alert(1)' });
  assert.equal(item.link, null);
  assert.equal(item.allDay, true);
});

test('normalizes tasks and marks overdue ones', () => {
  const now = new Date(2026, 11, 12, 10, 0);
  const overdue = normalizeTask({ id: 't1', title: 'Pay rego', due: '2026-12-10T00:00:00.000Z', status: 'needsAction' }, 'My Tasks', now);
  const today = normalizeTask({ id: 't2', title: 'Water plants', due: '2026-12-12T00:00:00.000Z', status: 'needsAction' }, 'My Tasks', now);
  const done = normalizeTask({ id: 't3', title: 'Done thing', status: 'completed' }, 'My Tasks', now);
  assert.equal(overdue.status, 'overdue');
  assert.equal(today.status, 'upcoming');
  assert.equal(done.status, 'done');
  assert.equal(today.due.getDate(), 12);
  assert.equal(overdue.locationText, null);
});

test('sorts live and overdue items first', () => {
  const now = new Date(2026, 11, 12, 10, 0);
  const a = { kind: 'task', due: new Date(2026, 11, 20), completed: false };
  const b = { kind: 'task', due: new Date(2026, 11, 1), completed: false };
  const c = { kind: 'task', due: null, completed: false };
  for (const i of [a, b, c]) i.status = statusFor(i, now);
  assert.deepEqual(sortItems([c, a, b]).map((i) => i.status), ['overdue', 'upcoming', 'upcoming']);
  assert.equal(sortItems([c, a, b])[2], c);
});
