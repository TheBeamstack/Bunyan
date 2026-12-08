// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * A cache record's shape checks and its summary (T-081, design `P5_step9_D29_bnn_cache_design.md` §5, the
 * T-079 paragraph). `usableRecord` (`cacherestore.ts`) and the cache-open worker's summary share every check
 * that reads no scene; the summary leaves out the one that does, voids against the scene's hosted ids.
 *
 * ⚠ A leaf: it imports nothing, so the cache-open worker's bundle carries no scene or document code.
 */

/**
 * One record, summarised at open: `[key, ok, voids, ks]`. `ok` is every `wellFormed` check but voids against
 * the scene's hosted ids, `voids` the record's void ids in order, `ks` each part's `brep.k` in
 * `recordEntries` order; both empty unless `ok`. `key` is `null` unless a string.
 */
export type RecordSummary = readonly [
  key: string | null,
  ok: boolean,
  voids: readonly string[],
  ks: readonly string[],
];

export function summarizeRecord(root: string, record: unknown): RecordSummary {
  const key = isRecord(record) && typeof record['key'] === 'string' ? record['key'] : null;
  if (!isRecord(record) || key === null) return [key, false, [], []];
  const cachedRoot = record['root'];
  const voids = record['voids'];
  const ok =
    isRecord(cachedRoot) &&
    cachedRoot['elementId'] === root &&
    Array.isArray(voids) &&
    wellFormedNode(cachedRoot, root, false) &&
    voids.every((v) => isRecord(v) && wellFormedNode(v, root, false));
  if (!ok) return [key, false, [], []];
  const ks: string[] = [];
  const walk = (node: Record<string, unknown>): void => {
    for (const part of node['parts'] as Record<string, Record<string, string>>[])
      ks.push(part['brep']!['k']!);
    for (const child of (node['children'] ?? []) as Record<string, unknown>[]) walk(child);
  };
  walk(cachedRoot);
  for (const v of voids as Record<string, unknown>[]) walk(v);
  return [key, true, (voids as Record<string, string>[]).map((v) => v['elementId']!), ks];
}

/** `usableRecord` on a summary: the scene's `key` and `hosted` (its hosted ids, sorted) complete the check. */
export function summaryCarries(
  summary: RecordSummary,
  key: string,
  hosted: readonly string[],
): boolean {
  const [stored, ok, voids] = summary;
  return (
    ok &&
    stored === key &&
    voids.length === hosted.length &&
    voids.every((id, i) => id === hosted[i])
  );
}

/** Whether `value` is a `RecordSummary` as the worker writes it. */
export function isRecordSummary(value: unknown): value is RecordSummary {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    (value[0] === null || typeof value[0] === 'string') &&
    typeof value[1] === 'boolean' &&
    isStrings(value[2]) &&
    isStrings(value[3])
  );
}

/**
 * The node is well-typed, a child iff it carries its synthetic `element` row and is `<root>:`-prefixed, and
 * every part is well-typed with a safe entry name. ⚠ It is untrusted JSON (design §2c).
 */
export function wellFormedNode(
  node: Record<string, unknown>,
  root: string,
  child: boolean,
): boolean {
  if (typeof node['elementId'] !== 'string') return false;
  if (child !== (node['element'] !== undefined)) return false;
  if (child && !node['elementId'].startsWith(`${root}:`)) return false;
  const parts = node['parts'];
  if (!Array.isArray(parts) || !parts.every(wellFormedPart)) return false;
  const children = node['children'];
  if (children === undefined) return true;
  return (
    Array.isArray(children) &&
    children.every((c) => isRecord(c) && isRecord(c['element']) && wellFormedNode(c, root, true))
  );
}

function wellFormedPart(part: unknown): boolean {
  if (!isRecord(part) || !isRecord(part['brep'])) return false;
  const brep = part['brep'];
  const refs = part['refs'];
  const exposed = part['exposedRefs'];
  return (
    ['name', 'materialId', 'discipline', 'nodeId'].every((f) => typeof part[f] === 'string') &&
    isStrings(refs) &&
    (exposed === undefined || (isStrings(exposed) && exposed.every((r) => refs.includes(r)))) &&
    typeof brep['k'] === 'string' &&
    /^[A-Za-z0-9_-]+$/.test(brep['k']) &&
    isStrings(brep['refs']) &&
    typeof brep['fingerprint'] === 'string'
  );
}

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
