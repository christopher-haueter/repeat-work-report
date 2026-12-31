import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { log, LOG_WEEKS } from '../data/log.ts';
import { proposalFile } from './proposals.ts';
import { makeServer } from './tools.ts';

const path = process.env.PROPOSALS_FILE || fileURLToPath(new URL('../../proposals.json', import.meta.url));
const server = makeServer(log, LOG_WEEKS, proposalFile(path));
await server.connect(new StdioServerTransport());

// Standard output carries the protocol, so messages for people go to standard error.
console.error(`Repeat work report is ready. Proposals are saved in ${path}`);
