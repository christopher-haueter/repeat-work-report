export type Rates = {
  /** What an hour of work costs, in dollars. */
  hourlyRate: number;
  weeksPerYear: number;
};

/** Made-up starting values. The page and the connector both let people change them. */
export const DEFAULT_RATES: Rates = { hourlyRate: 38, weeksPerYear: 48 };

export type Cost = { hoursPerWeek: number; costPerWeek: number; costPerYear: number };

export function costOf(minutesPerWeek: number, rates: Rates): Cost {
  const hoursPerWeek = minutesPerWeek / 60;
  const costPerWeek = hoursPerWeek * rates.hourlyRate;
  return { hoursPerWeek, costPerWeek, costPerYear: costPerWeek * rates.weeksPerYear };
}

/** What comes back if a fix removes this share (0 to 1) of the time. */
export function savingsOf(minutesPerWeek: number, savedShare: number, rates: Rates): Cost {
  return costOf(minutesPerWeek * savedShare, rates);
}
