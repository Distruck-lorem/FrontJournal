"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { demoSource, demoDate } from "@/lib/ai/demo";
import { AiReviewDrawer } from "./AiReviewDrawer";

export function AiReviewDemo() {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  return (
    <>
      <button
        className="liquid-pill px-5 py-3.5 rounded-full font-semibold text-sm inline-flex items-center gap-2 cursor-pointer text-[var(--accent-primary)]"
        onClick={() => setOpen(true)}
      >
        <Sparkles size={16} />
        Demo AI Review
      </button>
      {open && (
        <AiReviewDrawer
          data={demoSource}
          demo={demoDate}
          token={token}
          onToken={setToken}
          initialAccount="demo"
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
