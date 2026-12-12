import { create } from "zustand";
import { persist } from "zustand/middleware";
import { nanoid } from "nanoid";

export type ApiCallKind = "image" | "video" | "audio" | "text";

export type ApiCallRecord = {
    id: string;
    at: number;
    kind: ApiCallKind;
    channel: string;
    model: string;
    durationMs: number;
    ok: boolean;
    error?: string;
};

export type NewApiCallRecord = {
    id?: string;
    at?: number;
    kind: ApiCallKind;
    channel: string;
    model: string;
    durationMs: number;
    ok: boolean;
    error?: string;
};

const MAX_API_CALL_RECORDS = 500;
export const API_STATS_STORE_KEY = "infinite-canvas:api_stats_store";

type ApiStatsStore = {
    calls: ApiCallRecord[];
    recordCall: (entry: NewApiCallRecord) => void;
    clearCalls: () => void;
};

export const useApiStatsStore = create<ApiStatsStore>()(
    persist(
        (set) => ({
            calls: [],
            recordCall: (entry) =>
                set((state) => {
                    const next: ApiCallRecord = {
                        id: entry.id || nanoid(10),
                        at: entry.at ?? Date.now(),
                        kind: entry.kind,
                        channel: entry.channel || "default",
                        model: entry.model || "unknown",
                        durationMs: Math.max(0, Math.round(entry.durationMs)),
                        ok: entry.ok,
                        ...(entry.error ? { error: entry.error.slice(0, 400) } : {}),
                    };
                    const merged = [next, ...state.calls];
                    return { calls: merged.length > MAX_API_CALL_RECORDS ? merged.slice(0, MAX_API_CALL_RECORDS) : merged };
                }),
            clearCalls: () => set({ calls: [] }),
        }),
        {
            name: API_STATS_STORE_KEY,
            partialize: (state) => ({ calls: state.calls }),
        },
    ),
);

export function recordApiCall(entry: NewApiCallRecord) {
    try {
        useApiStatsStore.getState().recordCall(entry);
    } catch {
        // Never break API requests because of telemetry storage errors.
    }
}
