"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";

export function PasscodeGate({ children }: { children: React.ReactNode }) {
  const [checked, setChecked] = useState(false);
  const [locked, setLocked] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/passcode")
      .then((r) => (r.ok ? r.json() : { required: false, unlocked: true }))
      .then((data: { required?: boolean; unlocked?: boolean }) => {
        if (!active) return;
        setLocked(Boolean(data.required && !data.unlocked));
        setChecked(true);
      })
      .catch(() => {
        if (active) setChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "口令验证失败");
        return;
      }
      setLocked(false);
      window.location.reload();
    } catch {
      setError("无法连接本地服务");
    } finally {
      setSubmitting(false);
    }
  };

  if (!checked) {
    return (
      <div className="mx-auto max-w-md py-16">
        <div className="h-44 animate-pulse rounded-3xl bg-[#E5E0D8]/50" />
      </div>
    );
  }

  if (locked) {
    return (
      <div className="mx-auto max-w-sm py-12">
        <div className="rounded-3xl border border-[#E5E0D8] bg-white p-6 shadow-xs">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1C1B19] text-[#F7F5F0]">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="font-editorial mt-4 text-xl font-semibold text-[#1C1B19]">
            请输入家庭访问口令
          </h2>
          <p className="mt-1 text-xs text-[#6E6961]">
            当前服务端启用了 WARDROBE_PASSCODE 保护，解锁一次后 30 天内免输。
          </p>
          <form onSubmit={handleUnlock} className="mt-4 space-y-3">
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="输入口令…"
              autoFocus
              className="w-full rounded-xl border border-[#E5E0D8] px-3.5 py-2.5 text-sm focus:border-[#8B5E3C] focus:outline-none"
            />
            {error && <p className="text-xs text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={submitting || !passcode.trim()}
              className="w-full rounded-xl bg-[#1C1B19] py-2.5 text-sm font-medium text-[#F7F5F0] disabled:opacity-50"
            >
              {submitting ? "验证中…" : "解锁绅士衣橱"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
