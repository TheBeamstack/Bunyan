# STATE — Bunyan, rendered from `state.json` by scripts/state.py; never edited by hand

next: blocked: depends on T-082 (claimed) — T-083

## Claims

- T-082 zayd on task/T-082-a-small-house-s-doors-and-windows-are-co

## Review

none

## Awaiting approval (R93)

none

## Waits for the owner's session

- T-023 The kernel boots on the pc's system Chrome, confirmed there — 10 min

## BLOCKED

- T-083 — depends on T-082 (claimed)
- T-084 — depends on T-083 (ready)

## Open blockers

- B-20261128-08 PR #149 review: T-066 done-when 3 re-measured unmet, first save after an open holds the main thread 2106 ms at 16k — need: builder: zayd re-run node tools/browser-check/named-save.mjs on PR #149 for T-066 once T-079's filed build row merges, and send it back to review only on exit 0
- B-20261205-01 B-20261128-08's ticket cannot be performed: T-066 is parked with no holder, so agent_finish --continue refuses the sync of PR #149 — need: steward: re-attach T-066 to an approved milestone (proposed M-bunyan-06 is absent from docs/MILESTONES.toml) and make it ready, so agent_finish.py --seat zayd T-066 --continue can merge origin/main into PR #149 before the named-save re-run
