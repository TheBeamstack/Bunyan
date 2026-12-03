# STATE — Bunyan, rendered from `state.json` by scripts/state.py; never edited by hand

next: nothing

## Claims

- T-079 zayd on task/T-079-a-design-names-how-the-first-named-save

## Review

none

## Awaiting approval (R93)

none

## Waits for the owner's session

- T-023 The kernel boots on the pc's system Chrome, confirmed there — 10 min

## BLOCKED

none

## Open blockers

- B-20261128-08 PR #149 review: T-066 done-when 3 re-measured unmet, first save after an open holds the main thread 2106 ms at 16k — need: builder: zayd re-run node tools/browser-check/named-save.mjs on PR #149 for T-066 once T-079's filed build row merges, and send it back to review only on exit 0
- B-20261128-09 PR #150 review: T-079 done-when 3 unmet, R9's re-run command exits 2 and R8 depends on T-066, which waits on R9 — need: builder: zayd give R9's done-when and verify the --playwright and --browser arguments, and order R8 and R9 so neither waits on T-066 while T-066's 200 ms bar waits on them
- B-20261203-01 agent-start skips T-079: B-20261128-09's need names neither T-079 nor PR #150, so ticket_seats reads it as a stop holding zayd — need: steward: re-file B-20261128-09's need as a ticket naming PR #150 and zayd, so agent_start admits zayd to T-079
- B-20261203-02 PR #150 rework ticket: B-20261128-09's finding names T-066, so it read as a stop on T-079 instead of zayd's ticket — need: builder: zayd rework PR #150 for T-079 per B-20261128-09: give R9's done-when, verify the --playwright and --browser arguments, and order R8 and R9 so neither waits on T-066
