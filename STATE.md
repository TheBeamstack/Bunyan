# STATE — Bunyan, rendered from `state.json` by scripts/state.py; never edited by hand

next: blocked: depends on T-095 (claimed) — T-097

## Claims

- T-095 zayd on task/T-095-a-linear-dimension-between-two-wall-face

## Review

none

## Awaiting approval (R93)

none

## Waits for the owner's session

- T-023 The kernel boots on the pc's system Chrome, confirmed there — 10 min

## BLOCKED

- T-097 — depends on T-095 (claimed)
- T-098 — depends on T-097 (ready)
- T-099 — depends on T-098 (ready)

## Open blockers

- B-20261217-01 T-095: core.deleteView silently orphans a dimension's viewId — need: builder: zayd add dimensions naming the view to viewReferrers in commands.ts on T-095 PR #172, with a test that core.deleteView is refused naming the dimension unless acknowledge
