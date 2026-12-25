const relativeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });

export function formatDateTime(value) {
  return dateFormat.format(new Date(value));
}

export function formatRelative(value) {
  const seconds = Math.round((new Date(value) - Date.now()) / 1000);
  if (seconds > -10) return 'just now';
  if (seconds > -60) return relativeFormat.format(seconds, 'second');
  // Math.ceil (not round) so a value just shy of the next unit does not display as its full size.
  if (seconds > -3600) return relativeFormat.format(Math.ceil(seconds / 60), 'minute');
  if (seconds > -86_400) return relativeFormat.format(Math.ceil(seconds / 3600), 'hour');
  return relativeFormat.format(Math.ceil(seconds / 86_400), 'day');
}

export function pluralize(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}
