"use client";
import { createContext, useContext, useState } from "react";
import { LiquidSelect } from "@/components/ui/LiquidSelect";
import {
  defaultJournalZone,
  fillZones,
  journalTime,
  type FillZone,
} from "@/lib/journal-time";
import type { JournalTrade } from "@/types/journal";

const storageKey = "fj-time-zones-v1";
type Preferences = Record<string, FillZone>;
function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return Object.fromEntries(
      Object.entries(saved).filter(
        (entry): entry is [string, FillZone] =>
          typeof entry[1] === "string" && Object.hasOwn(fillZones, entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

export function useJournalSettings(scope: string, rows: JournalTrade[]) {
  const [prefs, setPrefs] = useState(readPreferences);
  const displayKey = "display:" + scope;
  const zone = prefs[displayKey] ?? defaultJournalZone(rows, prefs);
  function save(key: string, value: FillZone) {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      /* Keep the in-memory selection. */
    }
  }
  return {
    ...journalTime(zone),
    setZone: (value: FillZone) => save(displayKey, value),
    sourceZone: (account: string): FillZone => prefs[account] ?? "WIB",
    rememberSource: save,
  };
}
export const JournalTimeContext = createContext<ReturnType<
  typeof useJournalSettings
> | null>(null);
export function useJournalTime() {
  const state = useContext(JournalTimeContext);
  if (!state) throw new Error("Missing journal time settings");
  return state;
}

export function JournalZonePicker() {
  const { zone, setZone } = useJournalTime();
  return (
    <LiquidSelect
      ariaLabel="Zona waktu jurnal dan kalender"
      value={zone}
      onChange={(value) => setZone(value as FillZone)}
      className="w-full sm:w-36 shrink-0"
      triggerClassName="liquid-pill px-3.5 py-2 rounded-full text-xs font-semibold"
      menuMinWidth={165}
      options={(Object.keys(fillZones) as FillZone[]).map((value) => ({
        value,
        label: "Tanggal · " + value,
      }))}
    />
  );
}
