import { App, Button, Input, InputNumber, Tag } from "antd";
import { Gauge, LogIn, Plus, RefreshCw, Trash2, UserCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

type UsagePart = { used: number; resetAt: number | null; resetText: string } | null;
type GeminiState = { maxParallel: number; accounts: { id: string; name: string; email: string; loggedIn: boolean | null; active: boolean; limitedToday?: boolean; restUntil?: number | null; usage?: { at: number; current: UsagePart; weekly: UsagePart } | null; busy?: boolean; blocked?: string }[] };
type GeminiApi = {
    accounts: () => Promise<GeminiState>;
    check: () => Promise<GeminiState>;
    usage: () => Promise<GeminiState>;
    add: () => Promise<GeminiState>;
    open: (id: string) => Promise<GeminiState>;
    use: (id: string) => Promise<GeminiState>;
    rename: (id: string, name: string) => Promise<GeminiState>;
    remove: (id: string) => Promise<GeminiState>;
    setMaxParallel: (n: number) => Promise<GeminiState>;
};
const gemini = (window as unknown as { desktop?: { gemini?: GeminiApi } }).desktop?.gemini;

function when(at: number) {
    const d = new Date(at);
    const pad = (n: number) => String(n).padStart(2, "0");
    return { time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}` };
}

/** Chỉ có trong app desktop: thêm tài khoản Gemini web, mỗi tài khoản một profile trình duyệt được giữ lại. */
export function ConfigGeminiAccounts({ active }: { active: boolean }) {
    const { modal, message } = App.useApp();
    const { t } = useTranslation();
    const [state, setState] = useState<GeminiState | null>(null);
    const [busy, setBusy] = useState("");

    const run = useCallback(
        async (key: string, action: () => Promise<GeminiState>) => {
            setBusy(key);
            try {
                setState(await action());
            } catch (reason) {
                void message.error(reason instanceof Error ? reason.message : String(reason), 8);
                // quét lỗi một tài khoản: các tài khoản khác vẫn đã cập nhật
                await gemini?.accounts().then(setState, () => undefined);
            } finally {
                setBusy("");
            }
        },
        [message],
    );

    useEffect(() => {
        if (active && gemini) void run("check", gemini.accounts);
    }, [active, run]);

    if (!gemini) return null;

    return (
        <div className="space-y-3">
            <section className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-stone-200 p-4 dark:border-stone-800">
                <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{t("config.gemini.title")}</div>
                    <div className="mt-1 text-xs text-stone-500">{t("config.gemini.description")}</div>
                </div>
                <div className="flex shrink-0 gap-2">
                    <Button icon={<RefreshCw className="size-4" />} loading={busy === "check"} disabled={!!busy} onClick={() => void run("check", gemini.check)}>
                        {t("config.gemini.check")}
                    </Button>
                    <Button icon={<Gauge className="size-4" />} loading={busy === "usage"} disabled={!!busy} onClick={() => void run("usage", gemini.usage)}>
                        {t("config.gemini.scanUsage")}
                    </Button>
                    <Button type="primary" icon={<Plus className="size-4" />} loading={busy === "add"} disabled={!!busy} onClick={() => void run("add", gemini.add)}>
                        {t("config.gemini.add")}
                    </Button>
                </div>
                <div className="flex w-full flex-wrap items-center gap-3">
                    <span className="text-sm">{t("config.gemini.maxParallel")}</span>
                    <InputNumber
                        min={1}
                        max={10}
                        value={state?.maxParallel ?? 3}
                        onChange={(value) => setState((prev) => (prev ? { ...prev, maxParallel: Number(value) || 1 } : prev))}
                        onBlur={() => state && void run("parallel", () => gemini.setMaxParallel(state.maxParallel))}
                    />
                    <span className="text-xs text-stone-500">{t("config.gemini.maxParallelHint")}</span>
                </div>
            </section>
            {state?.accounts.map((account) => (
                <section key={account.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 p-4 dark:border-stone-800">
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <Input key={account.name} className="max-w-72" defaultValue={account.name} onBlur={(event) => event.target.value.trim() && event.target.value !== account.name && void run("rename", () => gemini.rename(account.id, event.target.value))} />
                            {account.active ? <Tag color="green">{t("config.gemini.active")}</Tag> : null}
                            <Tag color={account.loggedIn ? "blue" : "orange"}>{t(`config.gemini.${account.loggedIn == null ? "unknown" : account.loggedIn ? "loggedIn" : "loggedOut"}`)}</Tag>
                            {account.busy ? <Tag color="blue">{t("config.gemini.busy")}</Tag> : null}
                            {account.limitedToday ? <Tag color="orange">{account.restUntil ? t("config.gemini.restUntil", when(account.restUntil)) : t("config.gemini.limited")}</Tag> : null}
                            {account.blocked ? <Tag color="red">{t("config.gemini.blocked")}</Tag> : null}
                        </div>
                        {(["current", "weekly"] as const).map((key) => {
                            const part = account.usage?.[key];
                            if (!part) return null;
                            const reset = part.resetAt ? t(Date.now() >= part.resetAt ? "config.gemini.resetPassed" : "config.gemini.resetAt", when(part.resetAt)) : part.resetText;
                            return (
                                <div key={key} className="mt-1.5 text-sm tabular-nums">
                                    <span className="font-medium">{t(`config.gemini.${key}Usage`, { used: part.used })}</span>
                                    {reset ? <span className="ml-2 text-xs text-stone-500">{reset}</span> : null}
                                </div>
                            );
                        })}
                        {account.usage ? <div className="text-xs text-stone-400">{t("config.gemini.scannedAt", when(account.usage.at))}</div> : null}
                        {account.email && account.email !== account.name ? <div className="mt-1 text-xs text-stone-500">{account.email}</div> : null}
                        {account.blocked ? <div className="mt-1 text-xs text-red-600">{account.blocked.split("\n")[0]}</div> : null}
                    </div>
                    <div className="flex shrink-0 gap-2">
                        {!account.active ? (
                            <Button icon={<UserCheck className="size-4" />} disabled={!!busy} onClick={() => void run("use", () => gemini.use(account.id))}>
                                {t("config.gemini.use")}
                            </Button>
                        ) : null}
                        <Button icon={<LogIn className="size-4" />} loading={busy === "open-" + account.id} disabled={!!busy} onClick={() => void run("open-" + account.id, () => gemini.open(account.id))}>
                            {t("config.gemini.open")}
                        </Button>
                        <Button danger icon={<Trash2 className="size-4" />} disabled={!!busy} onClick={() => modal.confirm({ title: t("config.gemini.remove"), content: t("config.gemini.confirmRemove"), onOk: () => run("remove", () => gemini.remove(account.id)) })}>
                            {t("config.gemini.remove")}
                        </Button>
                    </div>
                </section>
            ))}
        </div>
    );
}
