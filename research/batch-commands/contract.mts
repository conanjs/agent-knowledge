export type ParseResult =
  | { kind: 'keys'; ids: string[] }
  | { kind: 'bad-input'; reason: 'size' | 'format' };

export type Slot = Readonly<{
  id: string;
  open: boolean;
  paid: boolean;
  confirmed: boolean;
}>;
type Reason = 'missing' | 'closed' | 'taken' | 'unpaid' | 'unconfirmed';
type Issue = { id: string; reason: Reason };
export type Decision =
  | { kind: 'ready'; ids: string[] }
  | { kind: 'refused'; phase: 'availability' | 'confirmation'; issues: Issue[] };

export function parseKeys(raw: unknown): ParseResult {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 10) {
    return { kind: 'bad-input', reason: 'size' };
  }
  const keys = new Set<string>();
  for (const value of raw) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9]{1,8}$/.test(value.trim())) {
      return { kind: 'bad-input', reason: 'format' };
    }
    keys.add(value.trim().toUpperCase());
  }
  return { kind: 'keys', ids: [...keys] };
}

// ids come from parseKeys; rows come from a one-row-per-slot read.
export function decide(ids: readonly string[], rows: readonly Slot[], taken: ReadonlySet<string>): Decision {
  const byId = new Map<string, Slot>();
  for (const row of rows) {
    if (byId.has(row.id)) throw new Error('inconsistent slot lookup: duplicate row');
    byId.set(row.id, row);
  }
  const issues: Issue[] = [];
  const eligible: Slot[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (!row) issues.push({ id, reason: 'missing' });
    else if (!row.open) issues.push({ id, reason: 'closed' });
    else if (taken.has(id)) issues.push({ id, reason: 'taken' });
    else eligible.push(row);
  }
  if (issues.length) return { kind: 'refused', phase: 'availability', issues };
  for (const row of eligible) {
    if (!row.paid) issues.push({ id: row.id, reason: 'unpaid' });
    if (!row.confirmed) issues.push({ id: row.id, reason: 'unconfirmed' });
  }
  return issues.length
    ? { kind: 'refused', phase: 'confirmation', issues }
    : { kind: 'ready', ids: [...ids] };
}
