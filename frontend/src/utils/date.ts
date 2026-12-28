/** Returns YYYY-MM-DD using the user's local device calendar date (avoids UTC midnight shift). */
export const getLocalDateString = (offsetDays: number = 0): string => {
  const d = new Date();
  if (offsetDays !== 0) {
    d.setDate(d.getDate() + offsetDays);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Formats "HH:MM:SS" or "HH:MM" into crisp 12-hour AM/PM (e.g. "6:00 AM"). */
export const formatTime12h = (raw: string): string => {
  if (!raw) return '';
  const parts = raw.split(':');
  const h = parseInt(parts[0], 10);
  const m = (parts[1] || '00').slice(0, 2);
  if (Number.isNaN(h)) return raw;
  const period = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
};
