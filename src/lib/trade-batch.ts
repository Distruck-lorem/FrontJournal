type Member = {
  externalHash?: string | null;
  importGroupId?: string | null;
  importOrder?: number | null;
};

// A zero order marks a detached manual entry. Keep its original hash for
// net-only pricing and retry protection, even if later combined again.
export function tradeBatch(row: Member) {
  if (row.importGroupId)
    return {
      kind: "csv" as const,
      id: row.importGroupId,
      order: row.importOrder ?? 0,
    };
  if (row.importOrder === 0) return null;
  const match = row.externalHash?.match(/^multi:([^:]+):(\d+)$/);
  return match
    ? { kind: "manual" as const, id: match[1], order: Number(match[2]) }
    : null;
}

export const MAX_BULK_DELETE = 500;
