"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export interface LiquidSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface LiquidSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: LiquidSelectOption[];
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  menuMinWidth?: number;
  align?: "left" | "right";
  icon?: React.ReactNode;
}

export function LiquidSelect({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder = "Pilih...",
  disabled = false,
  className = "",
  triggerClassName = "",
  menuClassName = "",
  menuMinWidth = 176,
  align = "left",
  icon,
}: LiquidSelectProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [animState, setAnimState] = useState<"closed" | "open">("closed");
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: menuMinWidth, openUp: false });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(rect.width, menuMinWidth);
    const estimatedHeight = Math.min(280, options.length * 40 + 16);
    const spaceBelow = vh - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;

    let left = align === "right" ? rect.right - width : rect.left;
    left = Math.max(10, Math.min(left, vw - width - 10));

    const top = openUp ? Math.max(10, rect.top - 6) : rect.bottom + 6;
    setCoords({ top, left, width, openUp });
  }, [align, menuMinWidth, options.length]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    updatePosition();
    setMounted(true);
    setOpen(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setAnimState("open");
      });
    });
  }, [disabled, updatePosition]);

  const closeMenu = useCallback(() => {
    setAnimState("closed");
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open && mounted) {
      const t = setTimeout(() => setMounted(false), 180);
      return () => clearTimeout(t);
    }
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMenu();
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = options.findIndex((o) => o.value === value);
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx = (idx + delta + options.length) % options.length;
        if (options[nextIdx]) onChange(options[nextIdx].value);
      } else if (e.key === "Enter") {
        closeMenu();
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, closeMenu, updatePosition, options, value, onChange]);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? closeMenu() : openMenu())}
        className={`w-full inline-flex items-center justify-between gap-2 text-left transition-all duration-200 cursor-pointer disabled:opacity-55 ${triggerClassName}`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 flex-1">
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="truncate">{selected?.label ?? placeholder}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-200 ease-out ${
            open ? "rotate-180 opacity-100" : ""
          }`}
        />
      </button>

      {mounted &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transformOrigin: coords.openUp ? "bottom center" : "top center",
              transform: coords.openUp
                ? animState === "open"
                  ? "translateY(-100%) scale(1)"
                  : "translateY(calc(-100% + 6px)) scale(0.96)"
                : animState === "open"
                ? "translateY(0) scale(1)"
                : "translateY(-6px) scale(0.96)",
              opacity: animState === "open" ? 1 : 0,
            }}
            className={`z-[80] max-h-68 overflow-y-auto p-1.5 rounded-2xl liquid-dropdown-menu transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuClassName}`}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    closeMenu();
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? "bg-teal-500/20 text-[var(--accent-primary)] font-bold"
                      : "text-[var(--ink-primary)] hover:bg-[var(--glass-bg-hover)] font-medium"
                  }`}
                >
                  <span className="min-w-0 truncate">
                    <span className="block truncate">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="block text-[10px] text-[var(--ink-muted)] truncate mt-0.5">
                        {opt.sublabel}
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
