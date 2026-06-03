function parseNumber(value, fallback = 0) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  let s = String(value).trim();
  if (!s) return fallback;
  // Remove common currency symbols, spaces and thousand separators
  s = s.replace(/[,\s\$\u20AC\u00A3\u00A5]/g, '');
  // Remove any characters except digits, dot and minus
  s = s.replace(/[^0-9.-]/g, '');
  if (s === '' || s === '.' || s === '-' ) return fallback;
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = { parseNumber };
