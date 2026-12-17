import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReadingIntent, parseReminderIntent } from '../../client/src/assistant.js';

test('parses an explicit reading log request', () => {
  assert.deepEqual(parseReadingIntent('Log 110 after breakfast', '2026-12-17'), {
    date: '2026-12-17', slot: 'After breakfast', value: 110,
  });
});

test('parses a reminder time into 24-hour format', () => {
  assert.deepEqual(parseReminderIntent('Remind me after lunch at 1 pm'), {
    slot: 'After lunch', time: '13:00', enabled: true,
  });
});

test('does not infer a reading without an explicit logging request', () => {
  assert.equal(parseReadingIntent('My morning reading was 110'), null);
});
