import type { RunMetrics } from "../types";

export function newRequestId(): string {
    return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const inflight = new Map<string, Promise<unknown>>();

/** Gộp yêu cầu trùng đang chạy: cùng key thì dùng chung 1 Promise. */
export function runDeduped<T>(key: string, fn: () => Promise<T>): { promise: Promise<T>; deduped: boolean } {
    const existing = inflight.get(key) as Promise<T> | undefined;
    if (existing) return { promise: existing, deduped: true };
    const promise = fn().finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return { promise, deduped: false };
}

/** Đo thời gian 1 lượt chạy. providerWaitMs = hợp các khoảng có lời gọi provider đang chờ. */
export function createMetrics(now: () => number = () => Date.now()) {
    const t0 = now();
    const metrics: RunMetrics = { prepMs: 0, providerWaitMs: 0, totalMs: 0, requests: 0, reused: 0, deduped: 0, retries: 0 };
    let active = 0;
    let spanStart = 0;
    return {
        metrics,
        prepDone() {
            metrics.prepMs = now() - t0;
        },
        firstResult() {
            if (metrics.firstResultMs === undefined) metrics.firstResultMs = now() - t0;
        },
        async timeProvider<T>(fn: () => Promise<T>): Promise<T> {
            metrics.requests++;
            if (active++ === 0) spanStart = now();
            try {
                return await fn();
            } finally {
                if (--active === 0) metrics.providerWaitMs += now() - spanStart;
            }
        },
        finish(): RunMetrics {
            metrics.totalMs = now() - t0;
            return metrics;
        },
    };
}
