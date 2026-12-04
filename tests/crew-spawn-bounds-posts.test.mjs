// v1.393 (D.57 step 1): tests/crew-spawn-bounds.test.mjs's start checks (every kid inside the field, no two on one spot
// or one post) over the 14 matches your crew plays from `crewPosts`: the 12 solo matches turned crew and the 2 CLUTCH (crew since v1.524).
// Split off because one suite over all 46 ran past run.mjs's 10 minutes.
// v1.491 (the weekly run of 5bb6828): Nick started 1.37 m from you in Take the North Fort, spread round your start before
// the fort's back wall nudged you 0.26 m; enterScenario now nudges your start first. The summer's 14 only (CSB_SEASON).
// v1.524 (D.106): with the two CLUTCH defends turned crew, 14 matches (v1.526: 17, this suite the first 6, -posts-2 and
// -posts-3 the rest); this suite took the first 7 in ladder order,
// tests/crew-spawn-bounds-posts-2.test.mjs the rest.
globalThis.CSB_POSTS = true;
await import('./crew-spawn-bounds.test.mjs');
