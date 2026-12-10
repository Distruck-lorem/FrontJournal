export function formatUsd(value: number, showPlus = false): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value < 0) return `-$${formatted}`;
  if (value > 0 && showPlus) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatIdr(
  usdValue: number,
  rateIdrPerUsd: number,
  showPlus = false
): string {
  const idr = Math.round(usdValue * Math.max(0, rateIdrPerUsd));
  const abs = Math.abs(idr);
  const formatted = abs.toLocaleString("id-ID");
  if (idr < 0) return `-Rp ${formatted}`;
  if (idr > 0 && showPlus) return `+Rp ${formatted}`;
  return `Rp ${formatted}`;
}

export function formatPoints(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)} pt`;
}

export function formatR(value: number | null): string {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}R`;
}

export function formatNyTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatLocalInputDateTime(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}
