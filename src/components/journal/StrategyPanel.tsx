import { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { ictPlaybooks, playbookKey } from "@/lib/ict-playbooks";
import type { JournalPlaybook, JournalTrade } from "@/types/journal";
import { formatUsd } from "./formatters";

type Draft = { name: string; description: string; rules: string; rr: string };
const empty: Draft = { name: "", description: "", rules: "", rr: "2" };
const tabs = ["Strategi saya", "Pustaka ICT", "Buat setup"] as const;
export function StrategyPanel({
  playbooks,
  trades,
  onRefresh,
}: {
  playbooks: JournalPlaybook[];
  trades: JournalTrade[];
  onRefresh: () => Promise<void>;
}) {
  const [tab, select] = useState<(typeof tabs)[number]>(tabs[0]);
  const [query, search] = useState("");
  const [draft, update] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, notify] = useState("");
  const names = new Set(playbooks.map((p) => playbookKey(p.name)));
  const duplicate = names.has(playbookKey(draft.name));
  const { stats, untagged } = useMemo(() => {
    const stats = new Map<
      string,
      { count: number; wins: number; net: number }
    >();
    let untagged = 0;
    for (const t of trades) {
      if (t.status === "OPEN") continue;
      if (!t.playbookId) {
        untagged++;
        continue;
      }
      const s = stats.get(t.playbookId) ?? { count: 0, wins: 0, net: 0 };
      s.count++;
      if (t.netPnl > 0 && t.status !== "BREAKEVEN") s.wins++;
      s.net += t.netPnl;
      stats.set(t.playbookId, s);
    }
    return { stats, untagged };
  }, [trades]);
  const library = tab === tabs[1];
  const list = (library ? ictPlaybooks : playbooks).filter((p) =>
    [
      p.name,
      p.description,
      ...p.checklistRules,
      "category" in p ? p.category : "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function open(t: typeof tab) {
    select(t);
    search("");
    setError("");
    notify("");
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || busy || duplicate) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/playbooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(),
          description: draft.description.trim(),
          targetRrr: Number(draft.rr),
          checklistRules: draft.rules
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean),
        }),
      });
      if (!res.ok) throw Error();
      await onRefresh();
      update(empty);
      open(tabs[0]);
      notify(
        "Playbook tersimpan. Pilih di Catat Trade untuk mulai mencatat hasil.",
      );
    } catch {
      setError(
        "Belum bisa memverifikasi penyimpanan. Periksa daftar strategi sebelum mencoba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove(p: JournalPlaybook) {
    if (
      busy ||
      !window.confirm(
        "Hapus playbook “" +
          p.name +
          "”? Trade terkait akan kehilangan tautan strategi.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/playbooks?id=" + encodeURIComponent(p.id), {
        method: "DELETE",
      });
      if (!res.ok) throw Error();
      await onRefresh();
      notify("Playbook dihapus.");
    } catch {
      setError("Gagal menghapus playbook.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="liquid-glass fj-strategy">
      <header>
        <div className="liquid-glass-subtle">
          <BookOpen size={19} />
        </div>
        <div>
          <h2>Playbook strategi</h2>
          <p>
            {playbooks.length} tersimpan · {ictPlaybooks.length} template ICT
          </p>
        </div>
      </header>
      <div className="fj-picks" role="group" aria-label="Kelola strategi">
        {tabs.map((t) => (
          <button
            type="button"
            key={t}
            aria-pressed={t === tab}
            onClick={() => open(t)}
            disabled={busy}
          >
            {t}
          </button>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {tab === tabs[2] ? (
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3">
            <label>
              Nama setup
              <input
                className="liquid-input"
                required
                value={draft.name}
                placeholder="Nama strategi"
                onChange={(e) => update({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              Target (R)
              <input
                className="liquid-input"
                required
                type="number"
                step="0.1"
                min="0.1"
                value={draft.rr}
                onChange={(e) => update({ ...draft, rr: e.target.value })}
              />
            </label>
          </div>
          {duplicate && (
            <p role="alert">
              Nama sudah dipakai. Beri nama yang berbeda untuk variasi ini.
            </p>
          )}
          <label>
            Deskripsi
            <textarea
              rows={2}
              className="liquid-input"
              value={draft.description}
              onChange={(e) =>
                update({ ...draft, description: e.target.value })
              }
            />
          </label>
          <label>
            Checklist · satu aturan per baris
            <textarea
              rows={8}
              className="liquid-input"
              value={draft.rules}
              onChange={(e) => update({ ...draft, rules: e.target.value })}
            />
          </label>
          <p>
            Sesuaikan target R dengan rencana pengujianmu. Angka awal hanya
            contoh.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="liquid-cta"
              type="submit"
              disabled={busy || duplicate || !draft.name.trim()}
            >
              <Plus size={15} />
              Simpan Playbook
            </button>
            <button
              className="liquid-pill"
              type="button"
              disabled={busy}
              onClick={() => {
                update(empty);
                open(tabs[0]);
              }}
            >
              Batal
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="fj-search">
            <Search size={15} />
            <input
              className="liquid-input"
              aria-label="Cari strategi"
              placeholder={
                library
                  ? "Cari setup ICT, sesi, atau aturan…"
                  : "Cari strategi atau aturan…"
              }
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {library ? (
            <p>
              Template untuk replay dan evaluasi, dengan waktu New York (ET).
              Sesuaikan checklist sebelum menyimpan.
            </p>
          ) : (
            untagged > 0 && (
              <p>
                {untagged} trade selesai belum punya strategi. Pilih playbook
                saat mengedit trade di Jurnal untuk melihat performanya di sini.
              </p>
            )
          )}
          {!list.length && (
            <p>
              {query
                ? "Tidak ada strategi yang cocok."
                : "Belum ada strategi. Mulai dari Pustaka ICT atau buat setup sendiri."}
            </p>
          )}
          {list.map((p) => {
            const mine = "id" in p;
            const used = names.has(playbookKey(p.name));
            const s = mine ? stats.get(p.id) : undefined;
            return (
              <details className="fj-setup" key={mine ? p.id : p.name}>
                <summary>
                  <div className="flex items-center gap-3">
                    <strong>{p.name}</strong>
                    <small>
                      {mine
                        ? p.targetRrr + "R"
                        : used
                          ? "Tersimpan"
                          : p.category}
                    </small>
                    <ChevronDown size={16} />
                  </div>
                  {mine ? (
                    <div className="fj-performance">
                      <span>{s?.count ?? 0} trade</span>
                      <span>
                        WR{" "}
                        {s ? Math.round((s.wins / s.count) * 100) + "%" : "—"}
                      </span>
                      <b>{s ? formatUsd(s.net, true) : "—"}</b>
                    </div>
                  ) : (
                    <p>{p.description}</p>
                  )}
                </summary>
                <div className="fj-ruleset">
                  {mine && p.description && <p>{p.description}</p>}
                  <ol>
                    {p.checklistRules.map((rule, i) => (
                      <li key={i}>{rule}</li>
                    ))}
                  </ol>
                  {mine ? (
                    <button
                      type="button"
                      className="liquid-pill"
                      disabled={busy}
                      onClick={() => void remove(p)}
                    >
                      <Trash2 size={13} />
                      Hapus playbook
                    </button>
                  ) : used ? (
                    <p className="flex gap-2">
                      <Check size={15} />
                      Sudah ada di Strategi saya
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="liquid-cta"
                      onClick={() => {
                        if (
                          (draft.name ||
                            draft.description ||
                            draft.rules ||
                            draft.rr !== empty.rr) &&
                          !window.confirm(
                            "Ganti draf yang belum disimpan dengan template ini?",
                          )
                        )
                          return;
                        update({
                          name: p.name,
                          description: p.description,
                          rules: p.checklistRules.join("\n"),
                          rr: "2",
                        });
                        open(tabs[2]);
                        requestAnimationFrame(() =>
                          document
                            .querySelector<HTMLInputElement>(
                              ".fj-strategy form input",
                            )
                            ?.focus(),
                        );
                      }}
                    >
                      <Plus size={15} />
                      Pakai template
                    </button>
                  )}
                </div>
              </details>
            );
          })}
        </>
      )}
    </section>
  );
}
