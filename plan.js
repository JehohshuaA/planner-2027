// Pure planning logic, shared by the app and the tests. Days are 0..364, where 0 is January 1, 2027.
export const YEAR = 2027, DAYS = 365, FIRST_PASS_DAYS = 183;

export const dayIndex = iso => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(YEAR, 0, 1)) / 864e5);
};
export const isoOf = i => new Date(Date.UTC(YEAR, 0, 1 + i)).toISOString().slice(0, 10);
export const localIso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Every chapter of both readings in reading order: {id, pass, book, ch, words}
export function readingSequence(bible) {
  const chapters = (pass, b) => bible.books[b].words.map((words, i) => ({ id: `${pass}.${b}.${i + 1}`, pass, book: b, ch: i + 1, words }));
  const first = bible.books.flatMap((_, b) => chapters(1, b));
  const main = bible.second.flatMap(b => chapters(2, b)), woven = chapters(2, bible.spread);
  const total = main.reduce((s, c) => s + c.words, 0), second = [];
  let words = 0, w = 0;
  for (const c of main) {
    while (w < woven.length && words >= (w / woven.length) * total) second.push(woven[w++]);
    second.push(c); words += c.words;
  }
  return [...first, ...second, ...woven.slice(w)];
}

// Split chapters, in order, over a run of days so each day has a similar number of words.
export function spreadOver(chapters, from, to) {
  const days = Array.from({ length: to - from + 1 }, () => []);
  const total = chapters.reduce((s, c) => s + c.words, 0);
  let sum = 0;
  for (const c of chapters) {
    days[Math.min(days.length - 1, Math.floor(((sum + c.words / 2) / total) * days.length))].push(c);
    sum += c.words;
  }
  return days;
}

// rebase = {from, ids}: the unread chapters that were re-spread from that day on.
export function biblePlan(seq, rebase) {
  const base = [
    ...spreadOver(seq.filter(c => c.pass === 1), 0, FIRST_PASS_DAYS - 1),
    ...spreadOver(seq.filter(c => c.pass === 2), FIRST_PASS_DAYS, DAYS - 1),
  ];
  if (!rebase) return base;
  const moved = new Set(rebase.ids);
  const later = spreadOver(seq.filter(c => moved.has(c.id)), rebase.from, DAYS - 1);
  return base.map((d, i) => [...d.filter(c => !moved.has(c.id)), ...(later[i - rebase.from] || [])]);
}

// Reorder only the topics that are not fixed. `fixed(id, day)` says which keep their day.
export function reorder(current, canonical, mode, fixed, random = Math.random) {
  const free = new Set(current.filter((id, i) => !fixed(id, i)));
  const rest = canonical.filter(id => free.has(id));
  if (mode === 'shuffled') for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  let n = 0;
  return current.map(id => free.has(id) ? rest[n++] : id);
}

// Keep a saved order usable if the topic list changes later.
export const repairOrder = (saved, canonical) => {
  const known = new Set(canonical), kept = [...new Set(saved || [])].filter(id => known.has(id)), have = new Set(kept);
  return [...kept, ...canonical.filter(id => !have.has(id))];
};

export function streaks(dates, today) {
  const days = [...new Set(dates)].map(dayIndex).sort((a, b) => a - b), set = new Set(days);
  let best = 0, run = 0, prev = null;
  for (const d of days) { run = prev === d - 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  let t = dayIndex(today), current = 0;
  if (!set.has(t)) t--;
  while (set.has(t)) { current++; t--; }
  return { best, current };
}
