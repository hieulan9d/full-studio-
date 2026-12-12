import { useSyncExternalStore } from "react";
import type { Attachment, DeskAction, Scene } from "../../../lib/desk-messages";
import type { CharacterBodyType, DirectorObject, DirectorProject, GeometryPrimitiveType, MotionPath } from "../schema/directorProject";
import type { ViewportAspectRatio } from "../schema/viewportAspectRatio";
import { VIEWPORT_ASPECT_RATIO_OPTIONS } from "../schema/viewportAspectRatio";
import { useDirectorStore, type DirectorStore } from "../store/directorStore";
import { useMotionClock, stopMotion } from "../store/motionPlayback";
import { sceneAtTime, motionDuration } from "../schema/motion";
import { finishRecording, startRecording } from "./recording";
import { getSceneSummary } from "../schema/cameraLayouts";
import { readPanoramaFile } from "../loaders/panoramaImport";
import { generateUuid } from "../utils/uuid";
import { requestViewportCapture } from "./captureBridge";
import { MANNEQUIN_POSE_PRESETS } from "../presets/mannequinPosePresets";

let port: MessagePort;
let ready = false;
let sequence = 0;
const pending = new Map<number, { resolve(value: unknown): void; reject(): void }>();
const resources = new Map<string, Attachment>();
const sent = new Set<string>();
const released = new Set<(url: string) => void>();
let held = false;
let dirty = false;
let status = "";
const listeners = new Set<() => void>();

export function notify(text: string) {
    status = text;
    for (const listener of listeners) listener();
}
export function useStatus() {
    return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => status);
}
function request<T>(action: DeskAction): Promise<T> {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
        pending.set(id, { resolve: value => resolve(value as T), reject });
        port.postMessage({ id, ...action });
    });
}
export function onFileReleased(listener: (url: string) => void) {
    released.add(listener);
}
function release(url: string) {
    resources.delete(url);
    URL.revokeObjectURL(url);
    for (const listener of released) listener(url);
}
function attach(item: Attachment) {
    const url = URL.createObjectURL(item.file);
    resources.set(url, item);
    return url;
}
function projectUrls(project: DirectorProject) {
    return [
        ...project.assets.map(asset => asset.url),
        ...project.cameras.flatMap(camera => [camera.lastCaptureUrl, ...(camera.captures ?? []).map(shot => shot.dataUrl)]),
    ].filter((url): url is string => Boolean(url));
}
function referencedUrls(state: DirectorStore) {
    return new Set([state.project, ...state.undoStack.map(item => item.project), ...(state.undoBatchSnapshot ? [state.undoBatchSnapshot.project] : [])].flatMap(projectUrls));
}
function decodeDataUrlToBlob(dataUrl: string): Blob {
    const commaIndex = dataUrl.indexOf(",");
    if (commaIndex === -1) {
        throw new Error("INVALID_DATA_URL");
    }
    const header = dataUrl.slice(5, commaIndex);
    const body = dataUrl.slice(commaIndex + 1);
    const parts = header.split(";").map(part => part.trim()).filter(Boolean);
    const isBase64 = parts.some(part => part.toLowerCase() === "base64");
    const mime = parts.find(part => part.includes("/"))?.toLowerCase() || "application/octet-stream";
    if (isBase64) {
        const binary = atob(body);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
}
export async function keepFile(input: Blob | string) {
    const file = typeof input === "string"
        ? input.startsWith("data:")
            ? decodeDataUrlToBlob(input)
            : await (await fetch(input)).blob()
        : input;
    return attach({ key: generateUuid(), file });
}
function mapUrls(project: DirectorProject, map: (value: string) => string): DirectorProject {
    return { ...project, assets: project.assets.map(asset => ({ ...asset, url: map(asset.url) })),
        cameras: project.cameras.map(camera => ({ ...camera,
            lastCaptureUrl: camera.lastCaptureUrl && map(camera.lastCaptureUrl),
            captures: camera.captures?.map(shot => ({ ...shot, dataUrl: map(shot.dataUrl) })),
        })),
    };
}
function restoreProject(project: DirectorProject, urls: Map<string, string>) {
    const lost: string[] = [];
    const assets: DirectorProject["assets"] = [];
    for (const asset of project.assets) {
        const url = urls.get(asset.url);
        if (url) assets.push({ ...asset, url });
        else lost.push(asset.name ?? asset.fileName);
    }
    const kept = new Set(assets.map(asset => asset.id));
    const objects = project.objects.filter(object => !object.assetRefId || kept.has(object.assetRefId));
    const removed = new Set(project.objects.filter(object => !objects.includes(object)).map(object => object.id));
    let shots = 0;
    const cameras = project.cameras.map(camera => ({
        ...camera,
        ...(camera.targetObjectId && removed.has(camera.targetObjectId) ? { targetMode: "manual" as const, targetObjectId: null } : {}),
        lastCaptureUrl: camera.lastCaptureUrl ? urls.get(camera.lastCaptureUrl) ?? null : camera.lastCaptureUrl,
        captures: camera.captures?.flatMap(shot => {
            const url = urls.get(shot.dataUrl);
            if (!url) shots++;
            return url ? [{ ...shot, dataUrl: url }] : [];
        }),
    }));
    if (shots) lost.push(`${shots} ảnh chụp`);
    return { lost, project: { ...project, assets, objects, cameras, panoramaAssetId: project.panoramaAssetId && kept.has(project.panoramaAssetId) ? project.panoramaAssetId : null } };
}

async function save() {
    const used = new Map<string, Attachment>();
    const project = mapUrls(useDirectorStore.getState().project, url => {
        const item = resources.get(url)!;
        used.set(item.key, item);
        return item.key;
    });
    const added = [...used.values()].filter(item => !sent.has(item.key));
    await request({ action: "save", scene: { project, keys: [...used.keys()] }, added });
    for (const item of added) sent.add(item.key);
    notify("Đã lưu");
}
export function holdAutosave(value: boolean) {
    held = value;
    if (!held && dirty) autosave();
}
function autosave() {
    dirty = held;
    if (!held) void retrySave();
}
export async function retrySave() {
    try { await save(); return true; }
    catch { notify("Chưa lưu được cảnh, hãy bấm Lưu để thử lại."); return false; }
}
export async function saveAndClose() {
    try { await finishRecording(); }
    catch { notify("Video chưa được thêm vào canvas, hãy thử lại hoặc hủy bản quay."); return; }
    if (ready && !await retrySave()) return;
    await request({ action: "close" });
    for (const url of [...resources.keys()]) release(url);
}
export async function sendCaptures(captures: { dataUrl: string; fileName: string }[]) {
    try {
        await request({ action: "captures", items: captures.map(shot => ({ file: resources.get(shot.dataUrl)!.file, name: shot.fileName })) });
        notify(`Đã thêm ${captures.length} ảnh góc máy vào canvas`);
    } catch { notify("Chưa thêm được ảnh, vui lòng thử lại."); }
}
export async function sendRecording(file: Blob, skipExtractFrames = false) {
    const extension = file.type.includes("mp4") ? "mp4" : "webm";
    await request({ action: "recording", file, name: `ban-dao-dien-3d.${extension}`, skipExtractFrames });
    notify("Đã thêm video quay vào canvas");
}

export async function addCapturedShots(cameraId: string | null | undefined, results: { label: string; dataUrl: string }[]) {
    const urls = await Promise.all(results.map(result => keepFile(result.dataUrl)));
    useDirectorStore.getState().addCameraCaptures(cameraId, urls);
    await sendCaptures(results.map((result, index) => ({ dataUrl: urls[index], fileName: `${result.label}.png` })));
}

export async function importBackground() {
    let image: { file?: Blob; bytes?: ArrayBuffer; mimeType?: string; name: string };
    try { image = await request({ action: "background" }); }
    catch { notify("Không tìm thấy ảnh đầu vào. Hãy nối một node ảnh vào Bàn đạo diễn 3D trước."); return; }
    try {
        const sourceBlob = image.bytes
            ? new Blob([image.bytes], { type: image.mimeType || image.file?.type || "image/png" })
            : image.file!;
        if (!sourceBlob) {
            throw new Error("EMPTY_BACKGROUND_IMAGE");
        }
        const rawMime = (sourceBlob.type || image.mimeType || "").split(";")[0].trim().toLowerCase();
        const mimeToExt: Record<string, string> = {
            "image/jpeg": "jpg",
            "image/jpg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
            "image/avif": "avif",
            "image/gif": "gif",
            "image/bmp": "bmp",
        };
        const ext = mimeToExt[rawMime] ?? "png";
        const mime = rawMime.startsWith("image/") ? rawMime : "image/png";
        const cleanName = (image.name || "background").replace(/\.(jpe?g|png|webp|avif|gif|bmp|svg)$/i, "").trim() || "background";
        const result = await readPanoramaFile(new File([sourceBlob], `${cleanName}.${ext}`, { type: mime }));
        useDirectorStore.getState().addImportedAsset({ kind: "panorama", ...result, name: image.name });
    } catch (err) {
        console.error("[director-desk] importBackground failed:", err);
        notify("Không thể sử dụng ảnh nền, vui lòng chọn ảnh JPG, PNG hoặc WEBP khác.");
    }
}
const VALID_BODY_TYPES = new Set<CharacterBodyType>([
    "mannequin",
    "female",
    "broad",
    "muscular",
    "slim",
    "teen",
    "child",
    "chibi",
]);
const VALID_GEOMETRY_TYPES = new Set<GeometryPrimitiveType>([
    "box",
    "sphere",
    "cylinder",
    "torus",
    "cone",
    "pyramid",
]);
const VALID_ASPECT_RATIOS = new Set<string>(VIEWPORT_ASPECT_RATIO_OPTIONS.map(option => option.id));
const AUTO_CHARACTER_COLORS = ["#4F8EF7", "#E0524D", "#E91E63", "#F2A900", "#9C4DCC", "#12B886", "#00B8D9", "#FF7A45"];

type AutoStageMotionPathInput = {
    duration?: number;
    offsets?: unknown[];
};

type AutoStageCharacterInput = {
    id?: string;
    name?: string;
    bodyType?: string;
    color?: string;
    position?: number[] | string;
    rotation?: number[] | string;
    scale?: number[] | string;
    transform?: {
        position?: number[] | string;
        rotation?: number[] | string;
        scale?: number[] | string;
    };
    posePresetId?: string;
    pose?: string;
    controls?: Record<string, number>;
    motionPath?: AutoStageMotionPathInput;
};

type AutoStagePropInput = {
    id?: string;
    name?: string;
    geometryType?: string;
    color?: string;
    position?: number[] | string;
    rotation?: number[] | string;
    scale?: number[] | string;
    transform?: {
        position?: number[] | string;
        rotation?: number[] | string;
        scale?: number[] | string;
    };
    motionPath?: AutoStageMotionPathInput;
};

type AutoStageCameraInput = {
    id?: string;
    name?: string;
    position?: number[] | string;
    target?: number[] | string;
    fov?: number;
    targetObjectId?: string | null;
    time?: number;
    characterPoses?: Record<string, string>;
};

type AutoStageConfig = {
    aspectRatio?: string;
    useUpstreamBackground?: boolean;
    emitCaptures?: boolean;
    recordMotion?: boolean;
    characters?: AutoStageCharacterInput[];
    props?: AutoStagePropInput[];
    cameras?: AutoStageCameraInput[];
};

function waitMs(ms: number): Promise<void> {
    return new Promise(resolve => window.setTimeout(resolve, ms));
}

function waitAnimationFrames(count: number): Promise<void> {
    return new Promise(resolve => {
        let remaining = Math.max(1, count);
        const step = () => {
            remaining -= 1;
            if (remaining <= 0) resolve();
            else window.requestAnimationFrame(step);
        };
        window.requestAnimationFrame(step);
    });
}

function parseVec3(input: unknown): [number, number, number] | null {
    if (typeof input === "string") {
        const parts = input.trim().split(/[\s,]+/).filter(Boolean);
        if (parts.length >= 3) {
            const x = Number(parts[0]);
            const y = Number(parts[1]);
            const z = Number(parts[2]);
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
                return [x, y, z];
            }
        }
        return null;
    }
    if (Array.isArray(input) && input.length >= 3) {
        const x = Number(input[0]);
        const y = Number(input[1]);
        const z = Number(input[2]);
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
            return [x, y, z];
        }
    }
    return null;
}

function toVec3(input: unknown, fallback: [number, number, number]): [number, number, number] {
    return parseVec3(input) ?? fallback;
}

function normalizeMotionPath(input?: AutoStageMotionPathInput | null): MotionPath | undefined {
    if (!input || typeof input !== "object" || !Array.isArray(input.offsets)) {
        return undefined;
    }
    const offsets: [number, number, number][] = [];
    for (const point of input.offsets) {
        const parsed = parseVec3(point);
        if (parsed) offsets.push(parsed);
    }
    if (offsets.length < 2) {
        return undefined;
    }
    const first = offsets[0];
    if (first[0] !== 0 || first[1] !== 0 || first[2] !== 0) {
        offsets.unshift([0, 0, 0]);
    }
    const rawDuration = Number(input.duration);
    const duration = Math.max(0.5, Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 5);
    return { duration, offsets };
}

async function captureViewportWithRetry(cameraId: string) {
    for (let attempt = 0; attempt < 20; attempt++) {
        try {
            return await requestViewportCapture({ preset: "current", source: "camera-panel", cameraId });
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (!msg.includes("not registered") || attempt === 19) throw err;
            await waitMs(150);
        }
    }
    return [];
}

async function runAutoStageCapture(sceneId: string, config: AutoStageConfig): Promise<{ captured: number; recorded: boolean }> {
    holdAutosave(true);
    try {
        const initialState = useDirectorStore.getState();
        const requestedRatio = typeof config.aspectRatio === "string" && VALID_ASPECT_RATIOS.has(config.aspectRatio)
            ? (config.aspectRatio as ViewportAspectRatio)
            : "16:9";
        if (typeof initialState.setViewportAspectRatio === "function") {
            initialState.setViewportAspectRatio(requestedRatio);
        }

        if (config.useUpstreamBackground !== false) {
            try {
                await importBackground();
            } catch {
                // Bỏ qua nếu chưa nối ảnh nền đầu vào
            }
            await waitMs(800);
            await waitAnimationFrames(3);
        }

        if (Array.isArray(config.characters) && config.characters.length > 0) {
            const state = useDirectorStore.getState();
            const nonCharacters = state.project.objects.filter(obj => obj.kind !== "character");
            const nextCharacters: DirectorObject[] = config.characters.map((item, index) => {
                const rawBodyType = typeof item?.bodyType === "string" ? item.bodyType : "";
                const bodyType: CharacterBodyType = VALID_BODY_TYPES.has(rawBodyType as CharacterBodyType)
                    ? (rawBodyType as CharacterBodyType)
                    : "mannequin";
                const poseId = typeof item?.posePresetId === "string"
                    ? item.posePresetId
                    : typeof item?.pose === "string"
                        ? item.pose
                        : "stand";
                const preset = MANNEQUIN_POSE_PRESETS.find(p => p.id === poseId) ?? MANNEQUIN_POSE_PRESETS[0];
                const extraControls = item?.controls && typeof item.controls === "object" ? item.controls : {};
                const position = toVec3(item?.transform?.position ?? item?.position, [index * 1.2, 0, 0]);
                const rotation = toVec3(item?.transform?.rotation ?? item?.rotation, [0, 0, 0]);
                const scale = toVec3(item?.transform?.scale ?? item?.scale, [1, 1, 1]);
                const motionPath = normalizeMotionPath(item?.motionPath);
                return {
                    id: typeof item?.id === "string" && item.id.trim() ? item.id.trim() : `char_ai_${index + 1}`,
                    name: typeof item?.name === "string" && item.name.trim() ? item.name.trim() : `Nhân vật ${index + 1}`,
                    kind: "character",
                    visible: true,
                    locked: false,
                    bodyType,
                    color: typeof item?.color === "string" && item.color.trim()
                        ? item.color.trim()
                        : AUTO_CHARACTER_COLORS[index % AUTO_CHARACTER_COLORS.length],
                    transform: { position, rotation, scale },
                    characterRig: {
                        rigType: "ue4-mannequin",
                        posePresetId: preset?.id ?? "stand",
                        controls: { ...(preset?.controls ?? {}), ...extraControls },
                    },
                    ...(motionPath ? { motionPath } : {}),
                };
            });
            state.replaceProject({
                ...state.project,
                objects: [...nonCharacters, ...nextCharacters],
            });
        }

        if (Array.isArray(config.props)) {
            const state = useDirectorStore.getState();
            const keptObjects = state.project.objects.filter(obj => !(obj.kind === "prop" && !obj.assetRefId));
            const nextProps: DirectorObject[] = config.props.map((item, index) => {
                const rawGeometry = typeof item?.geometryType === "string" ? item.geometryType : "";
                const geometryType: GeometryPrimitiveType = VALID_GEOMETRY_TYPES.has(rawGeometry as GeometryPrimitiveType)
                    ? (rawGeometry as GeometryPrimitiveType)
                    : "box";
                const position = toVec3(item?.transform?.position ?? item?.position, [0, 0.5, 0]);
                const rotation = toVec3(item?.transform?.rotation ?? item?.rotation, [0, 0, 0]);
                const scale = toVec3(item?.transform?.scale ?? item?.scale, [1, 1, 1]);
                const motionPath = normalizeMotionPath(item?.motionPath);
                return {
                    id: typeof item?.id === "string" && item.id.trim() ? item.id.trim() : `prop_ai_${index + 1}`,
                    name: typeof item?.name === "string" && item.name.trim() ? item.name.trim() : `Đạo cụ ${index + 1}`,
                    kind: "prop",
                    visible: true,
                    locked: false,
                    geometryType,
                    color: typeof item?.color === "string" && item.color.trim() ? item.color.trim() : "#9AA6B8",
                    transform: { position, rotation, scale },
                    ...(motionPath ? { motionPath } : {}),
                };
            });
            state.replaceProject({
                ...state.project,
                objects: [...keptObjects, ...nextProps],
            });
        }

        if (Array.isArray(config.cameras) && config.cameras.length > 0) {
            const state = useDirectorStore.getState();
            const nonCameraObjects = state.project.objects.filter(obj => obj.kind !== "camera");
            const validTargetIds = new Set(
                nonCameraObjects
                    .filter(obj => obj.kind === "character" || obj.kind === "prop" || obj.kind === "scene")
                    .map(obj => obj.id),
            );
            state.replaceProject({
                ...state.project,
                objects: nonCameraObjects,
                cameras: [],
                activeCameraId: null,
            });
            const shots = config.cameras.map((cam, index) => {
                const rawFov = Number(cam?.fov);
                const fov = Number.isFinite(rawFov) ? Math.min(120, Math.max(10, rawFov)) : 50;
                const targetObjectId = typeof cam?.targetObjectId === "string" && validTargetIds.has(cam.targetObjectId)
                    ? cam.targetObjectId
                    : null;
                return {
                    name: typeof cam?.name === "string" && cam.name.trim() ? cam.name.trim() : `Góc máy ${index + 1}`,
                    position: toVec3(cam?.position, [0, 1.8, 5]),
                    target: toVec3(cam?.target, [0, 1.2, 0]),
                    fov,
                    targetObjectId,
                };
            });
            useDirectorStore.getState().applyCameraLayout({ sceneId, shots });
        }

        const afterLayout = useDirectorStore.getState();
        afterLayout.setViewMode("camera");
        const baseProject = useDirectorStore.getState().project;
        const cameras = baseProject.cameras;
        const shouldEmitCaptures = config.emitCaptures !== false;
        let objectsMutated = false;
        let count = 0;

        for (let index = 0; index < cameras.length; index++) {
            const cam = cameras[index];
            const camInput = config.cameras?.[index];
            const hasTime = typeof camInput?.time === "number" && Number.isFinite(camInput.time) && camInput.time >= 0;
            const characterPoses = camInput?.characterPoses && typeof camInput.characterPoses === "object"
                ? camInput.characterPoses
                : null;
            const hasCharacterPoses = Boolean(characterPoses && Object.keys(characterPoses).length > 0);

            if (hasTime) {
                if (hasCharacterPoses && characterPoses) {
                    const posed = sceneAtTime(baseProject, camInput.time!);
                    const posedById = new Map(posed.objects.map(obj => [obj.id, obj]));
                    const currentProject = useDirectorStore.getState().project;
                    const posedObjects: DirectorObject[] = baseProject.objects.map(obj => {
                        const sampled = posedById.get(obj.id);
                        const nextTransform = sampled
                            ? {
                                ...obj.transform,
                                position: sampled.transform.position,
                                rotation: sampled.transform.rotation,
                            }
                            : obj.transform;
                        const requestedPose = characterPoses[obj.id];
                        if (obj.kind === "character" && typeof requestedPose === "string" && requestedPose.trim()) {
                            const preset = MANNEQUIN_POSE_PRESETS.find(p => p.id === requestedPose.trim());
                            if (preset) {
                                return {
                                    ...obj,
                                    transform: nextTransform,
                                    characterRig: {
                                        rigType: obj.characterRig?.rigType ?? "ue4-mannequin",
                                        posePresetId: preset.id,
                                        controls: { ...preset.controls },
                                    },
                                };
                            }
                        }
                        return {
                            ...obj,
                            transform: nextTransform,
                        };
                    });
                    useDirectorStore.getState().replaceProject({
                        ...currentProject,
                        objects: posedObjects,
                    });
                    objectsMutated = true;
                    useMotionClock.setState({ time: null });
                } else {
                    if (objectsMutated) {
                        const currentProject = useDirectorStore.getState().project;
                        useDirectorStore.getState().replaceProject({
                            ...currentProject,
                            objects: baseProject.objects,
                        });
                        objectsMutated = false;
                    }
                    useMotionClock.setState({ time: camInput.time! });
                }
            } else {
                if (objectsMutated) {
                    const currentProject = useDirectorStore.getState().project;
                    useDirectorStore.getState().replaceProject({
                        ...currentProject,
                        objects: baseProject.objects,
                    });
                    objectsMutated = false;
                }
                useMotionClock.setState({ time: null });
            }

            useDirectorStore.getState().setActiveCamera(cam.id);
            await waitAnimationFrames(4);
            await waitMs(160);
            const shots = await captureViewportWithRetry(cam.id);
            if (shots.length > 0 && shots[0]?.dataUrl) {
                if (shouldEmitCaptures) {
                    await addCapturedShots(cam.id, [{ label: cam.name, dataUrl: shots[0].dataUrl }]);
                } else {
                    const url = await keepFile(shots[0].dataUrl);
                    useDirectorStore.getState().addCameraCaptures(cam.id, [url]);
                }
                count += 1;
            }
        }

        if (objectsMutated) {
            const latestProject = useDirectorStore.getState().project;
            useDirectorStore.getState().replaceProject({
                ...latestProject,
                objects: baseProject.objects,
            });
            objectsMutated = false;
        }
        stopMotion();

        let recorded = false;
        if (config.recordMotion === true && shouldEmitCaptures) {
            try {
                const state = useDirectorStore.getState();
                const dur = motionDuration(state.project.objects);
                const canvas = document.querySelector("canvas");
                if (dur > 0 && canvas instanceof HTMLCanvasElement) {
                    const firstCam = state.project.cameras[0];
                    if (firstCam) {
                        state.setActiveCamera(firstCam.id);
                    }
                    if (state.viewMode !== "camera") {
                        state.setViewMode("camera");
                    }
                    await waitAnimationFrames(3);
                    await waitMs(100);
                    startRecording(canvas, null, (file) => sendRecording(file, true), dur);
                    await waitMs(Math.round(dur * 1000) + 400);
                    await finishRecording();
                    recorded = true;
                }
            } catch (err) {
                console.error("[director-desk] auto recordMotion failed:", err);
                stopMotion();
            }
        }

        await retrySave();
        return { captured: count, recorded };
    } finally {
        stopMotion();
        dirty = false;
        held = false;
    }
}

export async function openSession(channel: MessagePort) {
    port = channel;
    let sceneId: string;
    ready = false;
    channel.onmessage = async ({ data }) => {
        if (data.theme) {
            const root = document.documentElement;
            root.dataset.theme = data.theme;
            const palette = { bg: "background", surface: "surface", "surface-hover": "surface", panel: "panel", field: "surface", border: "border", text: "text", "text-muted": "muted", accent: "accent" };
            const pixel = document.createElement("canvas").getContext("2d");
            for (const [token, field] of Object.entries(palette)) {
                if (data.colors && pixel) {
                    pixel.fillStyle = data.colors[field];
                    pixel.fillRect(0, 0, 1, 1);
                    root.style.setProperty("--" + token + "-rgb", Array.from(pixel.getImageData(0, 0, 1, 1).data.slice(0, 3)).join(" "));
                } else root.style.removeProperty("--" + token + "-rgb");
            }
            return;
        }
        if (data.requestId) {
            try {
                if (!ready || data.sceneId !== sceneId) throw new Error("SCENE_CLOSED");
                const state = useDirectorStore.getState();
                let value: unknown;
                if (data.action === "summary") value = getSceneSummary(state.project, state.selectedObjectIds, sceneId);
                else if (data.action === "apply-layout" && data.result.sceneId === sceneId) state.applyCameraLayout(data.result);
                else if (data.action === "auto-stage-capture") value = await runAutoStageCapture(sceneId, (data.config || {}) as AutoStageConfig);
                else throw new Error("LAYOUT_REQUEST_INVALID");
                port.postMessage({ requestId: data.requestId, sceneId, ok: true, value });
            } catch (error) {
                console.error("[plugins] director-desk layout message", data.action, error);
                port.postMessage({
                    requestId: data.requestId,
                    sceneId,
                    ok: false,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
            return;
        }
        const waiter = pending.get(data.id);
        pending.delete(data.id);
        if (data.ok) waiter?.resolve(data.value);
        else waiter?.reject();
    };
    const saved = await request<{ scene: Scene | null; files: Attachment[]; sceneId: string }>({ action: "load" });
    sceneId = saved.sceneId;
    if (saved.scene) {
        const urls = new Map(saved.files.map(item => [item.key, attach(item)]));
        for (const item of saved.files) sent.add(item.key);
        const { project, lost } = restoreProject(saved.scene.project, urls);
        useDirectorStore.getState().replaceProject(project);
        if (lost.length) notify(`Các tài nguyên sau bị thiếu và đã được gỡ khỏi cảnh: ${lost.join(", ")}`);
    }
    useDirectorStore.subscribe((state, before) => {
        if (before.project === state.project) return;
        autosave();
        const kept = referencedUrls(state);
        for (const url of referencedUrls(before)) if (!kept.has(url)) release(url);
    });
    ready = true;
    port.postMessage({ ready: true, sceneId });
}
