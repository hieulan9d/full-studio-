// Khung test tối thiểu (không phụ thuộc thư viện): test(), assert*, run().
type Case = { name: string; fn: () => void | Promise<void> };
const cases: Case[] = [];
export function test(name: string, fn: () => void | Promise<void>) {
    cases.push({ name, fn });
}
export function assert(cond: unknown, msg = "assert failed") {
    if (!cond) throw new Error(msg);
}
export function assertEq<T>(actual: T, expected: T, msg = "") {
    if (actual !== expected) throw new Error(`${msg} expected=${String(expected)} actual=${String(actual)}`.trim());
}
export function assertNear(actual: number, expected: number, tol: number, msg = "") {
    if (Math.abs(actual - expected) > tol) throw new Error(`${msg} expected≈${expected}±${tol} actual=${actual}`.trim());
}
export async function run(label: string): Promise<{ pass: number; fail: number }> {
    if (!cases.length) console.log(`[${label}] file tự chạy (node:assert); kết quả theo mã thoát`);
    let pass = 0;
    let fail = 0;
    for (const c of cases) {
        try {
            await c.fn();
            pass++;
            console.log(`  PASS  ${c.name}`);
        } catch (e) {
            fail++;
            console.log(`  FAIL  ${c.name}\n        ${e instanceof Error ? e.message : String(e)}`);
        }
    }
    if (cases.length) console.log(`[${label}] ${pass} pass, ${fail} fail`);
    return { pass, fail };
}
