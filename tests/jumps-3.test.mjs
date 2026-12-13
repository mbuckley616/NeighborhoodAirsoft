// Tests only, 13 Dec 2026: the last third of the scenario ids opened by their jump links (tests/jumps.test.mjs has the
// extras and the first third, jumps-2 the second); split from two halves when the first outgrew run.mjs's 10 minutes on CI.
import { jumpSuite } from './jumps.test.mjs';
await jumpSuite(3);
