# STATE — Bunyan, rendered from `state.json` by scripts/state.py; never edited by hand

next: blocked: depends on T-103 (claimed) — T-106

## Claims

- T-103 zayd on task/T-103-a-grid-binding-can-name-one-end-of-an-el

## Review

none

## Awaiting approval (R93)

none

## Waits for the owner's session

- T-023 The kernel boots on the pc's system Chrome, confirmed there — 10 min

## BLOCKED

- T-106 — depends on T-103 (claimed)

## Open blockers

- B-20261223-01 T-103: an unvalidated DatumConstraint.end from a .bnn crashes the cache key and writes onto Object.prototype — need: builder: zayd make gridPointsOf on T-103 (PR #182) resolve only end values 'start' and 'end' and skip any other, with a test that a loaded scene carrying end 'middle' or '__proto__' neither throws nor writes onto Object.prototype
- B-20261223-02 stop rule: lane bunyan, refused twice by state.py: --milestone M-bunyan-11 is not an approved milestone of docs/MILESTONES.toml (R92). — need: steward: remove what makes state.py refuse in this lane
- B-20261223-03 stop rule: lane bunyan, refused twice by agent_start.py: no ready task seat 'zayd' can satisfy. — need: steward: remove what makes agent_start.py refuse in this lane
