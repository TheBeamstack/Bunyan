# STATE — Bunyan, rendered from `state.json` by scripts/state.py; never edited by hand

next: blocked: steward: make T-023 pass state.py or drop it — T-023

## Claims

- T-079 zayd on task/T-079-a-design-names-how-the-first-named-save

## Review

none

## Awaiting approval (R93)

none

## BLOCKED

- T-023 — B-20261128-11 open

## Open blockers

- B-20261128-08 PR #149 review: T-066 done-when 3 re-measured unmet, first save after an open holds the main thread 2106 ms at 16k — need: builder: zayd re-run node tools/browser-check/named-save.mjs on PR #149 for T-066 once T-079's filed build row merges, and send it back to review only on exit 0
- B-20261128-09 PR #150 review: T-079 done-when 3 unmet, R9's re-run command exits 2 and R8 depends on T-066, which waits on R9 — need: builder: zayd give R9's done-when and verify the --playwright and --browser arguments, and order R8 and R9 so neither waits on T-066 while T-066's 200 ms bar waits on them
- B-20261128-10 agent-start refuses: diwan-state commit 182bb13ed9f7 (edit T-023 by brahim) fails state.py verify — need: diwan: make state.py verify accept or supersede diwan-state commit 182bb13ed9f7 (edit T-023 by brahim, adds note+milestone M-bunyan-04) so agent_start.py exits 0 for the Bunyan lane
- B-20261128-11 stop rule: T-023, refused twice by state.py: diwan-state: 1 commit(s) no transition made: 182bb13ed9f7 state is not its state-op (edit T-023) applied to its parent — need: steward: make T-023 pass state.py or drop it
