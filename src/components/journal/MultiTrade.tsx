import {
  ArrowDownRight,
  ArrowUpRight,
  FileSpreadsheet,
  Layers,
  Plus,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  MAX_MULTI_TRADES,
  blankResult,
  parseContracts,
  resultTime,
  splitResults,
  pasteAmounts,
  summarizeResults,
  type ResultRow,
} from "@/lib/multi-trade";
import { formatTypableEtDateTime } from "@/lib/price-input";
import { formatUsd } from "./formatters";
import styles from "./MultiTrade.module.css";

export function TradeMode({
  multi,
  csv,
  openCsv,
  change,
}: {
  multi: boolean;
  csv: boolean;
  openCsv: () => void;
  change: (active: boolean) => void;
}) {
  return (
    <div className={styles.modes} role="group" aria-label="Mode pencatatan">
      <button
        type="button"
        aria-pressed={!csv && !multi}
        onClick={() => change(false)}
      >
        Satu Trade
      </button>
      <button
        type="button"
        aria-pressed={!csv && multi}
        onClick={() => change(true)}
      >
        <Layers size={15} />
        Multi Trade
      </button>
      <button type="button" aria-pressed={csv} onClick={openCsv}>
        <FileSpreadsheet size={15} /> Import CSV
      </button>
    </div>
  );
}

export function MultiTrade({
  rows,
  setRows,
  base,
  editing,
}: {
  rows: ResultRow[];
  setRows: (rows: ResultRow[]) => void;
  base: Date | null;
  editing: boolean;
}) {
  const summary = summarizeResults(rows);
  const [warning, warn] = useState("");
  const clock = base
    ? formatTypableEtDateTime(base.toISOString()).split(" ")[1]
    : "HH:mm";
  function change(index: number, patch: Partial<ResultRow>) {
    warn("");
    setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }
  function paste(event: React.ClipboardEvent<HTMLInputElement>, index: number) {
    const text = event.clipboardData.getData("text").trim();
    const amounts = splitResults(text);
    if (!amounts || editing) {
      if (/[\r\n\t]/.test(text)) {
        event.preventDefault();
        warn("Periksa hasil yang ditempel. Isi satu angka per baris.");
      }
      return;
    }
    event.preventDefault();
    if (amounts.length + index > MAX_MULTI_TRADES) {
      warn("Maksimal " + MAX_MULTI_TRADES + " trade per penyimpanan.");
      return;
    }
    if (
      rows
        .slice(index + 1, index + amounts.length)
        .some((row) => row.amount.trim())
    ) {
      warn(
        "Ada hasil yang sudah diisi. Tempel mulai dari baris kosong terakhir.",
      );
      return;
    }
    warn("");
    setRows(pasteAmounts(rows, index, amounts));
  }
  return (
    <section className={styles.results} aria-label="Hasil trade">
      <div className={styles.top}>
        <div>
          <h3>{editing ? "P&L bersih" : "Hasil per trade"}</h3>
          <p>
            Masukkan USD setelah komisi.
            {!editing && (
              <>
                {" "}
                Bisa tempel <b>−50 +120</b> di baris pertama.
              </>
            )}
          </p>
        </div>
        {!editing && (
          <div className={styles.total} role="status">
            <span>Total bersih</span>
            <strong className="fj-net-amount">
              {summary.complete ? formatUsd(summary.total, true) : "—"}
            </strong>
          </div>
        )}
      </div>
      <div className={styles.head}>
        <span>#</span>
        <span>Arah posisi</span>
        <span>Kontrak</span>
        <span>P&L bersih ($)</span>
        {!editing && <span>Jam ET</span>}
        <span>Hasil</span>
      </div>
      {rows.map(({ amount, time, direction, contracts }, index) => {
        const value = summary.cents[index];
        const invalid = value == null && !!amount;
        const invalidTime = !!time && !resultTime(time, base, "ET");
        return (
          <div className={styles.row} key={index}>
            <span className={styles.index}>
              {String(index + 1).padStart(2, "0")}
            </span>
            <div
              className={styles.direction}
              role="group"
              aria-label={"Arah posisi trade " + (index + 1)}
            >
              {(["LONG", "SHORT"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  aria-label={side + " trade " + (index + 1)}
                  aria-pressed={side === direction}
                  onClick={() => change(index, { direction: side })}
                >
                  {side}
                </button>
              ))}
            </div>
            <label className={styles.contracts}>
              <span>Kontrak</span>
              <input
                aria-label={"Kontrak trade " + (index + 1)}
                type="text"
                inputMode="decimal"
                value={contracts}
                required
                aria-invalid={parseContracts(contracts) === null}
                onFocus={(event) => event.target.select()}
                onChange={(event) =>
                  change(index, { contracts: event.target.value })
                }
              />
            </label>
            <div className={styles.amount}>
              <button
                type="button"
                aria-label={"Balik tanda trade " + (index + 1)}
                title="Balik untung / rugi"
                onClick={() =>
                  change(index, {
                    amount: /^[-−]/.test(amount)
                      ? amount.slice(1)
                      : "-" + amount.replace(/^\+/, ""),
                  })
                }
              >
                ±
              </button>
              <input
                aria-label={"P&L bersih trade " + (index + 1)}
                required
                type="text"
                inputMode="decimal"
                value={amount}
                aria-invalid={invalid}
                placeholder={index === 0 ? "-50" : "+120"}
                onPaste={(event) => paste(event, index)}
                onChange={(event) =>
                  change(index, { amount: event.target.value })
                }
              />
            </div>
            {!editing && (
              <input
                className={styles.clock}
                aria-label={"Jam ET trade " + (index + 1)}
                value={time}
                aria-invalid={invalidTime}
                placeholder={clock}
                onChange={(event) =>
                  change(index, { time: event.target.value })
                }
              />
            )}
            <span className={styles.status}>
              {value == null ? (
                "—"
              ) : value < 0 ? (
                <>
                  <ArrowDownRight />
                  Loss
                </>
              ) : value > 0 ? (
                <>
                  <ArrowUpRight />
                  Win
                </>
              ) : (
                "Impas"
              )}
            </span>
            {!editing && (
              <button
                type="button"
                aria-label={"Hapus trade " + (index + 1)}
                disabled={rows.length <= 2}
                onClick={() => {
                  warn("");
                  setRows(rows.filter((_, i) => i !== index));
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
        );
      })}
      {warning && <p role="alert">{warning}</p>}
      {rows.some((row) => parseContracts(row.contracts) === null) && (
        <p role="alert">
          Isi jumlah kontrak lebih dari nol, maksimal dua desimal.
        </p>
      )}
      {rows.some((row, i) => row.amount && summary.cents[i] == null) && (
        <p role="alert">
          Gunakan angka bertanda dengan maksimal dua desimal, misalnya −42.50.
        </p>
      )}
      {!editing && (
        <>
          <div className={styles.bottom}>
            <button
              type="button"
              disabled={rows.length >= MAX_MULTI_TRADES}
              onClick={() => {
                warn("");
                setRows([...rows, blankResult(rows[rows.length - 1])]);
              }}
            >
              <Plus size={14} /> Tambah trade
            </button>
            <span>
              {summary.wins} win · {summary.losses} loss
              {summary.flat ? " · " + summary.flat + " impas" : ""}
            </span>
          </div>
          <p>
            Jam boleh kosong untuk mengikuti waktu entry di atas. Setiap baris
            disimpan terpisah pada tanggal ET yang sama.
          </p>
        </>
      )}
    </section>
  );
}
