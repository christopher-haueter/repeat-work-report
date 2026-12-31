/** The most points each part can give. Time counts most, because time is what a fix gives back. */
export const WEIGHTS = { time: 70, repeats: 20, people: 10 } as const;

export type Measured = { id: string; minutes: number; runs: number; people: number };
export type Score = { time: number; repeats: number; people: number; total: number };

/**
 * Worth fixing, 0 to 100. Each part compares the task with the biggest one in the list:
 * the task with the most minutes gets all 70 time points, one with half as many gets 35.
 * Ties go to more minutes, then more repeats, then the id, so the order never jumps about.
 */
export function rankTasks<T extends Measured>(tasks: readonly T[]): (T & { score: Score })[] {
  const most = (pick: (task: T) => number) => Math.max(1, ...tasks.map(pick));
  const mostMinutes = most((task) => task.minutes);
  const mostRuns = most((task) => task.runs);
  const mostPeople = most((task) => task.people);

  return tasks
    .map((task) => {
      const time = (WEIGHTS.time * task.minutes) / mostMinutes;
      const repeats = (WEIGHTS.repeats * task.runs) / mostRuns;
      const people = (WEIGHTS.people * task.people) / mostPeople;
      return { ...task, score: { time, repeats, people, total: time + repeats + people } };
    })
    .sort(
      (a, b) =>
        b.score.total - a.score.total || b.minutes - a.minutes || b.runs - a.runs || (a.id < b.id ? -1 : 1),
    );
}
