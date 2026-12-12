// Stub DOM tối thiểu cho Node: Image, document.createElement("canvas"), FileReader.
// Data URL giả có dạng "data:image/png;base64,TAG-<w>x<h>-..." ; kích thước đọc bằng regex /(\d+)x(\d+)/.
// KHÔNG mô phỏng pixel: chỉ đủ để media.ts / spatial.ts chạy qua mà không gọi DOM thật.

const g = globalThis as any;

export function fakeDataUrl(w: number, h: number, tag = "img", mime = "image/png"): string {
    return `data:${mime};base64,${tag}-${w}x${h}-${Math.random().toString(36).slice(2, 8)}`;
}

function sizeOf(src: string): { w: number; h: number } {
    const m = /(\d+)x(\d+)/.exec(String(src));
    return m ? { w: Number(m[1]), h: Number(m[2]) } : { w: 1280, h: 720 };
}

class FakeImage {
    crossOrigin = "";
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    width = 0;
    height = 0;
    naturalWidth = 0;
    naturalHeight = 0;
    private _src = "";
    get src() {
        return this._src;
    }
    set src(v: string) {
        this._src = v;
        const { w, h } = sizeOf(v);
        this.width = this.naturalWidth = w;
        this.height = this.naturalHeight = h;
        setTimeout(() => this.onload?.(), 0);
    }
}

function noopProxy(): any {
    const fn: any = new Proxy(function () {}, {
        get: (_t, p) => {
            if (p === Symbol.toPrimitive) return () => 0;
            if (p === "measureText") return () => ({ width: 10 });
            return fn;
        },
        set: () => true,
        apply: () => fn,
    });
    return fn;
}

class FakeCanvas {
    width = 300;
    height = 150;
    style: Record<string, string> = {};
    private ctx2d = new Proxy({}, {
        get: (_t, p) => (p === "measureText" ? () => ({ width: 10 }) : p === "canvas" ? this : noopProxy()),
        set: () => true,
    });
    getContext() {
        return this.ctx2d;
    }
    toDataURL(type = "image/png") {
        return fakeDataUrl(this.width, this.height, "canvas", type);
    }
}

g.Image = FakeImage;
g.document = g.document ?? {
    createElement: (tag: string) => (tag === "canvas" ? new FakeCanvas() : { style: {} }),
    body: {},
};
if (typeof g.FileReader === "undefined") {
    g.FileReader = class {
        result = "";
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        readAsDataURL() {
            this.result = fakeDataUrl(1280, 720, "blob");
            setTimeout(() => this.onload?.(), 0);
        }
    };
}
// indexedDB: không dùng trong luồng đo (ảnh luôn có metadata.content). Gọi vào sẽ ném lỗi rõ ràng.
g.indexedDB = g.indexedDB ?? {
    open: () => {
        throw new Error("STUB: indexedDB không có trong môi trường test Node");
    },
};
// fetch: chặn mạng thật.
g.fetch = async (url: string) => {
    throw new Error(`STUB: cấm gọi mạng trong test (${url})`);
};
