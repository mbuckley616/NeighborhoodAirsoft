// v1.526 (D.111): tests/crew-spawn-bounds.test.mjs's start checks over the last 5 (in ladder order) of the 17 matches your
// crew plays from `crewPosts`; the first 12 are in tests/crew-spawn-bounds-posts.test.mjs and -posts-2. Winnmark's three
// holds turned crew made it 34 entries, too many for two suites under run.mjs's 10 minutes.
globalThis.CSB_POSTS = 3;
await import('./crew-spawn-bounds.test.mjs');
