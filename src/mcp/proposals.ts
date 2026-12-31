import { readFile, rename, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { FIX_KIND_NAMES } from '../suggestions/fixes.ts';

export const WAITING = 'waiting for a person';
export const MAX_PROPOSALS = 100;

const Proposal = z.object({
  id: z.number().int().positive(),
  /** Always starts as "waiting for a person". Only a person changes it, by editing the file. */
  status: z.string(),
  createdAt: z.string(),
  taskId: z.string(),
  taskName: z.string(),
  fixKind: z.enum(FIX_KIND_NAMES),
  summary: z.string(),
  hoursSavedPerWeek: z.number(),
  assumedSavedShare: z.number(),
});
export type Proposal = z.infer<typeof Proposal>;
export type NewProposal = Omit<Proposal, 'id' | 'status' | 'createdAt'>;

export type ProposalStore = { add(proposal: NewProposal): Promise<Proposal> };

/** Keeps proposals in one JSON file. It can add a proposal, and has no way to approve, change or remove one. */
export function proposalFile(path: string, now: () => Date = () => new Date()): ProposalStore {
  let last: Promise<unknown> = Promise.resolve();

  async function readAll(): Promise<Proposal[]> {
    let text: string;
    try {
      text = await readFile(path, 'utf8');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
      throw error;
    }
    try {
      return z.array(Proposal).parse(JSON.parse(text));
    } catch {
      throw new Error(`The proposals file is damaged, so nothing was saved. Fix or move this file, then try again: ${path}`);
    }
  }

  async function addNow(proposal: NewProposal): Promise<Proposal> {
    const all = await readAll();
    const same = all.find((p) => p.status === WAITING && p.taskId === proposal.taskId && p.fixKind === proposal.fixKind);
    if (same) throw new Error(`Proposal ${same.id} already suggests this kind of fix for this task and is ${WAITING}.`);
    if (all.length >= MAX_PROPOSALS) {
      throw new Error(`There are already ${MAX_PROPOSALS} proposals. A person needs to clear some from the file first: ${path}`);
    }
    const id = Math.max(0, ...all.map((p) => p.id)) + 1;
    const saved: Proposal = { id, status: WAITING, createdAt: now().toISOString(), ...proposal };
    // Write to a second file and swap it in, so a crash cannot leave half a file.
    const draft = `${path}.tmp`;
    await writeFile(draft, `${JSON.stringify([...all, saved], null, 2)}\n`);
    await rename(draft, path);
    return saved;
  }

  return {
    /** One at a time, so two quick calls cannot overwrite each other. */
    add(proposal) {
      const result = last.then(() => addNow(proposal));
      last = result.catch(() => undefined);
      return result;
    },
  };
}
