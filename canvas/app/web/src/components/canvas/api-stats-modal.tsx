import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Empty, Modal, Popconfirm, Select, Tag } from "antd";
import { Activity, AlertCircle, BarChart3, CheckCircle2, Clock, RefreshCw, Trash2, Users } from "lucide-react";
import dayjs from "dayjs";

import { canvasThemes } from "@/lib/canvas-theme";
import { useApiStatsStore, type ApiCallKind } from "@/stores/use-api-stats-store";
import { useThemeStore } from "@/stores/use-theme-store";

type FlowAccount = {
    id: string;
    name: string;
    email: string;
    credits: number | null;
    active: boolean;
    hasProject: boolean;
    busy?: boolean;
    blocked?: string;
};
type FlowState = {
    maxParallel: number;
    minCredits: { image: number; video: number };
    accounts: FlowAccount[];
};
type GeminiAccount = {
    id: string;
    name: string;
    email: string;
    loggedIn: boolean | null;
    active: boolean;
    limitedToday?: boolean;
    busy?: boolean;
    blocked?: string;
};
type GeminiState = {
    maxParallel: number;
    accounts: GeminiAccount[];
};

type DesktopAccountsBridge = {
    flow?: { accounts: () => Promise<FlowState>; refreshCredits?: () => Promise<FlowState> };
    gemini?: { accounts: () => Promise<GeminiState>; check?: () => Promise<GeminiState> };
};

const KIND_LABELS: Record<ApiCallKind, string> = {
    image: "Ảnh",
    video: "Video",
    audio: "Âm thanh",
    text: "Văn bản",
};

const KIND_COLORS: Record<ApiCallKind, string> = {
    image: "blue",
    video: "purple",
    audio: "cyan",
    text: "gold",
};

function formatDuration(ms: number) {
    if (!Number.isFinite(ms) || ms <= 0) return "0.0s";
    if (ms < 1000) return `${Math.round(ms)}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
}

export function ApiStatsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const colorTheme = useThemeStore((state) => state.theme);
    const theme = canvasThemes[colorTheme];
    const calls = useApiStatsStore((state) => state.calls);
    const clearCalls = useApiStatsStore((state) => state.clearCalls);

    const [kindFilter, setKindFilter] = useState<ApiCallKind | "all">("all");
    const [statusFilter, setStatusFilter] = useState<"all" | "ok" | "error">("all");
    const [flowState, setFlowState] = useState<FlowState | null>(null);
    const [geminiState, setGeminiState] = useState<GeminiState | null>(null);
    const [loadingHealth, setLoadingHealth] = useState(false);

    const desktop = (window as unknown as { desktop?: DesktopAccountsBridge }).desktop;
    const hasDesktopHealth = Boolean(desktop?.flow?.accounts || desktop?.gemini?.accounts);

    const loadAccountHealth = useCallback(async () => {
        if (!hasDesktopHealth) return;
        setLoadingHealth(true);
        try {
            const [flowRes, geminiRes] = await Promise.all([
                desktop?.flow?.accounts ? desktop.flow.accounts().catch(() => null) : Promise.resolve(null),
                desktop?.gemini?.accounts ? desktop.gemini.accounts().catch(() => null) : Promise.resolve(null),
            ]);
            if (flowRes) setFlowState(flowRes);
            if (geminiRes) setGeminiState(geminiRes);
        } finally {
            setLoadingHealth(false);
        }
    }, [desktop, hasDesktopHealth]);

    useEffect(() => {
        if (open) void loadAccountHealth();
    }, [open, loadAccountHealth]);

    const summary = useMemo(() => {
        const total = calls.length;
        const okCount = calls.filter((item) => item.ok).length;
        const errorCount = total - okCount;
        const successRate = total ? Math.round((okCount / total) * 1000) / 10 : 0;
        const avgDurationMs = total ? calls.reduce((sum, item) => sum + item.durationMs, 0) / total : 0;
        return { total, okCount, errorCount, successRate, avgDurationMs };
    }, [calls]);

    const channelStats = useMemo(() => {
        const map = new Map<string, { channel: string; total: number; ok: number; error: number; totalDurationMs: number }>();
        for (const call of calls) {
            const key = call.channel || "default";
            const entry = map.get(key) || { channel: key, total: 0, ok: 0, error: 0, totalDurationMs: 0 };
            entry.total += 1;
            if (call.ok) entry.ok += 1;
            else entry.error += 1;
            entry.totalDurationMs += call.durationMs;
            map.set(key, entry);
        }
        return Array.from(map.values()).sort((a, b) => b.total - a.total);
    }, [calls]);

    const filteredCalls = useMemo(() => {
        return calls.filter((item) => {
            if (kindFilter !== "all" && item.kind !== kindFilter) return false;
            if (statusFilter === "ok" && !item.ok) return false;
            if (statusFilter === "error" && item.ok) return false;
            return true;
        });
    }, [calls, kindFilter, statusFilter]);

    return (
        <Modal
            title={
                <div className="flex items-center gap-2">
                    <BarChart3 className="size-4" />
                    <span>Thống kê API &amp; Sức khỏe tài khoản</span>
                </div>
            }
            open={open}
            onCancel={onClose}
            footer={null}
            centered
            width={820}
        >
            <div className="max-h-[76vh] space-y-4 overflow-y-auto border-t pt-4 pr-1" style={{ borderColor: theme.node.stroke }}>
                {/* Summary cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border p-3" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                        <div className="flex items-center gap-1.5 text-xs" style={{ color: theme.node.muted }}>
                            <Activity className="size-3.5" />
                            <span>Tổng lượt gọi</span>
                        </div>
                        <div className="mt-1 text-xl font-semibold">{summary.total}</div>
                    </div>
                    <div className="rounded-xl border p-3" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                        <div className="flex items-center gap-1.5 text-xs" style={{ color: theme.node.muted }}>
                            <CheckCircle2 className="size-3.5 text-emerald-500" />
                            <span>Tỉ lệ thành công</span>
                        </div>
                        <div className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">{summary.successRate}%</div>
                    </div>
                    <div className="rounded-xl border p-3" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                        <div className="flex items-center gap-1.5 text-xs" style={{ color: theme.node.muted }}>
                            <Clock className="size-3.5 text-sky-500" />
                            <span>Thời gian TB</span>
                        </div>
                        <div className="mt-1 text-xl font-semibold">{formatDuration(summary.avgDurationMs)}</div>
                    </div>
                    <div className="rounded-xl border p-3" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                        <div className="flex items-center gap-1.5 text-xs" style={{ color: theme.node.muted }}>
                            <AlertCircle className="size-3.5 text-rose-500" />
                            <span>Lỗi</span>
                        </div>
                        <div className="mt-1 text-xl font-semibold text-rose-600 dark:text-rose-400">{summary.errorCount}</div>
                    </div>
                </div>

                {/* Live Flow & Gemini account health */}
                {hasDesktopHealth && (
                    <section className="rounded-xl border p-3.5" style={{ borderColor: theme.node.stroke }}>
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-sm font-semibold">
                                <Users className="size-4" />
                                <span>Sức khỏe tài khoản Google Flow &amp; Gemini Web</span>
                            </div>
                            <Button size="small" icon={<RefreshCw className="size-3.5" />} loading={loadingHealth} onClick={() => void loadAccountHealth()}>
                                Làm mới
                            </Button>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            <div className="rounded-lg border p-2.5" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                                <div className="mb-2 flex items-center justify-between text-xs font-medium">
                                    <span>Google Flow ({flowState?.accounts.length ?? 0})</span>
                                    {flowState && (
                                        <span style={{ color: theme.node.muted }}>
                                            Song song: {flowState.maxParallel} · Min video: {flowState.minCredits.video}đ
                                        </span>
                                    )}
                                </div>
                                {flowState?.accounts.length ? (
                                    <div className="space-y-1.5">
                                        {flowState.accounts.map((acc) => {
                                            const lowVideo = typeof acc.credits === "number" && acc.credits <= flowState.minCredits.video;
                                            return (
                                                <div key={acc.id} className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-xs" style={{ borderColor: theme.node.stroke }}>
                                                    <div className="min-w-0 truncate">
                                                        <span className="font-medium">{acc.name || acc.email || acc.id}</span>
                                                        {acc.email && acc.name && <span className="ml-1 opacity-60">({acc.email})</span>}
                                                    </div>
                                                    <div className="flex shrink-0 items-center gap-1">
                                                        <Tag color={acc.credits == null ? "default" : lowVideo ? "orange" : "green"} className="!mr-0">
                                                            {acc.credits == null ? "Chưa rõ điểm" : `${acc.credits} điểm`}
                                                        </Tag>
                                                        {acc.active && <Tag color="blue" className="!mr-0">Đang chọn</Tag>}
                                                        {acc.busy && <Tag color="processing" className="!mr-0">Đang chạy</Tag>}
                                                        {acc.blocked && <Tag color="red" className="!mr-0" title={acc.blocked}>Bị chặn</Tag>}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="text-xs" style={{ color: theme.node.muted }}>Chưa có tài khoản Flow.</div>
                                )}
                            </div>

                            <div className="rounded-lg border p-2.5" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                                <div className="mb-2 flex items-center justify-between text-xs font-medium">
                                    <span>Gemini Web ({geminiState?.accounts.length ?? 0})</span>
                                    {geminiState && <span style={{ color: theme.node.muted }}>Song song: {geminiState.maxParallel}</span>}
                                </div>
                                {geminiState?.accounts.length ? (
                                    <div className="space-y-1.5">
                                        {geminiState.accounts.map((acc) => (
                                            <div key={acc.id} className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-xs" style={{ borderColor: theme.node.stroke }}>
                                                <div className="min-w-0 truncate">
                                                    <span className="font-medium">{acc.name || acc.email || acc.id}</span>
                                                    {acc.email && acc.name && <span className="ml-1 opacity-60">({acc.email})</span>}
                                                </div>
                                                <div className="flex shrink-0 items-center gap-1">
                                                    {acc.limitedToday ? (
                                                        <Tag color="orange" className="!mr-0">Hết lượt hôm nay</Tag>
                                                    ) : acc.loggedIn === false ? (
                                                        <Tag color="red" className="!mr-0">Chưa đăng nhập</Tag>
                                                    ) : acc.loggedIn === true ? (
                                                        <Tag color="green" className="!mr-0">Sẵn sàng</Tag>
                                                    ) : (
                                                        <Tag className="!mr-0">Chưa kiểm tra</Tag>
                                                    )}
                                                    {acc.busy && <Tag color="processing" className="!mr-0">Đang chạy</Tag>}
                                                    {acc.blocked && <Tag color="red" className="!mr-0" title={acc.blocked}>Bị chặn</Tag>}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-xs" style={{ color: theme.node.muted }}>Chưa có tài khoản Gemini Web.</div>
                                )}
                            </div>
                        </div>
                    </section>
                )}

                {/* Per-channel breakdown */}
                <section className="rounded-xl border p-3.5" style={{ borderColor: theme.node.stroke }}>
                    <div className="mb-2 text-sm font-semibold">Thống kê theo kênh</div>
                    {channelStats.length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead>
                                    <tr className="border-b" style={{ borderColor: theme.node.stroke, color: theme.node.muted }}>
                                        <th className="py-1.5 pr-3 font-medium">Kênh</th>
                                        <th className="py-1.5 px-2 font-medium">Tổng</th>
                                        <th className="py-1.5 px-2 font-medium">Thành công</th>
                                        <th className="py-1.5 px-2 font-medium">Lỗi</th>
                                        <th className="py-1.5 px-2 font-medium">Tỉ lệ</th>
                                        <th className="py-1.5 pl-2 text-right font-medium">TB thời gian</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {channelStats.map((row) => (
                                        <tr key={row.channel} className="border-b last:border-b-0" style={{ borderColor: theme.node.stroke }}>
                                            <td className="py-1.5 pr-3 font-medium">{row.channel}</td>
                                            <td className="py-1.5 px-2">{row.total}</td>
                                            <td className="py-1.5 px-2 text-emerald-600 dark:text-emerald-400">{row.ok}</td>
                                            <td className="py-1.5 px-2 text-rose-600 dark:text-rose-400">{row.error}</td>
                                            <td className="py-1.5 px-2">{Math.round((row.ok / row.total) * 100)}%</td>
                                            <td className="py-1.5 pl-2 text-right">{formatDuration(row.totalDurationMs / row.total)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="text-xs" style={{ color: theme.node.muted }}>Chưa có dữ liệu gọi API.</div>
                    )}
                </section>

                {/* Filterable call log */}
                <section className="rounded-xl border p-3.5" style={{ borderColor: theme.node.stroke }}>
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-semibold">Nhật ký gọi API ({filteredCalls.length}/{calls.length})</div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Select
                                size="small"
                                value={kindFilter}
                                onChange={setKindFilter}
                                style={{ width: 120 }}
                                options={[
                                    { value: "all", label: "Mọi loại" },
                                    { value: "image", label: "Ảnh" },
                                    { value: "video", label: "Video" },
                                    { value: "audio", label: "Âm thanh" },
                                    { value: "text", label: "Văn bản" },
                                ]}
                            />
                            <Select
                                size="small"
                                value={statusFilter}
                                onChange={setStatusFilter}
                                style={{ width: 125 }}
                                options={[
                                    { value: "all", label: "Mọi trạng thái" },
                                    { value: "ok", label: "Thành công" },
                                    { value: "error", label: "Lỗi" },
                                ]}
                            />
                            <Popconfirm title="Xóa toàn bộ nhật ký thống kê API?" okText="Xóa" cancelText="Hủy" onConfirm={clearCalls}>
                                <Button size="small" danger icon={<Trash2 className="size-3.5" />} disabled={!calls.length}>
                                    Xóa lịch sử
                                </Button>
                            </Popconfirm>
                        </div>
                    </div>
                    {filteredCalls.length ? (
                        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                            {filteredCalls.slice(0, 120).map((call) => (
                                <div key={call.id} className="rounded-lg border px-2.5 py-2 text-xs" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-1.5">
                                            <Tag color={KIND_COLORS[call.kind]} className="!mr-0">{KIND_LABELS[call.kind]}</Tag>
                                            <span className="font-medium">{call.channel}</span>
                                            <span className="truncate font-mono opacity-75">{call.model}</span>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2">
                                            <Tag color={call.ok ? "green" : "red"} className="!mr-0">{call.ok ? "OK" : "Lỗi"}</Tag>
                                            <span className="font-mono opacity-75">{formatDuration(call.durationMs)}</span>
                                            <span className="opacity-60">{dayjs(call.at).format("HH:mm:ss DD/MM")}</span>
                                        </div>
                                    </div>
                                    {call.error && (
                                        <div className="mt-1 break-words text-[11px] text-rose-600 dark:text-rose-400">
                                            {call.error}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có bản ghi phù hợp" />
                    )}
                </section>
            </div>
        </Modal>
    );
}
