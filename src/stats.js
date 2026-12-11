'use strict';
// Zaehlt Hiebe, Kekse und fertige Claude-Aufgaben je Tag, aufgehoben werden 7 Tage.
// Ohne DOM, damit die Tests es direkt laden koennen.
(function (root) {
  const KEYS = ['hits', 'cookies', 'tasks'];

  // 'YYYY-MM-DD', 6 Tage vor dem gegebenen Tag
  const oldest = (day) => new Date(Date.parse(day) - 6 * 86_400_000).toISOString().slice(0, 10);

  function day(all, d) {
    const out = {};
    for (const k of KEYS) out[k] = (all[d] && all[d][k]) || 0;
    return out;
  }

  function week(all, today) {
    const sum = day({}, today);
    for (const d in all) {
      if (d < oldest(today) || d > today) continue;
      for (const k of KEYS) sum[k] += all[d][k] || 0;
    }
    return sum;
  }

  function add(all, today, key, n = 1) {
    const out = {};
    for (const d in all) if (d >= oldest(today)) out[d] = all[d];
    out[today] = day(all, today);
    out[today][key] += n;
    return out;
  }

  // stored = bisherige Statistik, old = frueherer Tageszaehler { day, n }
  function load(stored, old) {
    if (stored) return stored;
    return old ? { [old.day]: { hits: old.n } } : {};
  }

  const Stats = { day, week, add, load };
  if (typeof module !== 'undefined' && module.exports) module.exports = Stats;
  else root.Stats = Stats;
})(typeof window === 'undefined' ? globalThis : window);
