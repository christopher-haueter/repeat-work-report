/** Words that say nothing about which task it is. */
const SKIP = new Set(
  'a about again an and any by for from in is it my new of on or second the third time to up with'.split(' '),
);

/** Office words that mean the same thing. Short on purpose, and easy to add to. */
const SAME: Record<string, string> = {
  inv: 'invoice',
  amount: 'total',
  signoff: 'approval',
  approve: 'approval',
  nudge: 'chase',
  reminder: 'chase',
  chasing: 'chase',
  following: 'chase',
  number: 'figure',
  weekly: 'week',
  daily: 'day',
  today: 'day',
};

/** "Invoices #4821, totals" becomes ["invoice", "total"]. */
export function keyWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replaceAll('sign-off', 'signoff')
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '' && !/\d/.test(word))
    .map(singular)
    .map((word) => SAME[word] ?? word)
    .filter((word) => !SKIP.has(word));
  return [...new Set(words)].sort();
}

function singular(word: string): string {
  return word.length > 3 && /[^sui]s$/.test(word) ? word.slice(0, -1) : word;
}

/** Shared words divided by all different words: 1 is the same, 0 is nothing in common. */
export function likeness(a: readonly string[], b: readonly string[]): number {
  const all = new Set([...a, ...b]);
  if (all.size === 0) return 0;
  const shared = a.filter((word) => b.includes(word)).length;
  return shared / all.size;
}
