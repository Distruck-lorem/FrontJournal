import { useEffect, useRef, useState } from "react";
import {
  Check,
  Edit3,
  Layers,
  ListChecks,
  Search,
  Trash2,
  Ungroup,
  X,
} from "lucide-react";
import { MAX_BULK_DELETE, tradeBatch } from "@/lib/trade-batch";
import { MAX_MULTI_TRADES } from "@/lib/multi-trade";
import { canGroupImport } from "@/lib/import-group";
import type { JournalAccount, JournalTrade } from "@/types/journal";
import { formatUsd, formatNyTime } from "./formatters";
import { ImportGroupDialog } from "./ImportGroupDialog";
import { useDragSelection } from "./useDragSelection";

type Props = { rows: JournalTrade[]; refresh: () => Promise<void> };

async function commit(
  path: string,
  options: RequestInit,
  refresh: Props["refresh"],
) {
  const res = await fetch(path, options);
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || "Gagal menyimpan. Coba muat ulang jurnal.");
  }
  await refresh().catch(() =>
    window.alert(
      "Perubahan tersimpan. Muat ulang untuk melihat jurnal terbaru.",
    ),
  );
}

export function GroupTools({ rows, refresh }: Props) {
  const [mode, setMode] = useState<"edit" | "split" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const first = rows[0];
  async function split() {
    if (busy) return;
    setBusy(true);
    const body = new FormData();
    body.set(
      "group",
      JSON.stringify({
        mode: "split",
        accountId: first.accountId,
        ids: rows.map((row) => row.id),
        batch: tradeBatch(first),
        notes: "",
        changeNotes: false,
        stages: [],
        remove: [],
      }),
    );
    try {
      await commit(
        "/api/trades/import/group",
        { method: "POST", body },
        refresh,
      );
      dialog.current?.close();
      setMode(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memisahkan grup.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ig-group-tools">
      {rows.length > 1 && (
        <button type="button" onClick={() => setMode("edit")}>
          <Edit3 size={14} /> Edit grup · {rows.length} entry
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setError("");
          setMode("split");
          dialog.current?.showModal();
        }}
      >
        <Ungroup size={14} />{" "}
        {rows.length > 1 ? "Pisahkan" : "Lepaskan dari grup lama"}
      </button>
      {mode === "edit" && (
        <ImportGroupDialog
          mode="edit"
          name={first.symbol}
          accountId={first.accountId}
          rows={rows}
          close={() => setMode(null)}
          saved={refresh}
        />
      )}
      <dialog
        className="ig-modal"
        aria-label="Pisahkan Multi Trade"
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setMode(null);
        }}
      >
        <header>
          <h3>Pisahkan {rows.length} entry?</h3>
        </header>
        <div className="ig-scroll">
          <fieldset>
            <p>
              Semua entry di grup ini akan muncul sebagai catatan terpisah.
              Alasan, screenshot, dan P&amp;L terakhir tetap tersimpan di tiap
              entry.
            </p>
            <div className="ig-rows">
              {rows.map((t) => (
                <div key={t.id}>
                  <span>{formatNyTime(t.entryTime)} ET</span>
                  <b>
                    {t.symbol} · {t.direction}
                  </b>
                  <strong>{formatUsd(t.netPnl, true)}</strong>
                </div>
              ))}
            </div>
            {error && <p role="alert">{error}</p>}
          </fieldset>
        </div>
        <footer>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              setMode(null);
            }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            className="liquid-cta"
            onClick={split}
          >
            {busy ? "Memisahkan…" : "Pisahkan grup"}
          </button>
        </footer>
      </dialog>
    </div>
  );
}

export function BulkTrades({
  rows,
  accounts,
  refresh,
}: Props & { accounts: JournalAccount[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="liquid-pill fj-filter-btn ig-bulk-trigger"
        disabled={!rows.length}
        onClick={() => setOpen(true)}
      >
        <ListChecks size={15} /> Pilih banyak
      </button>
      {open && (
        <Selection
          rows={rows}
          refresh={refresh}
          accounts={accounts}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Selection({
  rows,
  accounts,
  refresh,
  close,
}: Props & { accounts: JournalAccount[]; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<JournalTrade[]>([]);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"select" | "confirm" | "merge">("select");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirming = mode === "confirm";
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const search = query.trim().toLowerCase();
  const visible = search
    ? rows.filter((t) =>
        [
          t.symbol,
          t.direction,
          names.get(t.accountId),
          formatNyTime(t.entryTime),
          formatUsd(t.netPnl, true),
          t.notes,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search),
      )
    : rows;
  const chosen = new Set(picked.map((t) => t.id));
  const selected = rows.filter((t) => chosen.has(t.id));
  const drag = useDragSelection(visible, picked, setPicked, MAX_BULK_DELETE);
  const net =
    selected.reduce(
      (sum, t) => sum + (t.status === "OPEN" ? 0 : Math.round(t.netPnl * 100)),
      0,
    ) / 100;
  const canMerge =
    selected.length >= 2 &&
    selected.length <= MAX_MULTI_TRADES &&
    selected.every(
      (t) => canGroupImport(t) && t.accountId === selected[0].accountId,
    );
  const affectedAccounts = new Set(selected.map((t) => t.accountId)).size;
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  async function remove() {
    if (busy || !confirming || !selected.length) return;
    setBusy(true);
    try {
      await commit(
        "/api/trades/bulk",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: selected.map((t) => t.id) }),
        },
        refresh,
      );
      close();
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Gagal menghapus trade.");
    }
  }
  return (
    <dialog
      ref={dialog}
      className="ig-modal jb-index ig-bulk"
      aria-label="Pilih banyak trade"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          if (confirming) setMode("select");
          else close();
        }
      }}
    >
      <header>
        <div>
          <h3>
            {confirming
              ? "Hapus " + selected.length + " trade?"
              : "Pilih banyak trade"}
          </h3>
          <small>
            {confirming
              ? affectedAccounts + " akun · Periksa pilihan sebelum menghapus."
              : "Klik baris atau seret dari kotak centang untuk memilih rentang."}
          </small>
        </div>
        <button
          type="button"
          aria-label="Tutup pilihan"
          disabled={busy}
          onClick={close}
        >
          <X size={17} />
        </button>
      </header>
      {confirming ? (
        <p className="ig-warning">
          Trade yang tercantum di bawah, termasuk catatan dan lampirannya, akan
          dihapus permanen. Entry lain tetap tersimpan.
        </p>
      ) : (
        <>
          <label className="jb-find">
            <Search size={16} />
            <input
              aria-label="Cari trade"
              type="search"
              placeholder="Cari jam, simbol, akun, atau alasan"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="ig-pick-tools">
            <button
              type="button"
              disabled={!visible.length}
              onClick={() =>
                setPicked(
                  [...new Set([...picked, ...visible])].slice(
                    0,
                    MAX_BULK_DELETE,
                  ),
                )
              }
            >
              {visible.length > MAX_BULK_DELETE
                ? "Pilih " + MAX_BULK_DELETE + " pertama"
                : "Pilih semua (" + visible.length + ")"}
            </button>
            <button
              type="button"
              disabled={!picked.length}
              onClick={() => setPicked([])}
            >
              Kosongkan
            </button>
          </div>
        </>
      )}
      <div
        key={mode === "confirm" ? "confirm" : "pick"}
        className="jb-index-list ig-pick-list"
        {...(confirming ? {} : drag)}
      >
        {!visible.length && !confirming && <p>Tidak ada trade yang cocok.</p>}
        {(confirming ? selected : visible).map((t, i) => {
          const checked = chosen.has(t.id);
          const batch = tradeBatch(t);
          return (
            <button
              type="button"
              key={t.id}
              className="jb-index-row"
              data-pick={i}
              aria-pressed={checked}
              disabled={
                confirming || (!checked && picked.length >= MAX_BULK_DELETE)
              }
              onClick={() =>
                setPicked(
                  checked
                    ? picked.filter((row) => row.id !== t.id)
                    : [...picked, t],
                )
              }
            >
              <span className="jb-check">{checked && <Check size={13} />}</span>
              <time>{formatNyTime(t.entryTime).replace(", ", "\n")}</time>
              <span>
                <b>
                  {t.symbol} · {t.direction} ×{t.contracts}
                </b>
                <small>
                  {batch ? "Multi #" + batch.order + " · " : ""}
                  {names.get(t.accountId)}
                </small>
              </span>
              <b className={t.netPnl < 0 ? "jb-minus" : "jb-plus"}>
                {t.status === "OPEN" ? "OPEN" : formatUsd(t.netPnl, true)}
              </b>
            </button>
          );
        })}
      </div>
      {error && confirming && (
        <p role="alert" className="ig-warning">
          {error}
        </p>
      )}
      <footer>
        <span aria-live="polite">
          {selected.length} dipilih · {formatUsd(net, true)}
        </span>
        {confirming ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setMode("select")}
            >
              Kembali
            </button>
            <button
              type="button"
              className="ig-danger"
              disabled={busy}
              onClick={(event) => {
                if (event.detail < 2) void remove();
              }}
            >
              {busy ? "Menghapus…" : "Hapus permanen"}
            </button>
          </>
        ) : (
          <>
            {canMerge && (
              <button type="button" onClick={() => setMode("merge")}>
                <Layers size={14} /> Gabungkan
              </button>
            )}
            <button
              type="button"
              className="ig-danger"
              disabled={!selected.length}
              onClick={() => {
                setError("");
                setMode("confirm");
              }}
            >
              <Trash2 size={14} /> Hapus
            </button>
          </>
        )}
      </footer>
      {mode === "merge" && canMerge && (
        <ImportGroupDialog
          mode="existing"
          rows={selected}
          accountId={selected[0].accountId}
          name={names.get(selected[0].accountId) ?? ""}
          close={() => setMode("select")}
          saved={async () => {
            await refresh();
            close();
          }}
        />
      )}
    </dialog>
  );
}
