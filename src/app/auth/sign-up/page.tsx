"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Loader2, Lock, Mail, User } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.signUp.email({
        name: name.trim() || "NASDAQ Trader",
        email: email.trim(),
        password,
      });
      if (res.error) {
        setError(res.error.message || "Gagal mendaftar akun.");
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mendaftar, coba lagi."
      );
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md flex items-center justify-between mb-6">
        <Link
          href="/"
          className="liquid-pill rounded-full px-4 py-2 inline-flex items-center gap-2.5"
        >
          <div className="liquid-orb h-6 w-6 flex items-center justify-center">
            <Activity className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="font-bold tracking-[-0.02em] text-sm">FrontJournal</span>
        </Link>
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md liquid-stacked pb-5">
        <div className="liquid-glass p-7 sm:p-8">
          <div className="flex items-center gap-3.5 mb-6">
            <div className="liquid-orb h-11 w-11 shrink-0" />
            <div>
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                Buat <span className="italic text-[var(--accent-primary)]">Workspace</span>
              </h1>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Siapkan akun custom & playbook trading NASDAQ Futures.
              </p>
            </div>
          </div>

          {error && (
            <div
              className="mb-5 p-3.5 rounded-2xl border text-xs font-medium"
              style={{
                background: "var(--pnl-neg-bg)",
                borderColor: "var(--pnl-neg-border)",
                color: "var(--pnl-neg)",
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                Nama Panggilan / Trader Alias
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-[var(--ink-muted)] absolute left-4 top-3.5" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Misal: Andi NQ"
                  className="liquid-input w-full pl-11 pr-4 py-3 rounded-full text-sm placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[var(--ink-muted)] absolute left-4 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@example.com"
                  className="liquid-input w-full pl-11 pr-4 py-3 rounded-full text-sm placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[var(--ink-muted)] absolute left-4 top-3.5" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="liquid-input w-full pl-11 pr-4 py-3 rounded-full text-sm placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="liquid-cta w-full mt-2 py-3.5 rounded-full font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {loading ? "Membuat Akun..." : "Daftar & Buka Terminal"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs sm:text-sm text-[var(--ink-secondary)]">
            Sudah punya akun?{" "}
            <Link
              href="/auth/sign-in"
              className="text-[var(--accent-primary)] hover:underline font-bold"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
