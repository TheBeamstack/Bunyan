/**
 * `@bunyan/types` — the shipped MVP `BimObjectType`s (P5). These are the REAL, registered building
 * elements, distinct from the exercise fixtures in `tests/fixtures/bim-types.ts`. The document engine
 * loads them into its Type registry; it never depends on them (D19 — the dependency runs one way).
 *
 * v1.0.0 so far: the D52 baseline, join-aware **Wall** (step 0c/3); the **Opening** (ⓙ door leaf); the layered
 * **Slab** and its void-only **Slab opening** (step 3); the layered flat or single-slope **Roof** (step 3); the **Linear member** (column and beam, D32); and the
 * **Curtain Wall** — the canonical D59 nesting probe (elements-of-elements, rule 18). The rest of the MVP set
 * lands here as the type phase proceeds. `SECTION_LIBRARY` is the shipped section palette (D33).
 */

export { FACADE_FACE_ROLES, facesWithRoles } from './exposed.js';
export { wallType } from './wall.js';
export { openingType } from './opening.js';
export { slabType, slabOpeningType } from './slab.js';
export { roofType } from './roof.js';
export { linearMemberType } from './linearmember.js';
export { SECTION_LIBRARY } from './sections.js';
export {
  curtainWallType,
  curtainWallColumnType,
  curtainWallPanelType,
  curtainWallMullionType,
} from './curtainwall.js';
