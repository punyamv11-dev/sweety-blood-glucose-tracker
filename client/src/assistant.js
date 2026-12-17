export const CHAT_SLOTS = [
  { slot: 'Morning (fasting)', pattern: /\b(?:morning(?:\s+fasting)?|fasting)\b/i },
  { slot: 'After breakfast', pattern: /\bafter\s+breakfast\b/i },
  { slot: 'After lunch', pattern: /\bafter\s+lunch\b/i },
  { slot: 'After dinner', pattern: /\bafter\s+dinner\b/i },
];

const pad = (value) => String(value).padStart(2, '0');
export function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function findSlot(text) {
  return CHAT_SLOTS.find(({ pattern }) => pattern.test(text))?.slot;
}

export function parseReadingIntent(text, today = localDateString()) {
  if (typeof text !== 'string' || !/\b(?:log|record|add|save|enter|track)\b/i.test(text)) return null;
  const slot = findSlot(text);
  if (!slot) return null;
  const dateMatch = text.match(/\b\d{4}-\d{2}-\d{2}\b/);
  let date = dateMatch?.[0] || today;
  if (/\byesterday\b/i.test(text)) {
    const previous = new Date(`${today}T12:00:00`);
    previous.setDate(previous.getDate() - 1);
    date = localDateString(previous);
  }
  const withoutDate = dateMatch ? text.replace(dateMatch[0], ' ') : text;
  const values = [...withoutDate.matchAll(/\b(\d{2,3})\s*(?:mg\s*\/\s*dl)?\b/gi)]
    .map((match) => Number(match[1]))
    .filter((value) => value >= 40 && value <= 600);
  if (!values.length) return null;
  return { date, slot, value: values.at(-1) };
}

export function parseReminderIntent(text) {
  if (typeof text !== 'string' || !/\b(?:remind|reminder|notify)\b/i.test(text)) return null;
  const slot = findSlot(text);
  const timeMatch = text.match(/\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i)
    || text.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/i);
  if (!slot || !timeMatch) return null;
  let hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2] || 0);
  const meridiem = timeMatch[3]?.toLowerCase();
  if (minute > 59 || hour > 23 || (meridiem && (hour < 1 || hour > 12))) return null;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (meridiem === 'pm' && hour !== 12) hour += 12;
  return { slot, time: `${pad(hour)}:${pad(minute)}`, enabled: true };
}
