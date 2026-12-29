import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  FileSpreadsheet,
  Settings2,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type { JournalAccount, JournalTrade } from "@/types/journal";
import {
  accountGroup,
  accountStats,
  statusLabel,
} from "@/lib/account-overview";
import { formatUsd, formatNyTime } from "./formatters";

import { AccountDirectory } from "./AccountPicker";
import type { AccountVisibility } from "@/lib/account-directory";

export interface ManagerProps extends AccountVisibility {
  accounts: JournalAccount[];
  trades: JournalTrade[];
  selectedAccountId: string;
  onAccount: (id: string) => void;
  onView: (id: string, view: "analytics" | "trades") => void;
  onCreateAccount: () => void;
  onEditAccount: (a: JournalAccount) => void;
  onRefresh: (id?: string) => Promise<void>;
}
const emptyStats = {
  net: 0,
  closed: 0,
  wins: 0,
  decisive: 0,
  open: 0,
  last: "",
};
export function AccountManager({
  hiddenIds,
  onHidden,
  storageError,
  accounts,
  trades,
  selectedAccountId,
  onAccount,
  onView,
  onEditAccount,
  onCreateAccount,
  onRefresh,
  onImport,
}: ManagerProps & { onImport: (id: string) => void }) {
  const stats = useMemo(() => accountStats(trades), [trades]);
  const a = accounts.find((account) => account.id === selectedAccountId);
  const s = stats.get(selectedAccountId) ?? emptyStats;
  const group = a && accountGroup(a);
  return (
    <section className="am-grid" aria-label="Kelola akun trading">
      <AccountDirectory
        directoryAccounts={accounts}
        selectedAccountId={selectedAccountId}
        onAccount={onAccount}
        hiddenIds={hiddenIds}
        onHidden={onHidden}
        storageError={storageError}
        onCreateAccount={onCreateAccount}
        summary={(account) => {
          const item = stats.get(account.id) ?? emptyStats;
          return (
            <>
              {" "}
              · {item.closed + item.open} trade
              {item.closed ? " · " + formatUsd(item.net, true) : ""}
            </>
          );
        }}
      />
      {a ? (
        <div className="am-panel liquid-glass" key={a.id}>
          <div className="am-caption">
            <span>
              {group === "Riwayat"
                ? "Riwayat akun"
                : group === "Latihan"
                  ? "Akun latihan"
                  : "Akun aktif"}
            </span>
            <span>{statusLabel(a)}</span>
          </div>
          <div className="am-title">
            <div>
              <h2>{a.name}</h2>
              <p>
                {a.firmName || a.defaultSymbol} ·{" "}
                {s.last
                  ? "Terakhir " + formatNyTime(s.last) + " ET"
                  : "Belum ada transaksi"}
              </p>
            </div>
            <button
              type="button"
              className="liquid-pill"
              onClick={() => {
                onEditAccount(a);
              }}
            >
              <Settings2 size={15} />
              Edit akun
            </button>
          </div>
          <div className="am-kpis">
            <div>
              <small>Ekuitas</small>
              <b>{formatUsd(a.initialBalance + s.net)}</b>
            </div>
            <div>
              <small>Net P&amp;L</small>
              <b>{formatUsd(s.net, true)}</b>
            </div>
            <div>
              <small>Trade selesai</small>
              <b>{s.closed}</b>
            </div>
            <div>
              <small>Win rate</small>
              <b>
                {s.decisive
                  ? ((100 * s.wins) / s.decisive).toFixed(1) + "%"
                  : "—"}
              </b>
            </div>
          </div>
          <div className="am-actions">
            <button
              type="button"
              className="liquid-cta"
              onClick={() => onView(a.id, "trades")}
            >
              <BookOpen size={15} />
              Buka jurnal
              <ArrowUpRight size={14} />
            </button>
            <button
              type="button"
              className="liquid-pill"
              onClick={() => onView(a.id, "analytics")}
            >
              <ChartNoAxesCombined size={15} />
              Analitik
            </button>
            {group !== "Riwayat" && (
              <button
                type="button"
                className="liquid-pill"
                onClick={() => onImport(a.id)}
              >
                <FileSpreadsheet size={15} />
                Import CSV
              </button>
            )}
          </div>
          {group === "Riwayat" && (
            <p>
              Riwayat tetap bisa ditinjau. Gunakan akun aktif untuk trade baru
              atau impor.
            </p>
          )}
          {Boolean(s.open) && (
            <p>{s.open} trade terbuka belum masuk dalam statistik.</p>
          )}
          <AccountTerms account={a} />
          {accounts.length > 1 && (
            <RemoveAccount
              account={a}
              count={s.closed + s.open}
              onRefresh={onRefresh}
            />
          )}
        </div>
      ) : (
        <div className="am-idle liquid-glass">
          <Wallet size={27} />
          <h2>Pilih akun</h2>
          <p>
            {accounts.length
              ? "Pilih akun untuk melihat kinerja, jurnal, dan aturan."
              : "Coba ubah filter atau tambah akun."}
          </p>
        </div>
      )}
    </section>
  );
}
function AccountTerms({ account: a }: { account: JournalAccount }) {
  const r = a.rules;
  const items = [
    ["Saldo awal", formatUsd(a.initialBalance)],
    ["Instrumen", a.defaultSymbol],
    ["Biaya per sisi", formatUsd(a.defaultFeePerSide)],
    ["Profit split", r.profitSplitPercent + "%"],
    [
      "Target profit",
      r.profitTargetEnabled ? formatUsd(r.profitTargetUsd) : null,
    ],
    [
      "Konsistensi",
      r.consistencyEnabled ? "≤ " + r.consistencyMaxPercent + "%" : null,
    ],
    [
      "Drawdown",
      r.maxDrawdownEnabled
        ? formatUsd(r.maxDrawdownUsd) +
          " · " +
          r.drawdownType.replaceAll("_", " ")
        : null,
    ],
    [
      "Batas rugi harian",
      r.dailyLossEnabled ? formatUsd(r.dailyLossLimitUsd) : null,
    ],
    ["Minimum hari", r.minTradingDaysEnabled ? String(r.minTradingDays) : null],
    [
      "Maksimum hari",
      r.maxTradingDaysEnabled ? String(r.maxTradingDays) : null,
    ],
    [
      "Batas kontrak",
      r.maxContractsEnabled
        ? r.maxMiniContracts + " mini / " + r.maxMicroContracts + " micro"
        : null,
    ],
  ];
  return (
    <>
      <h3>Spesifikasi & aturan</h3>
      <dl>
        {items.map(
          ([key, value]) =>
            value && (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
    </>
  );
}
function RemoveAccount({
  account: a,
  count,
  onRefresh,
}: {
  account: JournalAccount;
  count: number;
  onRefresh: ManagerProps["onRefresh"];
}) {
  const [confirming, show] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (!confirming || name !== a.name || busy) return;
    setBusy(true);
    try {
      const result = await fetch(
        "/api/accounts?id=" + encodeURIComponent(a.id),
        { method: "DELETE" },
      );
      if (!result.ok) throw Error();
      await onRefresh();
    } catch {
      setError(
        "Penghapusan belum terkonfirmasi. Muat ulang sebelum mencoba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="am-remove">
      {!confirming ? (
        <button className="am-danger" type="button" onClick={() => show(true)}>
          <Trash2 size={13} />
          Hapus akun
        </button>
      ) : (
        <>
          <strong>
            Hapus {a.name} · {statusLabel(a)}?
          </strong>
          <p>
            Akun dan {count} trade terkait akan dihapus permanen. Ketik nama
            akun persis untuk melanjutkan.
          </p>
          <input
            aria-label="Ketik nama akun"
            autoComplete="off"
            className="liquid-input"
            value={name}
            placeholder={a.name}
            onChange={(e) => setName(e.target.value)}
          />
          {error && <p role="alert">{error}</p>}
          <div className="am-actions">
            <button
              type="button"
              className="liquid-pill"
              disabled={busy}
              onClick={() => {
                show(false);
                setName("");
                setError("");
              }}
            >
              <X size={14} />
              Batal
            </button>
            <button
              className="liquid-cta"
              type="button"
              disabled={!name || name !== a.name || busy || !!error}
              onClick={() => void remove()}
            >
              Hapus permanen
            </button>
          </div>
        </>
      )}
    </div>
  );
}
