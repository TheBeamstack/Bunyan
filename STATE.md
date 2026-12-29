# STATE — Bunyan, rendered from `state.json` by scripts/state.py; never edited by hand

next: reviewer (box): approve — T-126

## Claims

- T-127 zayd on task/T-127-a-section-cut-through-a-full-revolve-s-s

## Review

- T-122 PR #203 by zayd — reviewer (box): PR #203

## Awaiting approval (R93)

- T-126 The owner's Chrome saves, re-saves and opens a .bnn through the real system dialog

## Waits for the owner's session

- T-023 The kernel boots on the pc's system Chrome, confirmed there — 10 min

## BLOCKED

none

## Open blockers

- B-20261229-02 T-127 PR #207 CI red at 9c36d77: re-seed gate, goldens touched but no value moved — need: builder: zayd: make the re-seed gate green on PR #207 for T-127, either by a Re-seed-unchanged: trailer stating why no golden value moves or by dropping the seededAt-only golden change, then push
- B-20261229-03 R93: T-126 not approved, its done-when needs desktop Chrome but it has no requires: browser — need: steward: add requires: browser to T-126 with state.py edit T-126 --requires browser, then hmdnah re-runs approve
