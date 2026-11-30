import { App, Button, Input, InputNumber, Tag } from "antd";
import { LogIn, Plus, RefreshCw, Trash2, UserCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

type GeminiState = { maxParallel: number; accounts: { id: string; name: string; email: string; loggedIn: boolean | null; active: boolean; limitedToday?: boolean; busy?: boolean; blocked?: string }[] };
type GeminiApi = {
    accounts: () => Promise<GeminiState>;
    check: () => Promise<GeminiState>;
    add: () => Promise<GeminiState>;
    open: (id: string) => Promise<GeminiState>;
    use: (id: string) => Promise<GeminiState>;
    rename: (id: string, name: string) => Promise<GeminiState>;
    remove: (id: string) => Promise<GeminiState>;
    setMaxParallel: (n: number) => Promise<GeminiState>;
};
const gemini = (window as unknown as { desktop?: { gemini?: GeminiApi } }).desktop?.gemini;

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
                void message.error(reason instanceof Error ? reason.message : String(reason));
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
                            {account.limitedToday ? <Tag color="orange">{t("config.gemini.limited")}</Tag> : null}
                            {account.blocked ? <Tag color="red">{t("config.gemini.blocked")}</Tag> : null}
                        </div>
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
