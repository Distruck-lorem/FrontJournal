import { useRef, useState, type ReactNode } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Plus,
  Search,
  Settings2,
  Wallet,
  X,
} from "lucide-react";
import {
  accountDirectory,
  category,
  type Category,
  type AccountVisibility,
} from "@/lib/account-directory";
import { isRetiredLifecycle } from "@/lib/prop-hub";
import type { ScopeControl } from "@/lib/journal-scope";
import type { JournalAccount } from "@/types/journal";
import "./account-picker.css";

type ListProps = AccountVisibility & {
  directoryAccounts: JournalAccount[];
  selectedAccountId: string;
  onAccount: (id: string) => void;
  accountOptions?: ScopeControl["accountOptions"];
  summary?: (account: JournalAccount) => ReactNode;
  onEditAccount?: ScopeControl["onEditAccount"];
  onManageAccounts?: ScopeControl["onManageAccounts"];
  onCreateAccount?: () => void;
};

export function AccountDirectory({
  directoryAccounts: accounts,
  selectedAccountId,
  onAccount,
  hiddenIds,
  onHidden,
  storageError,
  accountOptions,
  summary,
  onCreateAccount,
  onEditAccount,
  onManageAccounts,
}: ListProps) {
  const [filter, setFilter] = useState<Category>("All");
  const [query, search] = useState("");
  const [reveal, setReveal] = useState(false);
  const showing = reveal && hiddenIds.size > 0;
  const { tabs, firms } = accountDirectory(
    accounts,
    hiddenIds,
    showing,
    filter,
    query,
  );
  const aggregates = accountOptions?.filter(
    (o) => !accounts.some((a) => a.id === o.value),
  );
  const current = accounts.find(
    (a) => a.id === selectedAccountId && !hiddenIds.has(a.id),
  );
  const selectedGroup = aggregates?.find((o) => o.value === selectedAccountId);
  function reset() {
    search("");
    setFilter("All");
  }
  return (
    <div className="account-dir">
      {onManageAccounts && (
        <div className="acct-actions">
          {current && onEditAccount && (
            <button
              type="button"
              title={current.name}
              onClick={() => onEditAccount(current)}
            >
              <Settings2 size={15} /> Pengaturan akun
            </button>
          )}
          <button type="button" onClick={onManageAccounts}>
            <Wallet size={15} /> Kelola akun
          </button>
        </div>
      )}
      {(onCreateAccount || accounts.length > 7) && (
        <div className="acct-tools">
          <div className="acct-search">
            <Search size={15} />
            <input
              aria-label="Cari akun"
              placeholder="Nama akun, firm, simbol"
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {onCreateAccount && (
            <button
              type="button"
              className="liquid-cta"
              onClick={() => {
                reset();
                onCreateAccount();
              }}
            >
              <Plus size={15} /> Tambah akun
            </button>
          )}
        </div>
      )}
      <div className="acct-tabs" role="group" aria-label="Jenis akun">
        {tabs.map(({ key, count }) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {key} <span>{count}</span>
          </button>
        ))}
      </div>
      <div className="acct-scroll" key={filter + query}>
        {firms.map(([firm, list]) => (
          <section key={firm} aria-label={firm}>
            <h3>
              <Building2 size={14} />
              <span>{firm}</span>
              <small>{list.length}</small>
            </h3>
            {list.map((a) => {
              const kind = category(a);
              const hidden = hiddenIds.has(a.id);
              const selected = a.id === selectedAccountId;
              const badge =
                kind === "Evals"
                  ? a.lifecycleStatus === "EVAL_PASSED"
                    ? "Passed"
                    : "Eval"
                  : kind;
              return (
                <div
                  className="acct-line"
                  key={a.id}
                  data-selected={selected}
                  data-hidden={hidden}
                >
                  <button
                    type="button"
                    className="acct-pick"
                    aria-pressed={selected}
                    disabled={hidden}
                    onClick={() => onAccount(a.id)}
                    title={a.name}
                  >
                    <span className="acct-name">
                      <strong>{a.name}</strong>
                      <small>
                        {a.defaultSymbol}
                        {a.accountType === "hindsight" ? " · Replay" : ""}
                        {summary?.(a)}
                      </small>
                    </span>
                    <span
                      className="acct-chip"
                      data-breached={kind === "Breached"}
                    >
                      {badge}
                    </span>
                    {selected && <Check size={15} />}
                  </button>
                  {onEditAccount && !hidden && !selected && (
                    <button
                      type="button"
                      className="acct-edit"
                      title={"Pengaturan akun " + a.name}
                      aria-label={"Pengaturan akun " + a.name}
                      onClick={() => onEditAccount(a)}
                    >
                      <Settings2 size={15} />
                    </button>
                  )}
                  {isRetiredLifecycle(a.lifecycleStatus) && (
                    <button
                      type="button"
                      className="acct-hide"
                      aria-label={(hidden ? "Unhide " : "Hide ") + a.name}
                      title={
                        hidden
                          ? "Tampilkan lagi"
                          : "Sembunyikan dari pilihan akun di browser ini"
                      }
                      onClick={() => {
                        onHidden(a.id, !hidden);
                        if (hidden && hiddenIds.size === 1) setReveal(false);
                        if (!hidden && firms.length === 1 && list.length === 1)
                          reset();
                      }}
                    >
                      {hidden ? "Unhide" : "Hide"}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        ))}
        {!firms.length && (
          <div className="acct-empty">
            {!accounts.length
              ? "Belum ada akun."
              : !showing && accounts.length === hiddenIds.size
                ? "Semua akun disembunyikan. Pilih Show hidden accounts untuk melihatnya."
                : "Tidak ada akun yang cocok."}
            {(filter !== "All" || query) && (
              <button type="button" onClick={reset}>
                Reset filter
              </button>
            )}
          </div>
        )}
      </div>
      {hiddenIds.size > 0 && (
        <button
          type="button"
          className="acct-reveal"
          aria-pressed={showing}
          onClick={() => {
            reset();
            setReveal(!showing);
          }}
        >
          {showing ? <Eye size={15} /> : <EyeOff size={15} />}
          {showing ? "Sembunyikan kembali" : "Show hidden accounts"} (
          {hiddenIds.size})
        </button>
      )}
      {storageError && (
        <p role="alert">
          Preferensi hanya berlaku sampai halaman dimuat ulang.
        </p>
      )}
      {!!aggregates?.length && (
        <details className="acct-scopes">
          <summary>
            {selectedGroup?.label ?? "Ringkasan gabungan"}
            <ChevronDown size={14} />
          </summary>
          {aggregates.map((o) => (
            <button
              type="button"
              key={o.value}
              aria-pressed={o.value === selectedAccountId}
              onClick={() => onAccount(o.value)}
            >
              {o.label}
              {o.value === selectedAccountId && <Check size={14} />}
            </button>
          ))}
          <p>Menyembunyikan akun tidak mengubah total riwayat.</p>
        </details>
      )}
    </div>
  );
}

export function AccountPicker({
  scope,
  label,
  className,
}: {
  scope: ScopeControl;
  label: string;
  className: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const selected = scope.accountOptions.find(
    (o) => o.value === scope.selectedAccountId,
  );
  return (
    <>
      <div className={className}>
        <button
          type="button"
          className="acct-trigger liquid-pill"
          aria-label={label}
          title={selected?.label || label}
          aria-haspopup="dialog"
          aria-expanded={opened}
          onClick={(e) => {
            const el = dialog.current!;
            const box = e.currentTarget.getBoundingClientRect();
            el.style.setProperty("--acct-x", box.left + "px");
            el.style.setProperty("--acct-y", box.bottom + 7 + "px");
            setOpened(true);
            el.showModal();
          }}
        >
          <span>{selected?.label ?? "Pilih akun"}</span>
          <ChevronDown size={14} />
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-label={label}
        className="acct-dialog"
        onClose={() => setOpened(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="acct-body">
          <div className="acct-heading">
            Akun trading
            <button
              type="button"
              aria-label="Tutup pilihan akun"
              onClick={() => dialog.current?.close()}
            >
              <X size={16} />
            </button>
          </div>
          {opened && (
            <AccountDirectory
              {...scope}
              onEditAccount={(account) => {
                dialog.current?.close();
                scope.onEditAccount(account);
              }}
              onManageAccounts={() => {
                dialog.current?.close();
                scope.onManageAccounts();
              }}
              onAccount={(id) => {
                scope.onAccount(id);
                dialog.current?.close();
              }}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
