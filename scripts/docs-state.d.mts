/**
 * Types for `docs-state.mjs` — the shared handoff-doc model.
 *
 * ⚠ The implementation stays plain Node ESM so `pnpm state` runs with no build step; these
 * declarations exist so `tests/docs-budget.test.ts` typechecks under `strict`.
 */

export declare const BUDGET: {
  currentState: number;
  section7: number;
  maxAbstracts: number;
  decisions: number;
};

/** The eight mandatory fields of a §7 entry abstract. */
export declare const ABSTRACT_FIELDS: readonly string[];

export declare const MARKERS: {
  state: { begin: string; end: string };
  fresh: { begin: string; end: string };
};

/** One parsed §7 abstract. */
export interface EntryAbstract {
  /** Legacy entries: the bare number as written (`"88"`). New-scheme: `"T-091"` or `"STEWARD-<slug>"`. */
  id: string;
  /**
   * A comparable sort key — legacy entries keep their real number; new-scheme entries (which carry no
   * comparable number of their own) get a synthetic one assigned from §7's own newest-first array
   * order, always higher than any legacy number that can coexist with them. Never render this to a
   * human — render `id`.
   */
  n: number;
  /** `'legacy' | 'T'` — which heading form produced this entry. */
  scheme: 'legacy' | 'T';
  /**
   * THE STABLE IDENTITY — what anything durable records instead of `.n` (T-024). A legacy entry's is
   * the number its author wrote; a new-scheme entry's is `"<id> — <date> — <seat>"`, the three
   * authored fields of its own heading. Unlike `.n` it does not move when an entry is prepended.
   */
  key: number | string;
  date: string;
  /** Alias of `seat`, kept for every pre-existing call site that reads `.agent`. */
  agent: string;
  seat: string;
  headline: string;
  /** Each field's FIRST PHYSICAL LINE only — what the schema checks live on. */
  fields: Record<string, string>;
  /**
   * Each field's COMPLETE text, indented continuation lines joined back on.
   *
   * ⚠⚠ Any check that SEARCHES a field for a marker must read this, never `fields`. A marker written
   * after any lead-in lands on line 2, where `fields` cannot see it.
   *
   * ⚠ THE OLD REASON GIVEN HERE WAS FALSE, and Entry 76's correction missed this fourth copy of it
   * (found Entry 80). It said these docs are "prettier-formatted at `printWidth: 100`, so the line
   * break is placed by sentence length rather than by the author" — but `docs/CURRENT_STATE.md`, the only
   * file this parser opens, is in `.prettierignore`. The wrapping is placed BY HAND, which makes
   * `fieldsFull` more necessary rather than less: nothing maintains those breaks and no gate watches
   * them. See `parseAbstracts` in `docs-state.mjs`.
   */
  fieldsFull: Record<string, string>;
  raw: string;
}

/** The base of the synthetic range `parseAbstracts` mints from §7 position. */
export declare const SYNTHETIC_ENTRY_BASE: number;
/** True when a number is one minted from §7 position rather than one an author wrote. */
export declare function isSyntheticEntryNumber(n: unknown): boolean;
/** The shape `abstractKey` writes for a new-scheme entry: `"<id> — <date> — <seat>"`. */
export declare const ENTRY_KEY: RegExp;
/** The stable identity of an abstract — see `EntryAbstract.key`. */
export declare function abstractKey(a: {
  scheme: 'legacy' | 'T';
  n: number;
  id: string;
  date: string;
  seat: string;
}): number | string;

/**
 * An abstract as the ARCHIVE carries it — identity fields only, parsed from a `docs/PHASE_LOG.md`
 * heading. `EntryAbstract` is structurally one of these plus §7's parsed body.
 */
export interface RecordedAbstract {
  id: string;
  /** `null` for an archived new-scheme abstract: it has no §7 position, and minting one would lie. */
  n: number | null;
  scheme: 'legacy' | 'T';
  key: number | string;
  date: string;
  agent: string;
  seat: string;
  headline: string;
}

/**
 * §7's window PLUS `docs/PHASE_LOG.md` — the population a durable reference resolves against, and the
 * only one that does not rot. **Throws** if the archive parses to zero headings, for the reason
 * `newestAbstract` throws on an empty §7. See the implementation.
 */
export declare function recordedAbstracts(root: string): RecordedAbstract[];

export declare const ARCHIVE_TAG: string;
/** The archived phase log's text, from `docs/` or, once archived, from `ARCHIVE_TAG`. */
export declare function archiveText(root: string): string;
/** `p` is in the working tree, or was archived at `ARCHIVE_TAG`. */
export declare function existsOrArchived(root: string, p: string): boolean;

export declare function readCurrentState(root: string): string;
export declare function section7(src: string): string;
export declare function sealedCurrentState(root: string): string;
export declare function parseAbstracts(src: string): EntryAbstract[];
/**
 * The highest-numbered abstract. **Throws** on an empty array rather than returning `null` — see the
 * implementation for why a silent default is the dangerous answer here.
 */
export declare function newestAbstract(abstracts: EntryAbstract[]): EntryAbstract;
/**
 * The frozen-surface verdict a reviewer routes on (Q15).
 *
 * `risk` is the routing value (*additive ⇒ the reviewing agent merges; contract-touching ⇒ the OWNER
 * merges*); `label` is what §8 prints and always STARTS with `risk`; `detail` names what moved.
 * ⚠ `rebaselined` is a QUALIFIER on the measured diff, never an answer that replaces it — passing it
 * cannot turn a contract-touching verdict into an additive one.
 */
export declare function riskVerdict(
  moved: readonly string[],
  rebaselined?: boolean,
): { risk: 'additive' | 'contract-touching'; label: string; detail: string };
export declare function entryBodies(root: string): string[];
/**
 * A body's path as it read BEFORE R34 (`90a9b30`) archived it — the `archive/` segment stripped.
 * See the implementation for why a body is indexed under either path.
 */
export declare function archiveCanonical(p: string): string;
/** The bodies with no abstract that the phase log does not index; docs-budget refuses each. */
export declare function unindexedBodies(
  bodies: string[],
  referenced: Set<string | undefined>,
  history: string,
): string[];
export declare function generatedBlock(
  src: string,
  begin: string,
  end: string,
): { start: number; end: number; body: string } | null;
