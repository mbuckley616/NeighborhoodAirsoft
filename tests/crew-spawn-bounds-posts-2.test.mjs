// v1.524 (D.106): tests/crew-spawn-bounds.test.mjs's start checks over the last 7 (in ladder order) of the 14 matches your
// crew plays from `crewPosts`; the first 7 are in tests/crew-spawn-bounds-posts.test.mjs. The two CLUTCH defends turned
// crew made it 28 entries, past run.mjs's 10 minutes in one suite.
globalThis.CSB_POSTS = 2;
await import('./crew-spawn-bounds.test.mjs');
