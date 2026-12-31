/** The four kinds of fix, each with the share of the time it is assumed to save. The shares are guesses. */
export const FIX_KINDS = {
  stop: { label: 'Stop doing it', savedShare: 0.9 },
  template: { label: 'Use a template', savedShare: 0.4 },
  existing_tool: { label: 'Use an existing tool', savedShare: 0.6 },
  automation: { label: 'Build a small automation', savedShare: 0.8 },
} as const;

export type FixKind = keyof typeof FIX_KINDS;
export const FIX_KIND_NAMES = Object.keys(FIX_KINDS) as [FixKind, ...FixKind[]];
