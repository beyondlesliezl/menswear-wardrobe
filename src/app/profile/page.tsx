"use client";

import { useEffect, useState } from "react";
import { ProfileForm } from "@/components/profile/ProfileForm";
import {
  SystemStatusPanel,
  type SystemStatusPayload,
} from "@/components/profile/SystemStatusPanel";
import type { UserProfile } from "@/lib/domain/types";

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [status, setStatus] = useState<SystemStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoadError(null);
    try {
      const [pRes, sRes] = await Promise.all([
        fetch("/api/profile"),
        fetch("/api/system/status"),
      ]);
      if (!pRes.ok || !sRes.ok) {
        setLoadError("加载个人档案或系统状态失败，请稍后重试。");
        return;
      }
      const pData = await pRes.json();
      setProfile(pData.profile);
      const sData = await sRes.json();
      setStatus(sData);
    } catch {
      setLoadError("无法连接本地服务，请检查 Mac 端服务是否已启动。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-52 animate-pulse rounded-2xl bg-[#E5E0D8]/50" />
        <div className="h-52 animate-pulse rounded-2xl bg-[#E5E0D8]/50" />
      </div>
    );
  }

  if (loadError || !profile || !status) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center text-xs text-red-800">
        <p>{loadError ?? "档案数据未加载"}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadAll();
          }}
          className="mt-3 rounded-full bg-[#1C1B19] px-4 py-1.5 text-xs font-medium text-white"
        >
          重新加载
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-[#1C1B19]">个人档案与系统状态</h2>
        <p className="mt-0.5 text-xs text-[#6E6961]">
          体型修饰偏好、衣橱闲置洞察、手机局域网扫码与 Pro 引擎状态
        </p>
      </div>

      <ProfileForm initialProfile={profile} onUpdated={(p) => setProfile(p)} />
      <SystemStatusPanel status={status} onRefresh={loadAll} />
    </div>
  );
}
