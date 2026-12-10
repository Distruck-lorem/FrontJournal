"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "nq-pulse-pwa-banner-dismissed";

export function PwaProvider() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(true);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Register Service Worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Non-fatal in restricted/http environments
        });
    }

    // 2. Detect standalone mode (already installed as PWA)
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    setIsStandalone(standalone);

    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }

    // 3. Detect iOS Safari (no beforeinstallprompt on iOS)
    const ua = window.navigator.userAgent;
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (ua.includes("Macintosh") && "ontouchend" in document);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    setIsIosSafari(isIos && isSafari && !standalone);

    // 4. Listen for Android/Chrome/Edge native install prompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  function handleDismiss() {
    setDismissed(true);
    setShowIosGuide(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  async function handleInstallClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setIsStandalone(true);
      }
      return;
    }
    if (isIosSafari) {
      setShowIosGuide(true);
    }
  }

  const shouldShowBanner =
    !isStandalone && !dismissed && (deferredPrompt !== null || isIosSafari);

  if (!shouldShowBanner && !showIosGuide) return null;

  return (
    <>
      {shouldShowBanner && (
        <div
          style={{ bottom: "max(5.25rem, calc(env(safe-area-inset-bottom) + 4.5rem))" }}
          className="fixed left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-6 md:bottom-6 z-40 w-[calc(100vw-24px)] max-w-sm liquid-glass px-4 py-3 flex items-center justify-between gap-3 border-teal-400/35!"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="liquid-orb h-9 w-9 flex items-center justify-center shrink-0">
              <Smartphone className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                Install FrontJournal App
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)] truncate">
                Akses layar penuh dari Home Screen
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="liquid-cta px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Install
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Tutup banner install"
              className="liquid-pill h-7 w-7 rounded-full inline-flex items-center justify-center cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {showIosGuide && (
        <div
          onClick={() => setShowIosGuide(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-3"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="liquid-modal w-full max-w-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                Install FrontJournal di iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="liquid-pill h-8 w-8 rounded-full inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-xs text-[var(--ink-secondary)]">
              <li className="flex items-start gap-2">
                <span className="font-mono font-bold text-[var(--accent-primary)]">
                  1.
                </span>
                <span>
                  Ketuk tombol{" "}
                  <strong className="text-[var(--ink-primary)] inline-flex items-center gap-1">
                    Share <Share className="h-3.5 w-3.5 inline" />
                  </strong>{" "}
                  di bagian bawah Safari.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono font-bold text-[var(--accent-primary)]">
                  2.
                </span>
                <span>
                  Geser ke bawah dan pilih{" "}
                  <strong className="text-[var(--ink-primary)]">
                    Add to Home Screen / Tambah ke Layar Utama
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono font-bold text-[var(--accent-primary)]">
                  3.
                </span>
                <span>
                  Ketuk <strong className="text-[var(--ink-primary)]">Add</strong>{" "}
                  — FrontJournal siap dibuka layar penuh seperti aplikasi native.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={handleDismiss}
              className="liquid-cta w-full py-2 rounded-full text-xs font-bold cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
