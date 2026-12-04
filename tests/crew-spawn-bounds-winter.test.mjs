// v1.507: tests/crew-spawn-bounds.test.mjs's start checks over the winter's team matches (the fall's are in
// tests/crew-spawn-bounds-seasons.test.mjs): the two seasons in one suite ran past run.mjs's 10 minutes.
globalThis.CSB_SEASON = 'winter';
await import('./crew-spawn-bounds.test.mjs');
