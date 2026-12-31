export function dollars(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

/** For headlines: rounded to the nearest hundred, or the nearest ten when small. */
export function aboutDollars(amount: number): string {
  const step = amount >= 1000 ? 100 : 10;
  return dollars(Math.round(amount / step) * step);
}

export function hours(value: number): string {
  return value.toFixed(1);
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
