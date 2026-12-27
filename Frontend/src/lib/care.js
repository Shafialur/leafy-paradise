/** Short labels for plant cards, derived from the full care text shown on the plant page. */

export function sunShort(text = '') {
  const t = text.toLowerCase();
  if (!t) return '';
  if (t.includes('low')) return 'Low light';
  if (t.includes('indirect')) return 'Indirect light';
  if (t.includes('full sun')) return 'Full sun';
  if (t.includes('partial')) return 'Partial sun';
  if (t.includes('bright')) return 'Bright light';
  return firstClause(text);
}

export function waterShort(text = '') {
  const t = text.toLowerCase();
  if (!t) return '';
  const every = text.match(/every\s+[\d\u2013-]+\s+(?:days?|weeks?)/i);
  if (every) return capitalise(every[0]);
  if (t.includes('daily')) return 'Daily';
  if (t.includes('twice a week')) return 'Twice a week';
  if (t.includes('weekly')) return 'Weekly';
  if (t.includes('moist')) return 'Keep moist';
  if (t.includes('dry')) return 'When dry';
  return firstClause(text);
}

function firstClause(text) {
  const clause = text.split(/[,;]/)[0].trim();
  return clause.length > 22 ? `${clause.slice(0, 21).trimEnd()}\u2026` : clause;
}

function capitalise(s) {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
