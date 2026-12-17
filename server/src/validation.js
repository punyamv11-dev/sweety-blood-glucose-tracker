export const SLOTS = [
  'Morning (fasting)',
  'After breakfast',
  'After lunch',
  'After dinner',
];

export function isValidISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function localTodayISO(now = new Date()) {
  const pad = (part) => String(part).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function validateReading({ date, slot, value }, today = localTodayISO()) {
  if (value === '' || value == null) return 'Please enter a glucose value.';
  if (!Number.isInteger(Number(value)) || Number(value) < 40 || Number(value) > 600)
    return 'Value must be between 40 and 600 mg/dl.';
  if (!isValidISODate(date) || date > today) return 'Date cannot be in the future.';
  if (!SLOTS.includes(slot)) return 'Choose a valid time slot.';
  return null;
}

export function duplicateSlotMessage(slot) {
  const article = slot?.startsWith('After ') ? 'an' : 'a';
  return `You already have ${article} ${slot} reading for this date.`;
}
