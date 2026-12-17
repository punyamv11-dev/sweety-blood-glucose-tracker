import test from 'node:test';
import assert from 'node:assert/strict';
import { duplicateSlotMessage, isValidISODate, validateReading } from '../src/validation.js';

const validReading = { date: '2026-10-15', slot: 'After lunch', value: 110 };
const fixedToday = '2026-10-15';

test('accepts a valid reading', () => {
  assert.equal(validateReading(validReading, fixedToday), null);
});

test('requires a glucose value', () => {
  assert.equal(validateReading({ ...validReading, value: '' }, fixedToday), 'Please enter a glucose value.');
});

test('requires an integer between 40 and 600 mg/dl', () => {
  for (const value of [39, 601, 100.5, 'not a number']) {
    assert.equal(validateReading({ ...validReading, value }, fixedToday), 'Value must be between 40 and 600 mg/dl.');
  }
});

test('rejects future and impossible calendar dates', () => {
  assert.equal(validateReading({ ...validReading, date: '2026-10-16' }, fixedToday), 'Date cannot be in the future.');
  assert.equal(isValidISODate('2026-02-30'), false);
  assert.equal(validateReading({ ...validReading, date: '2026-02-30' }, fixedToday), 'Date cannot be in the future.');
});

test('accepts only one of the four defined slots', () => {
  assert.equal(validateReading({ ...validReading, slot: 'Midnight' }, fixedToday), 'Choose a valid time slot.');
});

test('formats duplicate-slot messages with the right article', () => {
  assert.equal(duplicateSlotMessage('After lunch'), 'You already have an After lunch reading for this date.');
  assert.equal(duplicateSlotMessage('Morning (fasting)'), 'You already have a Morning (fasting) reading for this date.');
});
