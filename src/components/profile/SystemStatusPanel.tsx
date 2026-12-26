"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, RefreshCw, Smartphone, Terminal, XCircle } from "lucide-react";
import { CATEGORY_LABELS } from "@/lib/ui-labels";
import type { GarmentCategory } from "@/lib/domain/types";

export interface SystemStatusPayload {
  lan: {
    hostnameLocalUrl: string;
    lanIpUrl: string | null;
    localhostUrl: string;
    primaryPhoneUrl: string;
    qrDataUrl: string;
  };
  agy: {
    available: boolean;
    authenticated: boolean;
    version?: string;
    message: string;
  };
  settings: {
    tag_model: string;
    style_model: string;
  };
  knownModels: Array<{ id: string; label: string }>;
  globalSkillInstalled: boolean;
  cutoutReady: boolean;
  passcodeEnabled: boolean;
  homeDir: string;
  stats: {
    totalGarments: number;
    activeCount: number;
    laundryCount: number;
    pendingCount: number;
    unwornCount: number;
    totalOutfits: number;
    recentWearLogsCount: number;
    byCategory: Record<string, number>;
    topIdle: Array<{
      id: string;
      name: string;
      category: GarmentCategory;
      wear_count: number;
      last_worn_at: string | null;
      image_path: string;
    }>;
  };
}

export function SystemStatusPanel({
  status,
  onRefresh,
}: {
  status: SystemStatusPayload;
  onRefresh: () => Promise<void>;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [tagModel, setTagModel] = useState(status.settings.tag_model);
  const [styleModel, setStyleModel] = useState(status.settings.style_model);
  const [modelNotice, setModelNotice] = useState<string | null>(null);

  const saveModelSetting = async (patch: { tag_model?: string; style_model?: string }) => {
    setModelNotice("保存中…");
    try {
      const res = await fetch("/api/system/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setModelNotice("已保存到服务端，手机与电脑立即同步生效");
      } else {
        setModelNotice("保存失败，请重试");
      }
    } catch {
      setModelNotice("保存失败，请检查本地服务连接");
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Wardrobe Insights */}
      <div className="rounded-2xl border border-[#E5E0D8] bg-white p-4">
        <h3 className="font-editorial text-lg font-semibold text-[#1C1B19]">衣橱洞察</h3>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-[#F7F5F0] p-2.5">
            <p className="text-lg font-semibold text-[#1C1B19]">{status.stats.totalGarments}</p>
            <p className="text-[11px] text-[#6E6961]">总件数</p>
          </div>
          <div className="rounded-xl bg-[#F7F5F0] p-2.5">
            <p className="text-lg font-semibold text-[#8B5E3C]">{status.stats.unwornCount}</p>
            <p className="text-[11px] text-[#6E6961]">0 次闲置</p>
          </div>
          <div className="rounded-xl bg-[#F7F5F0] p-2.5">
            <p className="text-lg font-semibold text-[#1C1B19]">{status.stats.laundryCount}</p>
            <p className="text-[11px] text-[#6E6961]">在洗中</p>
          </div>
          <div className="rounded-xl bg-[#F7F5F0] p-2.5">
            <p className="text-lg font-semibold text-[#2F4538]">{status.stats.totalOutfits}</p>
            <p className="text-[11px] text-[#6E6961]">搭配方案</p>
          </div>
        </div>

        {Object.keys(status.stats.byCategory).length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.entries(status.stats.byCategory).map(([cat, count]) => (
              <span
                key={cat}
                className="rounded-full border border-[#E5E0D8] px-2.5 py-0.5 text-[11px] text-[#6E6961]"
              >
                {CATEGORY_LABELS[cat as GarmentCategory] ?? cat}：{count}
              </span>
            ))}
          </div>
        )}

        {status.stats.topIdle.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-[#6E6961]">最该盘活的吃灰单品</p>
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {status.stats.topIdle.map((item) => (
                <Link
                  key={item.id}
                  href={`/?mode=anchor&garmentId=${item.id}`}
                  className="w-24 shrink-0 rounded-xl border border-[#E5E0D8] bg-[#F7F5F0] p-2 text-center"
                >
                  <img
                    src={`/api/images/${item.image_path}`}
                    alt={item.name}
                    className="mx-auto h-16 w-16 object-contain cutout-shadow"
                  />
                  <p className="mt-1 line-clamp-1 text-[11px] font-medium text-[#1C1B19]">
                    {item.name}
                  </p>
                  <p className="text-[10px] text-[#8B5E3C]">穿 {item.wear_count} 次</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Phone LAN Access QR */}
      <div className="rounded-2xl border border-[#E5E0D8] bg-white p-4">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[#8B5E3C]" />
          <h3 className="font-editorial text-lg font-semibold text-[#1C1B19]">手机同 Wi-Fi 扫码直连</h3>
        </div>
        <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
          <img
            src={status.lan.qrDataUrl}
            alt="手机局域网扫码二维码"
            className="h-36 w-36 rounded-xl border border-[#E5E0D8] bg-[#F7F5F0] p-1"
          />
          <div className="space-y-2 text-xs">
            <p className="text-[#6E6961]">
              手机连接同一家庭 Wi-Fi 扫码打开，Safari 中点「分享 → 添加到主屏幕」即可像 App 一样随时拍衣柜。
            </p>
            <div className="space-y-1 rounded-xl bg-[#F7F5F0] p-2.5 font-mono text-[11px] text-[#1C1B19]">
              <p>稳定地址：{status.lan.hostnameLocalUrl}</p>
              {status.lan.lanIpUrl && <p>IP 兜底：{status.lan.lanIpUrl}</p>}
            </div>
          </div>
        </div>
      </div>

      {/* Antigravity Pro Dual-Engine Status */}
      <div className="rounded-2xl border border-[#E5E0D8] bg-white p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#8B5E3C]" />
            <h3 className="font-editorial text-lg font-semibold text-[#1C1B19]">
              Antigravity Pro 双模式引擎
            </h3>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D8] px-3 py-1 text-xs text-[#6E6961]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            重新检测
          </button>
        </div>

        <div className="mt-3 space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-xl bg-[#F7F5F0] px-3 py-2.5">
            <span className="font-medium text-[#1C1B19]">网页一键模式（官方 agy CLI）</span>
            {status.agy.available && status.agy.authenticated ? (
              <span className="inline-flex items-center gap-1 text-[#2F4538]">
                <CheckCircle2 className="h-4 w-4" />
                已就绪（v{status.agy.version}）
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-red-700">
                <XCircle className="h-4 w-4" />
                未就绪
              </span>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#F7F5F0] px-3 py-2.5">
            <span className="font-medium text-[#1C1B19]">Antigravity App 全局造型师技能</span>
            {status.globalSkillInstalled ? (
              <span className="inline-flex items-center gap-1 text-[#2F4538]">
                <CheckCircle2 className="h-4 w-4" />
                已全局软链
              </span>
            ) : (
              <span className="text-[#6E6961]">待安装软链</span>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#F7F5F0] px-3 py-2.5">
            <span className="font-medium text-[#1C1B19]">本机 Apple Vision 离线抠图</span>
            <span className={status.cutoutReady ? "text-[#2F4538]" : "text-amber-700"}>
              {status.cutoutReady ? "已编译就绪（~0.3s）" : "未编译，降级保留原图"}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[#6E6961]">看图打标模型档位（手机/电脑同步）</label>
            <select
              value={tagModel}
              onChange={(e) => {
                setTagModel(e.target.value);
                void saveModelSetting({ tag_model: e.target.value });
              }}
              className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-xs"
            >
              {status.knownModels.map((m) => (
                <option key={m.id || "default"} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#6E6961]">创意搭配模型档位（手机/电脑同步）</label>
            <select
              value={styleModel}
              onChange={(e) => {
                setStyleModel(e.target.value);
                void saveModelSetting({ style_model: e.target.value });
              }}
              className="w-full rounded-xl border border-[#E5E0D8] bg-white px-3 py-2 text-xs"
            >
              {status.knownModels.map((m) => (
                <option key={m.id || "default"} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {modelNotice && (
          <p className="mt-2 text-[11px] text-[#2F4538]">{modelNotice}</p>
        )}

        <div className="mt-4 rounded-xl border border-[#E5E0D8] bg-[#F7F5F0]/60 p-3 text-xs text-[#6E6961]">
          <p className="font-medium text-[#1C1B19]">在 Antigravity App 任意对话中可直接这样说：</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            <li>“帮我把衣橱里刚拍的待识别衣服全部看图入库”</li>
            <li>“明天 14℃ 阴天去通勤，帮我盘活那件卡其夹克并写进 Lookbook”</li>
            <li>“把刚才第二套的裤子换成牛仔裤重新评估一下比例”</li>
          </ul>
          <p className="mt-2 text-[11px]">
            备份数据只需复制本机文件夹：<code className="text-[#1C1B19]">{status.homeDir}/data</code>
          </p>
        </div>
      </div>
    </div>
  );
}
