// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Which stored views the plan and elevation panels draw (T-088, `P5_step3_slab_design.md` §6 b). Pure,
 * so the choice is testable without a kernel; `App` re-projects whatever it returns on every edit.
 */

import type { ViewDescriptor } from '@bunyan/document';

export interface ViewPick {
  /** Every stored plan view, in scene order — the picker's options. */
  readonly plans: readonly ViewDescriptor[];
  /** The chosen plan while it exists, else the first; `null` when there is none. */
  readonly plan: ViewDescriptor | null;
  /** The first stored elevation, or `null`. */
  readonly elevation: ViewDescriptor | null;
}

export function pickViews(
  views: Readonly<Record<string, ViewDescriptor>> | undefined,
  chosenPlanId: string | null,
): ViewPick {
  const all = Object.values(views ?? {});
  const plans = all.filter((v) => v.kind === 'plan');
  return {
    plans,
    plan: plans.find((v) => v.id === chosenPlanId) ?? plans[0] ?? null,
    elevation: all.find((v) => v.kind === 'elevation') ?? null,
  };
}
