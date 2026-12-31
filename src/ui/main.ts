import { log, LOG_WEEKS } from '../data/log.ts';
import { mount, type Store } from './page.ts';

function browserStore(): Store | undefined {
  try {
    return window.localStorage;
  } catch {
    // Reading localStorage throws inside some sandboxed frames.
    return undefined;
  }
}

mount(document, log, LOG_WEEKS, browserStore());
