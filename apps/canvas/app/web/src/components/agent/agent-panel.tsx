import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { motion } from "motion/react";
import { PanelRightClose, Sparkles, Terminal } from "lucide-react";
import { useTranslation } from "react-i18next";

import { CanvasChannelAgentPanel } from "./canvas-channel-agent-panel";
import { LocalAgentPanel } from "./local-agent-panel";
import { canvasThemes } from "@/lib/canvas-theme";
import { CANVAS_AGENT_PANEL_MOTION_MS, useAgentStore } from "@/stores/use-agent-store";
import { useConfigStore } from "@/stores/use-config-store";
import { useThemeStore } from "@/stores/use-theme-store";

const PANEL_MOTION_SECONDS = CANVAS_AGENT_PANEL_MOTION_MS / 1000;
const PANEL_MODE_STORAGE_KEY = "canvas-agent-panel-mode";
type AgentPanelMode = "channel" | "codex";

function hasConfiguredTextModel() {
    return useConfigStore.getState().config.channels.some(
        (ch) =>
            ch.apiFormat === "openai" &&
            Boolean(ch.baseUrl.trim()) &&
            Boolean(ch.apiKey.trim()) &&
            ch.models.some((m) => m.capability === "text"),
    );
}

export function AgentPanel() {
    const { t } = useTranslation();
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const width = useAgentStore((state) => state.width);
    const agentConnected = useAgentStore((state) => state.connected);
    const agentEnabled = useAgentStore((state) => state.enabled);
    const [resizing, setResizing] = useState(false);
    const [mode, setMode] = useState<AgentPanelMode>(() => {
        try {
            const saved = localStorage.getItem(PANEL_MODE_STORAGE_KEY);
            if (saved === "channel" && hasConfiguredTextModel()) return "channel";
            if (saved === "codex") return "codex";
        } catch {
            // ignore storage errors
        }
        return "codex";
    });
    const handleModeChange = (nextMode: AgentPanelMode) => {
        setMode(nextMode);
        try {
            localStorage.setItem(PANEL_MODE_STORAGE_KEY, nextMode);
        } catch {
            // ignore storage errors
        }
    };
    const codexStatusColor = agentConnected ? "#16a34a" : agentEnabled ? "#d97706" : theme.node.muted;
    const panelMounted = useAgentStore((state) => state.panelMounted);
    const panelOpen = useAgentStore((state) => state.panelOpen);
    const panelClosing = useAgentStore((state) => state.panelClosing);
    const setAgentState = useAgentStore((state) => state.setAgentState);
    const closePanel = useAgentStore((state) => state.closePanel);
    const startResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = width;
        let nextWidth = startWidth;
        const onMove = (moveEvent: PointerEvent) => {
            nextWidth = Math.min(760, Math.max(360, startWidth + startX - moveEvent.clientX));
            setAgentState({ width: nextWidth });
        };
        const onUp = () => {
            localStorage.setItem("canvas-agent-panel-width", String(nextWidth));
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            setResizing(false);
        };
        setResizing(true);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
    };

    if (!panelMounted) return null;

    return (
        <motion.div
            className="relative z-[70] flex h-full shrink-0"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: panelOpen ? width + 1 : 0, opacity: panelOpen ? 1 : 0 }}
            transition={{ duration: resizing ? 0 : PANEL_MOTION_SECONDS, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: "clip", pointerEvents: panelOpen && !panelClosing ? undefined : "none" }}
        >
            <motion.aside
                className="relative flex h-full shrink-0 flex-col border-l"
                data-canvas-shortcuts-ignore
                initial={{ x: 48 }}
                animate={{ x: panelClosing ? 28 : 0 }}
                transition={{ duration: resizing ? 0 : PANEL_MOTION_SECONDS, ease: [0.22, 1, 0.36, 1] }}
                style={{ width, background: theme.node.panel, borderColor: theme.node.stroke, color: theme.node.text }}
            >
                <button type="button" className="absolute inset-y-0 left-0 z-40 w-4 -translate-x-1/2 cursor-col-resize" onPointerDown={startResize} aria-label={t("agent.panel.resize")} />
                <div className="flex items-center justify-between gap-2 border-b px-3 py-2" style={{ borderColor: theme.node.stroke }}>
                    <div className="flex items-center gap-1 rounded-xl p-0.5" style={{ background: theme.toolbar.panel }}>
                        <button
                            type="button"
                            onClick={() => handleModeChange("channel")}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition"
                            style={{
                                background: mode === "channel" ? theme.toolbar.activeBg : "transparent",
                                color: mode === "channel" ? theme.node.text : theme.node.muted,
                            }}
                        >
                            <Sparkles className="size-3.5" />
                            <span>Trợ lý Kênh AI</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleModeChange("codex")}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition"
                            style={{
                                background: mode === "codex" ? theme.toolbar.activeBg : "transparent",
                                color: mode === "codex" ? theme.node.text : theme.node.muted,
                            }}
                        >
                            <Terminal className="size-3.5" />
                            <span>Codex / MCP</span>
                            <span
                                className="size-2 shrink-0 rounded-full"
                                style={{ background: codexStatusColor, opacity: agentConnected || agentEnabled ? 1 : 0.45 }}
                            />
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={closePanel}
                        className="grid size-7 place-items-center rounded-lg transition hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: theme.node.muted }}
                        aria-label={t("agent.panel.close", { defaultValue: "Đóng" })}
                    >
                        <PanelRightClose className="size-4" />
                    </button>
                </div>
                <div className={mode === "channel" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
                    <CanvasChannelAgentPanel onSwitchToCodex={() => handleModeChange("codex")} />
                </div>
                <div className={mode === "codex" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
                    <LocalAgentPanel embedded autoConnect />
                </div>
            </motion.aside>
        </motion.div>
    );
}
