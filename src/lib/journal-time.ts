export const fillZones = {
  WIB: "Asia/Jakarta",
  WITA: "Asia/Makassar",
  WIT: "Asia/Jayapura",
  ET: "America/New_York",
  UTC: "UTC",
};
export type FillZone = keyof typeof fillZones;

function makeJournalTime(zone: FillZone) {
  const timeZone = fillZones[zone];
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const stamp = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return {
    zone,
    dateKey(value: Date | string) {
      const date = typeof value === "string" ? new Date(value) : value;
      return Number.isNaN(date.getTime()) ? "" : key.format(date);
    },
    formatTime(iso: string) {
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? iso : stamp.format(d);
    },
    clock: new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
    }),
    shortDate: new Intl.DateTimeFormat("id-ID", {
      timeZone,
      day: "numeric",
      month: "short",
    }),
    fullDate: new Intl.DateTimeFormat("id-ID", { timeZone, dateStyle: "full" }),
    day: new Intl.DateTimeFormat("id-ID", {
      timeZone,
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  };
}
const cache = new Map<FillZone, ReturnType<typeof makeJournalTime>>();
export function journalTime(zone: FillZone) {
  const current = cache.get(zone) ?? makeJournalTime(zone);
  cache.set(zone, current);
  return current;
}

// The source zone interprets a wall clock in CSV. The display zone only
// affects reporting and never changes the instant, import key or NY session.
export function defaultJournalZone(
  rows: readonly { externalHash?: string | null; accountId: string }[],
  sources: Record<string, FillZone>,
): FillZone {
  const zones = new Set<FillZone>();
  for (const row of rows)
    if (row.externalHash?.startsWith("fills_"))
      zones.add(sources[row.accountId] ?? "WIB");
  return zones.size === 1 ? [...zones][0] : "ET";
}
