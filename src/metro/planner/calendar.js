export const DAY = 86400;
const IST_OFFSET = 5.5 * 3600,
  SERVICE_BY_WEEKDAY = ['sunday', 'monday', 'weekday', 'weekday', 'weekday', 'weekday', 'weekday'];

const pad = (n) => String(n).padStart(2, '0');

// days since 1 January 1970, and seconds after midnight, both in India
export const now = () => {
  const seconds = Math.floor(Date.now() / 1000) + IST_OFFSET;
  return { day: Math.floor(seconds / DAY), t: seconds % DAY };
};

export const date = (day) => new Date(day * DAY * 1000);

export const hourOf = (t) => (((t / 3600) % 24) + 24) % 24;

export const clock = (t) => {
  const minutes = ((Math.floor(t / 60) % 1440) + 1440) % 1440,
    hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${pad(minutes % 60)} ${hours < 12 ? 'am' : 'pm'}`;
};

export function makeCalendar(exceptions) {
  const dateKey = (day) => date(day).toISOString().slice(0, 10).replaceAll('-', '');
  const serviceOf = (day) => exceptions[dateKey(day)] || SERVICE_BY_WEEKDAY[date(day).getUTCDay()];
  const isQuietDay = (day) => ['sunday', 'holiday'].includes(serviceOf(day)) || date(day).getUTCDay() == 6;
  return { serviceOf, isQuietDay };
}
