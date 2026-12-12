import { useCallback, useEffect, useMemo, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasAgentOp, CanvasNodeContext, CanvasNodeData } from "@infinite-canvas/plugin-sdk";
import {
    applyCameraPatches,
    blobToDataUrl,
    buildQuickViewSheet,
    cameraInputKey,
    cameraKeyContext,
    generateParallelCameraViews,
    generateStoryboardSheet,
    getMapAssets,
    loadAllUpstreamImages,
    normalizeImageDataUrl,
    pickFlowImageModel,
    resolveReadyDownstreamRelayVideos,
    sendCameraViewToDirectorDesk,
    spawnFollowOneTakeVideo,
    spawnIngredients15sVideo,
    spawnParallelRelayVideos,
    stitchRelayVideosToOneTakeNode,
} from "./media";
import { cloneCamera, findCamera, newCameraUid, relabelCameras } from "./core/identity";
import { contentIdForDataUrl } from "./core/input-key";
import { newRequestId } from "./core/runner";
import { cameraViewNode, cameraViewStatus, pickCanonicalRef, resolveRoute } from "./core/view-status";
import {
    build2dTo3dUpgradePrompt,
    build3dMapGenerationPrompt,
    CAMERA_COLORS,
    clamp01,
    compassDirectionVi,
    compileRelaySegmentPrompts,
    compileSpatialAxisLockRules,
    createDefaultCameras,
    FOV_OPTIONS,
    mapVectorToYaw,
    normalizeYaw,
    PITCH_OPTIONS,
    SPACE_PRESETS,
    vectorToYaw,
    yawToCanvasRad,
} from "./spatial";
import type {
    AiSetCamera,
    AiSetCanonicalRef,
    AiSetMetadata,
    CameraPitchId,
    CameraViewStatus,
    SpacePresetId,
    UpstreamImageItem,
} from "./types";

type StudioModalProps = {
    ctx: CanvasNodeContext;
    onClose: () => void;
};

type DragMode = { kind: "move" | "yaw"; uid: string } | null;
type DragPreview = { uid: string; x: number; y: number; yaw: number } | null;

const VIEW_BADGE: Record<CameraViewStatus, { icon: string; text: string; color: string }> = {
    ok: { icon: "✓", text: "đạt", color: "#34d399" },
    stale: { icon: "◐", text: "ảnh cũ", color: "#fbbf24" },
    missing: { icon: "○", text: "thiếu ảnh", color: "#94a3b8" },
    error: { icon: "✕", text: "lỗi", color: "#f87171" },
    pending: { icon: "⏳", text: "đang chạy", color: "#93c5fd" },
};

const NO_MAP_MSG = "Chưa có ảnh Bản đồ! Hãy tạo Bản đồ 3D, lấy từ ảnh nối vào hoặc tải ảnh từ máy trước.";
const normZone = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").toLowerCase().trim();
const yawGap = (a: number, b: number) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);
const refLabel = (r: AiSetCanonicalRef) =>
    `${r.zone.trim() || "(chưa đặt khu vực)"} · ${Math.round(r.facingYaw)}° · v${r.version}${r.locked ? " · 🔒" : ""}`;

export function AiSetStudioModal({ ctx, onClose }: StudioModalProps) {
    const meta = (ctx.node.metadata ?? {}) as AiSetMetadata;
    const preset: SpacePresetId = meta.preset && SPACE_PRESETS[meta.preset] ? meta.preset : "interior";
    const presetCfg = SPACE_PRESETS[preset];

    const cameras: AiSetCamera[] = useMemo(
        () => (Array.isArray(meta.cameras) && meta.cameras.length > 0 ? meta.cameras : createDefaultCameras(preset)),
        [meta.cameras, preset],
    );

    const mapDataUrl = typeof meta.mapDataUrl === "string" ? meta.mapDataUrl : "";
    const characterDataUrl = typeof meta.characterDataUrl === "string" ? meta.characterDataUrl : "";
    const characterLabel = typeof meta.characterLabel === "string" ? meta.characterLabel : "Nhân vật tham chiếu";
    const withCharacter = meta.withCharacter !== false;
    const showOneTakeRoute = meta.showOneTakeRoute !== false;
    const emitMapNodeOnGenerate = meta.emitMapNodeOnGenerate !== false;
    const relaySeconds = typeof meta.relaySeconds === "string" && meta.relaySeconds ? meta.relaySeconds : "6";
    const followSeconds = typeof meta.followSeconds === "string" && meta.followSeconds ? meta.followSeconds : "12";
    const canonicalRefs = useMemo(() => (Array.isArray(meta.canonicalRefs) ? meta.canonicalRefs : []), [meta.canonicalRefs]);
    const fixedStructure = typeof meta.fixedStructure === "string" ? meta.fixedStructure : "";
    const quickViewNodeId = meta.quickViewNodeId;

    const [mapPromptDraft, setMapPromptDraft] = useState<string>(meta.mapPrompt ?? "");
    const [upstreamList, setUpstreamList] = useState<UpstreamImageItem[]>([]);
    const [loadingUpstream, setLoadingUpstream] = useState(false);
    const [busyTask, setBusyTask] = useState<string>("");
    const [statusBanner, setStatusBanner] = useState<{ type: "info" | "ok" | "err"; text: string } | null>(null);
    const [dragState, setDragState] = useState<DragMode>(null);
    const [dragPreview, setDragPreview] = useState<DragPreview>(null);
    const [mapAspect, setMapAspect] = useState<number>(16 / 9);
    const [manualSegmentsDirty, setManualSegmentsDirty] = useState(false);
    /** uid → requestId của các góc đang sinh (chỉ ở UI, không lưu metadata để không kẹt "đang chạy" khi tải lại). */
    const [running, setRunning] = useState<Record<string, string>>({});

    const mapBoxRef = useRef<HTMLDivElement>(null);
    const mapFileRef = useRef<HTMLInputElement>(null);
    const charFileRef = useRef<HTMLInputElement>(null);
    const dragMovedRef = useRef(false);
    const dragPreviewRef = useRef<DragPreview>(null);
    const runningRef = useRef<Record<string, string>>({});

    /** Camera mới nhất trong store (host cập nhật đồng bộ), không phụ thuộc lần render. */
    const storedCameras = (): AiSetCamera[] => {
        const m = (ctx.getNode(ctx.node.id)?.metadata ?? {}) as AiSetMetadata;
        return Array.isArray(m.cameras) && m.cameras.length ? m.cameras : cameras;
    };
    const withPreview = (list: AiSetCamera[], p: DragPreview = dragPreviewRef.current) =>
        p ? list.map((c) => (c.uid === p.uid ? { ...c, x: p.x, y: p.y, yaw: p.yaw } : c)) : list;

    // Lớp hiển thị nhẹ: camera đang kéo lấy toạ độ tạm, chỉ ghi metadata khi thả chuột.
    const displayCameras = useMemo(() => withPreview(cameras, dragPreview), [cameras, dragPreview]);
    const selectedCamera = findCamera(displayCameras, meta.selectedCameraId) ?? displayCameras[0];
    const selectedIndex = Math.max(0, displayCameras.indexOf(selectedCamera));

    // Khởi tạo danh sách camera mặc định vào metadata nếu node mới tạo chưa có
    useEffect(() => {
        if (!Array.isArray(meta.cameras) || meta.cameras.length === 0) {
            const defaults = createDefaultCameras(preset);
            ctx.updateMetadata({
                preset,
                cameras: defaults,
                selectedCameraId: defaults[0]?.uid,
                showOneTakeRoute: true,
                withCharacter: true,
            });
        }
    }, []);

    // Tỉ lệ W/H bản đồ (giải mã 1 lần/phiên bản qua cache getMapAssets, dùng chung với lúc sinh ảnh)
    useEffect(() => {
        if (!mapDataUrl) {
            setMapAspect(16 / 9);
            return;
        }
        let cancelled = false;
        getMapAssets(mapDataUrl, meta.mapContentId)
            .then((a) => !cancelled && a.aspect > 0 && setMapAspect(a.aspect))
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [mapDataUrl, meta.mapContentId]);

    // Khóa đầu vào từng góc → trạng thái ok / cũ / thiếu / lỗi / đang chạy (không sinh ảnh)
    const keyCtx = useMemo(
        () =>
            cameraKeyContext(ctx, {
                mapDataUrl,
                mapContentId: meta.mapContentId,
                preset,
                provider: meta.provider,
                withCharacter,
                characterDataUrl: characterDataUrl || undefined,
                canonicalRefs,
                fixedStructure: fixedStructure || undefined,
            }),
        [mapDataUrl, meta.mapContentId, preset, meta.provider, withCharacter, characterDataUrl, canonicalRefs, fixedStructure],
    );
    const currentKeys = useMemo(
        () => Object.fromEntries(displayCameras.map((c) => [c.uid, cameraInputKey(keyCtx, c)])),
        [displayCameras, keyCtx],
    );
    const viewStatus = (cam: AiSetCamera): CameraViewStatus =>
        running[cam.uid] ? "pending" : cameraViewStatus(ctx.getNode, cam, currentKeys[cam.uid]);
    const statuses = displayCameras.map(viewStatus);
    const okCount = statuses.filter((s) => s === "ok").length;
    const needUids = displayCameras.filter((_, i) => statuses[i] !== "ok" && statuses[i] !== "pending").map((c) => c.uid);
    const runningCount = Object.keys(running).length;

    // Tự biên dịch Luật khóa trục không gian & Prompt chuyển động máy từng chặng (theo tỉ lệ bản đồ thật)
    const autoAxisRules = useMemo(
        () => compileSpatialAxisLockRules(preset, cameras, { aspect: mapAspect }),
        [preset, cameras, mapAspect],
    );
    const autoSegmentPrompts = useMemo(
        () => compileRelaySegmentPrompts(preset, cameras, relaySeconds, { aspect: mapAspect }),
        [preset, cameras, relaySeconds, mapAspect],
    );

    const effectiveSegmentPrompts = useMemo(() => {
        const saved = Array.isArray(meta.segmentPrompts) ? meta.segmentPrompts : [];
        if (!manualSegmentsDirty && saved.length !== autoSegmentPrompts.length) {
            return autoSegmentPrompts;
        }
        return autoSegmentPrompts.map((autoText, i) =>
            manualSegmentsDirty && typeof saved[i] === "string" && saved[i].trim() ? saved[i] : autoText,
        );
    }, [autoSegmentPrompts, meta.segmentPrompts, manualSegmentsDirty]);

    // Follow/Relay theo đúng camera (không lấp bằng node theo vị trí trên Canvas)
    const followStartUid = findCamera(cameras, meta.followStartUid)?.uid ?? cameras[0]?.uid;
    const followStartLabel = findCamera(cameras, followStartUid)?.id ?? "C1";
    const followRoute = resolveRoute({ cameras, startUid: followStartUid, mode: "follow", getNode: ctx.getNode, currentKeys });
    const relayRoute = resolveRoute({ cameras, startUid: followStartUid, mode: "relay", getNode: ctx.getNode, currentKeys });
    const hasDialogue = cameras.some((c) => c.dialogue?.trim());
    const followSilent = typeof meta.followSilent === "boolean" ? meta.followSilent : !hasDialogue;
    const viewNodes = cameras.map((c) => cameraViewNode(ctx.getNode, c)).filter((n): n is CanvasNodeData => Boolean(n));
    const readyRelayVideos = resolveReadyDownstreamRelayVideos(ctx, meta);

    // Hai ảnh chuẩn đã chốt cùng khu vực, hướng lệch ≤ 30° → mâu thuẫn, cần người dùng chọn
    const refConflicts = useMemo(() => {
        const locked = canonicalRefs.filter((r) => r.locked && r.zone.trim());
        const out: Array<[AiSetCanonicalRef, AiSetCanonicalRef]> = [];
        locked.forEach((a, i) =>
            locked.slice(i + 1).forEach((b) => {
                if (normZone(a.zone) === normZone(b.zone) && yawGap(a.facingYaw, b.facingYaw) <= 30) out.push([a, b]);
            }),
        );
        return out;
    }, [canonicalRefs]);

    const notify = (type: "info" | "ok" | "err", text: string) => setStatusBanner({ type, text });

    // Phím Esc đóng cửa sổ khi không gõ trong ô chữ
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
                if (tag === "input" || tag === "textarea" || tag === "select") return;
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    }, [onClose]);

    /** Ghi danh sách camera (đánh lại nhãn C1..Cn theo thứ tự; uid và ảnh đi theo camera). */
    const updateCameras = useCallback(
        (next: AiSetCamera[], nextSelectedUid?: string) => {
            const relabeled = relabelCameras(next);
            ctx.updateMetadata({
                cameras: relabeled,
                ...(nextSelectedUid ? { selectedCameraId: nextSelectedUid } : {}),
                axisLockText: compileSpatialAxisLockRules(preset, relabeled, { aspect: mapAspect }),
                ...(!manualSegmentsDirty
                    ? { segmentPrompts: compileRelaySegmentPrompts(preset, relabeled, relaySeconds, { aspect: mapAspect }) }
                    : {}),
            });
        },
        [ctx, preset, relaySeconds, manualSegmentsDirty, mapAspect],
    );

    const patchCamera = (uid: string, patch: Partial<AiSetCamera>) =>
        updateCameras(storedCameras().map((c) => (c.uid === uid ? { ...c, ...patch } : c)));
    const patchSelectedCamera = (patch: Partial<AiSetCamera>) => selectedCamera && patchCamera(selectedCamera.uid, patch);
    const selectCamera = (uid: string) => ctx.updateMetadata({ selectedCameraId: uid });

    // Kéo tâm máy / đầu nón: chỉ cập nhật lớp hiển thị (dragPreview), ghi metadata 1 lần khi thả, không gọi AI.
    const dragFnRef = useRef({ storedCameras, updateCameras });
    dragFnRef.current = { storedCameras, updateCameras };
    useEffect(() => {
        if (!dragState) return;

        const onPointerMove = (e: PointerEvent) => {
            const box = mapBoxRef.current;
            if (!box) return;
            const rect = box.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const cam = dragFnRef.current.storedCameras().find((c) => c.uid === dragState.uid);
            if (!cam) return;

            dragMovedRef.current = true;
            const cur = dragPreviewRef.current ?? { uid: cam.uid, x: cam.x, y: cam.y, yaw: cam.yaw };
            const next =
                dragState.kind === "move"
                    ? { ...cur, x: clamp01((e.clientX - rect.left) / rect.width), y: clamp01((e.clientY - rect.top) / rect.height) }
                    : // Kéo theo pixel màn hình: dùng vectorToYaw trực tiếp (không nhân tỉ lệ lần hai)
                      { ...cur, yaw: vectorToYaw(e.clientX - (rect.left + cur.x * rect.width), e.clientY - (rect.top + cur.y * rect.height)) };
            dragPreviewRef.current = next;
            setDragPreview(next);
        };

        const onPointerUp = () => {
            const p = dragPreviewRef.current;
            dragPreviewRef.current = null;
            setDragPreview(null);
            setDragState(null);
            if (p) {
                const list = dragFnRef.current.storedCameras();
                const cam = list.find((c) => c.uid === p.uid);
                if (cam && (cam.x !== p.x || cam.y !== p.y || cam.yaw !== p.yaw)) {
                    dragFnRef.current.updateCameras(list.map((c) => (c.uid === p.uid ? { ...c, x: p.x, y: p.y, yaw: p.yaw } : c)));
                }
            }
            window.setTimeout(() => {
                dragMovedRef.current = false;
            }, 30);
        };

        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerUp);
        return () => {
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
            window.removeEventListener("pointercancel", onPointerUp);
        };
    }, [dragState]);

    const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (dragMovedRef.current || busyTask) return;
        const box = mapBoxRef.current;
        if (!box) return;
        const rect = box.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const nx = clamp01((e.clientX - rect.left) / rect.width);
        const ny = clamp01((e.clientY - rect.top) / rect.height);
        const list = storedCameras();
        const nextIdx = list.length + 1;
        const prevCam = list[list.length - 1];
        // Toạ độ chuẩn hoá → nhân tỉ lệ W/H của bản đồ trước khi tính hướng
        const autoYaw = prevCam ? mapVectorToYaw(prevCam, { x: nx, y: ny }, mapAspect) : 45;
        const newCam: AiSetCamera = {
            uid: newCameraUid(),
            id: `C${nextIdx}`,
            name: `Điểm quay ${nextIdx}`,
            x: nx,
            y: ny,
            yaw: autoYaw,
            fov: 55,
            pitch: "eye",
            action: "",
        };
        updateCameras([...list, newCam], newCam.uid);
        notify("info", `Đã cắm máy quay C${nextIdx} tại (${Math.round(nx * 100)}%, ${Math.round(ny * 100)}%). Kéo đầu nón để xoay góc nhìn!`);
    };

    const handleSwitchPreset = (nextPreset: SpacePresetId) => {
        ctx.updateMetadata({ preset: nextPreset });
        notify("info", `Đã chuyển không gian sang: ${SPACE_PRESETS[nextPreset].title}`);
    };

    const handleResetPresetCameras = () => {
        const defaults = createDefaultCameras(preset);
        setManualSegmentsDirty(false);
        ctx.updateMetadata({
            cameras: defaults,
            selectedCameraId: defaults[0]?.uid,
            axisLockText: compileSpatialAxisLockRules(preset, defaults, { aspect: mapAspect }),
            segmentPrompts: compileRelaySegmentPrompts(preset, defaults, relaySeconds, { aspect: mapAspect }),
        });
        notify("info", `Đã đặt mẫu 3 máy quay chuẩn cho ${presetCfg.title}.`);
    };

    /** Đặt/thay bản đồ: tính mapContentId đúng 1 lần ở đây (không tính lại khi kéo). */
    const setMap = (dataUrl: string, extra: Partial<AiSetMetadata> = {}) =>
        ctx.updateMetadata({ mapDataUrl: dataUrl, mapContentId: contentIdForDataUrl(dataUrl), ...extra });

    // --- Nguồn Bản đồ 1: AI Tạo Bản đồ 3D (Flow) ---
    const handleGenerate3dMap = async () => {
        if (busyTask) return;
        setBusyTask("map-gen");
        notify("info", "Đang tạo Bản đồ Phim trường 3D Cutaway trên Google Flow (16:9)...");
        try {
            const prompt = build3dMapGenerationPrompt(preset, mapPromptDraft);
            const model = pickFlowImageModel(ctx);
            const res = await ctx.ai.generateImage(prompt, {
                model,
                size: "16:9",
                count: 1,
            });
            const rawImg = res.images?.[0];
            if (!rawImg) throw new Error("Model không trả về ảnh Bản đồ 3D.");
            const norm = await normalizeImageDataUrl(rawImg, 1600, "image/jpeg");

            let createdMapNodeId = meta.mapNodeId;
            if (emitMapNodeOnGenerate) {
                const nodeW = 384;
                const nodeH = Math.max(200, Math.round((nodeW * norm.height) / Math.max(1, norm.width)));
                const mapNodeId = `img-aiset-map-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                createdMapNodeId = mapNodeId;
                const ops: CanvasAgentOp[] = [
                    {
                        type: "add_node",
                        id: mapNodeId,
                        nodeType: "image",
                        title: `🗺️ Bản đồ 3D (${presetCfg.title})`,
                        position: {
                            x: ctx.node.position.x - nodeW - 80,
                            y: ctx.node.position.y,
                        },
                        width: nodeW,
                        height: nodeH,
                        metadata: {
                            content: rawImg,
                            prompt,
                            naturalWidth: norm.width,
                            naturalHeight: norm.height,
                            isAiSetMasterMap: true,
                            status: "success",
                        },
                    },
                    {
                        type: "connect_nodes",
                        fromNodeId: mapNodeId,
                        toNodeId: ctx.node.id,
                    },
                ];
                ctx.applyOps(ops);
            }

            setMap(norm.dataUrl, { mapPrompt: mapPromptDraft, ...(createdMapNodeId ? { mapNodeId: createdMapNodeId } : {}) });
            notify("ok", "Đã tạo Bản đồ Phim trường 3D thành công! Hãy đặt & xoay các máy quay C1..CN ở cột giữa.");
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setBusyTask("");
        }
    };

    // --- Nguồn Bản đồ 2: Đọc các node ảnh nối vào (IndexedDB + metadata) ---
    const handleScanUpstreamImages = async () => {
        if (loadingUpstream) return;
        setLoadingUpstream(true);
        try {
            const items = await loadAllUpstreamImages(ctx);
            setUpstreamList(items);
            if (!items.length) {
                notify("err", "Chưa tìm thấy node ảnh nào nối vào đầu vào của Phim trường AI. Hãy nối dây từ node Ảnh vào!");
            } else if (items.length === 1 && !mapDataUrl) {
                const norm = await normalizeImageDataUrl(items[0].dataUrl, 1600, "image/jpeg");
                setMap(norm.dataUrl, { mapNodeId: items[0].nodeId });
                notify("ok", `Đã nạp "${items[0].title}" làm Bản đồ. Bạn có thể đổi vai trò [Bản đồ] / [Nhân vật] / [Ảnh chuẩn] bên dưới.`);
            } else {
                notify("ok", `Đã đọc ${items.length} node ảnh nối vào! Chọn ảnh nào là [Bản đồ], [Nhân vật] hay [Ảnh chuẩn] khu vực.`);
            }
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setLoadingUpstream(false);
        }
    };

    const handleAssignUpstreamAsMap = async (item: UpstreamImageItem) => {
        const norm = await normalizeImageDataUrl(item.dataUrl, 1600, "image/jpeg");
        setMap(norm.dataUrl, { mapNodeId: item.nodeId });
        notify("ok", `Đã chọn "${item.title}" làm [Bản đồ] Phim trường.`);
    };

    const handleAssignUpstreamAsChar = async (item: UpstreamImageItem) => {
        const norm = await normalizeImageDataUrl(item.dataUrl, 1280, "image/jpeg");
        ctx.updateMetadata({
            characterDataUrl: norm.dataUrl,
            characterNodeId: item.nodeId,
            characterLabel: item.title,
            withCharacter: true,
        });
        notify("ok", `Đã chọn "${item.title}" làm [Nhân vật tham chiếu] cho khung chốt One-Take.`);
    };

    // --- Nguồn Bản đồ 3: Tải ảnh từ máy & Nâng cấp sơ đồ 2D -> Mặt bằng 3D ---
    const handleUploadLocalMap = async (file?: File) => {
        if (!file) return;
        try {
            const raw = await blobToDataUrl(file);
            const norm = await normalizeImageDataUrl(raw, 1600, "image/jpeg");
            setMap(norm.dataUrl);
            notify("ok", `Đã tải ảnh "${file.name}" vào Bản đồ. Nếu đây là bản vẽ 2D, bấm "🪄 Nâng cấp sơ đồ 2D → Mặt bằng 3D"!`);
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        }
    };

    const handleUploadLocalChar = async (file?: File) => {
        if (!file) return;
        try {
            const raw = await blobToDataUrl(file);
            const norm = await normalizeImageDataUrl(raw, 1280, "image/jpeg");
            ctx.updateMetadata({
                characterDataUrl: norm.dataUrl,
                characterLabel: file.name.replace(/\.[^.]+$/, ""),
                withCharacter: true,
            });
            notify("ok", `Đã nạp ảnh nhân vật "${file.name}".`);
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        }
    };

    const handleUpgrade2dTo3dMap = async () => {
        if (busyTask) return;
        if (!mapDataUrl) {
            notify("err", "Hãy tải ảnh sơ đồ 2D lên trước (hoặc lấy từ ảnh nối vào) rồi bấm Nâng cấp 2D → 3D.");
            return;
        }
        setBusyTask("upgrade-2d");
        notify("info", "Đang nâng cấp sơ đồ phẳng 2D thành Mặt bằng Phim trường 3D trên Flow...");
        try {
            const prompt = build2dTo3dUpgradePrompt(preset, mapPromptDraft);
            const model = pickFlowImageModel(ctx);
            const res = await ctx.ai.generateImage(prompt, {
                model,
                size: "16:9",
                count: 1,
                references: [mapDataUrl],
            });
            const out = res.images?.[0];
            if (!out) throw new Error("Không nhận được ảnh Mặt bằng 3D từ model.");
            const norm = await normalizeImageDataUrl(out, 1600, "image/jpeg");
            setMap(norm.dataUrl);
            notify("ok", "Đã nâng cấp sơ đồ 2D → Mặt bằng 3D thành công!");
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setBusyTask("");
        }
    };

    // --- Sinh ảnh góc máy: khóa từng góc đang chạy (chống bấm đúp), hiện kết quả dần qua onCameraResult ---
    const setRunningUids = (uids: string[], requestId: string | null) => {
        const next = { ...runningRef.current };
        for (const u of uids) {
            if (requestId) next[u] = requestId;
            else delete next[u];
        }
        runningRef.current = next;
        setRunning(next);
    };

    const runCameraViews = async (uids: string[], newVariant = false) => {
        if (!mapDataUrl) {
            notify("err", NO_MAP_MSG);
            return;
        }
        const todo = uids.filter((u) => !runningRef.current[u]);
        if (!todo.length) {
            notify("info", "Góc này đang chạy — chờ kết quả, không gửi yêu cầu trùng.");
            return;
        }
        const requestId = newRequestId();
        setRunningUids(todo, requestId);
        const latest = () => withPreview(storedCameras());
        const labels = latest()
            .filter((c) => todo.includes(c.uid))
            .map((c) => c.id)
            .join(", ");
        notify("info", `Đang sinh ${labels}${newVariant ? " (biến thể mới, bỏ qua ảnh cũ)" : ""}...`);
        try {
            const { cameraResults, metrics } = await generateParallelCameraViews({
                ctx,
                mapDataUrl,
                mapContentId: meta.mapContentId,
                preset,
                cameras: latest(),
                targetUids: todo,
                withCharacter,
                characterDataUrl: characterDataUrl || undefined,
                canonicalRefs,
                fixedStructure: fixedStructure || undefined,
                provider: meta.provider,
                newVariant,
                requestId,
                // Kết quả về muộn so với camera MỚI NHẤT (kể cả đang kéo) → không ghi đè ảnh hiện hành
                getLatestCameras: latest,
                onCameraResult: (r, patch) => {
                    if (patch) ctx.updateMetadata({ cameras: applyCameraPatches(storedCameras(), { [r.uid]: patch }) });
                    setRunningUids([r.uid], null);
                },
                onProgress: (m) => notify("info", m),
            });
            const by = (s: string) => cameraResults.filter((r) => r.status === s);
            const errs = by("error");
            const stale = by("stale");
            const dropped = [...new Set(cameraResults.flatMap((r) => r.droppedRefs ?? []))];
            const sec = (ms?: number) => `${((ms ?? 0) / 1000).toFixed(1)}s`;
            const parts = [
                `Tạo mới ${by("ok").length}, dùng lại ${by("reused").length} (${sec(metrics.totalMs)}${metrics.firstResultMs != null ? `, ảnh đầu ${sec(metrics.firstResultMs)}` : ""})`,
                stale.length ? `${stale.map((r) => r.label).join(", ")} đã đổi trong lúc chờ → kết quả lưu thành bản cũ` : "",
                errs.length ? `Lỗi ${errs.map((r) => `${r.label}: ${r.error}`).join("; ")} — bấm ↻ để thử lại riêng góc đó` : "",
                dropped.length ? `Ảnh tham chiếu bị loại: ${dropped.join("; ")}` : "",
            ].filter(Boolean);
            notify(errs.length ? "err" : "ok", parts.join(". "));
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setRunningUids(todo, null);
        }
    };

    // --- Đưa góc máy sang Bàn đạo diễn 3D ---
    const handleSendToDirectorDesk = () => {
        if (!selectedCamera) return;
        try {
            sendCameraViewToDirectorDesk(ctx, selectedCamera);
            notify("ok", `Đã tạo node Bàn đạo diễn 3D nối từ góc ${selectedCamera.id} (${selectedCamera.name}) trên Canvas!`);
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        }
    };

    // --- 1. Sinh tất cả: chỉ góc thiếu / cũ / lỗi; góc đạt được dùng lại, góc đang chạy bỏ qua ---
    const handleGenerateAllCamerasParallel = () => {
        if (busyTask) return;
        if (!mapDataUrl) {
            notify("err", NO_MAP_MSG);
            return;
        }
        if (!cameras.length) {
            notify("err", "Hãy click lên bản đồ để đặt ít nhất 1 máy quay.");
            return;
        }
        if (!needUids.length) {
            notify("ok", runningCount ? "Các góc còn lại đang chạy, chờ kết quả." : "Mọi góc đều đạt (đầu vào không đổi) → dùng lại, không gọi model.");
            return;
        }
        void runCameraViews(needUids);
    };

    // --- 2a. Xem nhanh: ghép lưới ảnh đã có, KHÔNG gọi model ---
    const handleQuickView = async () => {
        if (busyTask) return;
        setBusyTask("quick");
        try {
            const { nodeId, missingLabels } = await buildQuickViewSheet({ ctx, cameras, existingNodeId: quickViewNodeId, currentKeys });
            ctx.updateMetadata({ quickViewNodeId: nodeId });
            notify(
                missingLabels.length ? "err" : "ok",
                `Đã ghép Xem nhanh từ ảnh có sẵn (không gọi model).${missingLabels.length ? ` Thiếu ảnh: ${missingLabels.join(", ")}.` : ""}`,
            );
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setBusyTask("");
        }
    };

    // --- 2b. Vẽ storyboard bằng model ảnh (tốn lượt tạo ảnh) ---
    const handleGenerateStoryboard = async () => {
        if (busyTask) return;
        if (!mapDataUrl) {
            notify("err", "Chưa có ảnh Bản đồ để vẽ storyboard.");
            return;
        }
        if (!cameras.length) {
            notify("err", "Hãy đặt ít nhất 1 máy quay trên bản đồ.");
            return;
        }
        setBusyTask("storyboard");
        notify("info", `Đang vẽ storyboard AI S01..S${String(cameras.length).padStart(2, "0")} bằng model ảnh...`);
        try {
            const sbId = await generateStoryboardSheet({
                ctx,
                mapDataUrl,
                mapContentId: meta.mapContentId,
                preset,
                cameras,
                characterDataUrl: withCharacter && characterDataUrl ? characterDataUrl : undefined,
                existingStoryboardNodeId: meta.storyboardNodeId,
            });
            ctx.updateMetadata({ storyboardNodeId: sbId });
            notify("ok", "Đã vẽ storyboard AI ra Canvas (dùng 1 lượt model ảnh, 0 credit video).");
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setBusyTask("");
        }
    };

    // --- 3. AI trau chuốt câu lệnh Kịch bản Khóa Trục Không Gian ---
    const handlePolishPromptsWithAi = async () => {
        if (busyTask) return;
        if (cameras.length < 2) {
            notify("err", "Cần ít nhất 2 máy quay (C1, C2) để trau chuốt câu lệnh chuyển động chặng.");
            return;
        }
        const textModels = ctx.ai.listModels("text");
        if (!textModels.length) {
            notify("err", "Chưa cấu hình kênh Text LLM trong Cài đặt AI. Bạn vẫn có thể dùng ngay kịch bản tự biên dịch 1ms hoặc sửa trực tiếp bên dưới!");
            return;
        }
        setBusyTask("polish-llm");
        notify("info", "Đang dùng AI Text LLM trau chuốt câu lệnh chuyển động máy quay từng chặng...");
        try {
            const inputPayload = effectiveSegmentPrompts
                .map((p, i) => `SEGMENT_${i + 1} (${cameras[i].id} ${cameras[i].name} -> ${cameras[i + 1].id} ${cameras[i + 1].name}): ${p}`)
                .join("\n\n");
            const res = await ctx.ai.generateText(
                `Hãy nâng cấp và trau chuốt ${effectiveSegmentPrompts.length} prompt quay video One-Take liên tục sau đây cho Google Flow Veo (tiếng Anh điện ảnh chuẩn xác, giữ tuyệt đối hướng la bàn, góc lia máy, khóa trục không gian 180 độ và hành động nhân vật).\nChỉ trả về đúng JSON mảng chuỗi ["prompt 1", "prompt 2", ...] không kèm markdown:\n\n${autoAxisRules}\n\n${inputPayload}`,
                {
                    model: textModels[0].value,
                    system: "You are a master cinematographer & Steadicam One-Take prompt engineer. Return ONLY a valid JSON array of strings matching the exact segment count.",
                },
            );
            const raw = (res.text || "").trim();
            const match = raw.match(/\[[\s\S]*\]/);
            if (!match) throw new Error("LLM không trả về định dạng danh sách hợp lệ.");
            const parsed = JSON.parse(match[0]) as unknown;
            if (!Array.isArray(parsed) || !parsed.length) throw new Error("Kết quả LLM rỗng.");
            const polished = effectiveSegmentPrompts.map((oldText, i) =>
                typeof parsed[i] === "string" && parsed[i].trim() ? String(parsed[i]).trim() : oldText,
            );
            setManualSegmentsDirty(true);
            ctx.updateMetadata({ segmentPrompts: polished });
            notify("ok", "Đã trau chuốt câu lệnh One-Take cho toàn bộ các chặng!");
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setBusyTask("");
        }
    };

    // --- 4a. Khuyên dùng: 1 video One-Take chỉ từ khung đầu của điểm bắt đầu đã chọn, máy đi theo sau lưng ---
    const handleCreateFollowVideo = () => {
        try {
            const vidId = spawnFollowOneTakeVideo({ ctx, cameras, startUid: followStartUid, seconds: followSeconds, silent: followSilent });
            const reused = vidId === meta.followVideoNodeId;
            ctx.updateMetadata({ followVideoNodeId: vidId, followSeconds });
            notify(
                "ok",
                reused
                    ? `Video One-Take từ ${followStartLabel} cùng đầu vào đã có → dùng lại, không tạo mới.`
                    : `Đã tạo video One-Take ${followSeconds}s từ khung ${followStartLabel} (${followSilent ? "im lặng" : "có thoại"}). Góc phụ/quay ngược: vẽ SAU từ khung của chính video này rồi cắt sang.`,
            );
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        }
    };

    // --- 4. Tạo Chuỗi Video One-Take Song Song (Relay Frames) — thiếu điểm nào báo đúng điểm đó, không nhảy qua ---
    const handleCreateRelayVideos = () => {
        try {
            const vidIds = spawnParallelRelayVideos({
                ctx,
                preset,
                cameras,
                startUid: followStartUid,
                customSegmentPrompts: effectiveSegmentPrompts,
                seconds: relaySeconds,
                aspect: mapAspect,
                silent: followSilent,
            });
            ctx.updateMetadata({
                relayVideoNodeIds: vidIds,
                segmentPrompts: effectiveSegmentPrompts,
                relaySeconds,
            });
            notify(
                "ok",
                `Đã tạo/dùng lại ${vidIds.length} chặng video (${relaySeconds}s/chặng) từ ${followStartLabel}. Khi tạo xong bấm "🔗 Ghép One-Take Liền Mạch (.mp4)".`,
            );
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        }
    };

    // --- 5. Tạo 1 Video Đa Thành Phần (Flow Ingredients 15s) từ ảnh góc của đúng camera ---
    const handleCreateIngredientsVideo = () => {
        try {
            spawnIngredients15sVideo({
                ctx,
                preset,
                cameras,
                frameNodes: viewNodes,
                characterNodeId: withCharacter ? meta.characterNodeId : undefined,
            });
            notify("ok", "Đã tạo & kích hoạt chạy 1 Video Đa Thành Phần (Flow Ingredients 15s) ngoài Canvas!");
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        }
    };

    // --- 6. Ghép One-Take Liền Mạch (.mp4) ---
    const handleStitchOneTake = async () => {
        if (busyTask) return;
        setBusyTask("stitch");
        notify("info", `Đang ghép ${readyRelayVideos.length} chặng video thành 1 file One-Take .mp4 liền mạch bằng FFmpeg...`);
        try {
            const { nodeId, diskPath } = await stitchRelayVideosToOneTakeNode(ctx, readyRelayVideos);
            ctx.updateMetadata({ stitchedVideoNodeId: nodeId });
            notify("ok", `Đã ghép thành công "🎬 Video One-Take Hoàn Chỉnh" (${diskPath})!`);
        } catch (err) {
            notify("err", err instanceof Error ? err.message : String(err));
        } finally {
            setBusyTask("");
        }
    };

    // --- Sắp xếp / xóa / nhân bản camera theo uid (ảnh đi theo camera, nhãn đánh lại) ---
    const moveCameraOrder = (uid: string, delta: -1 | 1) => {
        const list = storedCameras();
        const idx = list.findIndex((c) => c.uid === uid);
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= list.length) return;
        const copy = [...list];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        setManualSegmentsDirty(false);
        updateCameras(copy, uid);
    };

    const removeSelectedCamera = () => {
        const list = storedCameras();
        if (list.length <= 1 || !selectedCamera) {
            notify("err", "Phim trường cần giữ lại ít nhất 1 máy quay.");
            return;
        }
        const idx = list.findIndex((c) => c.uid === selectedCamera.uid);
        const copy = list.filter((c) => c.uid !== selectedCamera.uid);
        setManualSegmentsDirty(false);
        updateCameras(copy, copy[Math.max(0, Math.min(idx, copy.length - 1))]?.uid);
    };

    const duplicateSelectedCamera = () => {
        const list = storedCameras();
        const idx = list.findIndex((c) => c.uid === selectedCamera?.uid);
        if (idx < 0) return;
        const src = list[idx];
        const clone = { ...cloneCamera(src), name: `${src.name} (bản sao)`, x: clamp01(src.x + 0.04), y: clamp01(src.y + 0.04) };
        const copy = [...list];
        copy.splice(idx + 1, 0, clone);
        setManualSegmentsDirty(false);
        updateCameras(copy, clone.uid);
        notify("info", `Đã nhân bản ${src.id} thành camera mới (định danh riêng, chưa có ảnh).`);
    };

    // --- Ảnh chuẩn khu vực (canonicalRefs) ---
    const writeRefs = (next: AiSetCanonicalRef[]) => ctx.updateMetadata({ canonicalRefs: next });
    const patchRef = (uid: string, patch: Partial<AiSetCanonicalRef>) =>
        writeRefs(canonicalRefs.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
    const addCanonicalRef = (item: UpstreamImageItem) => {
        writeRefs([
            ...canonicalRefs,
            {
                uid: `ref-${Math.random().toString(36).slice(2, 8)}`,
                zone: "",
                facingYaw: selectedCamera ? normalizeYaw(selectedCamera.yaw) : 0,
                visibleObjects: "",
                sourceNodeId: item.nodeId,
                sourceKind: "image",
                contentId: contentIdForDataUrl(item.dataUrl),
                version: 1,
                locked: false,
                note: item.title,
            },
        ]);
        notify("ok", `Đã thêm ảnh chuẩn "${item.title}". Điền khu vực (trùng tên phòng của camera), hướng nhìn, vật thể rồi bấm Chốt.`);
    };
    /** Thay ảnh: tăng version → các góc dùng ảnh chuẩn này thành "ảnh cũ". */
    const replaceRefImage = (ref: AiSetCanonicalRef, item: UpstreamImageItem) => {
        patchRef(ref.uid, { sourceNodeId: item.nodeId, contentId: contentIdForDataUrl(item.dataUrl), version: ref.version + 1 });
        notify("info", `Đã thay ảnh chuẩn "${ref.zone || item.title}" (v${ref.version + 1}). Các góc dùng ảnh này chuyển sang "ảnh cũ".`);
    };
    const removeRef = (uid: string) => {
        writeRefs(canonicalRefs.filter((r) => r.uid !== uid));
        if (storedCameras().some((c) => c.canonicalRefUid === uid)) {
            updateCameras(storedCameras().map((c) => (c.canonicalRefUid === uid ? { ...c, canonicalRefUid: undefined } : c)));
        }
    };
    const keepRefOnly = (keep: AiSetCanonicalRef, drop: AiSetCanonicalRef) =>
        writeRefs(canonicalRefs.map((r) => (r.uid === drop.uid ? { ...r, locked: false } : r.uid === keep.uid ? { ...r, locked: true } : r)));
    const nodeThumb = (nodeId: string): string => {
        const fromList = upstreamList.find((i) => i.nodeId === nodeId)?.dataUrl;
        const content = ctx.getNode(nodeId)?.metadata?.content;
        return fromList || (typeof content === "string" ? content : "");
    };
    const autoRefForSelected = selectedCamera ? pickCanonicalRef({ ...selectedCamera, canonicalRefUid: undefined }, canonicalRefs) : undefined;
    const selectedStatus = selectedCamera ? viewStatus(selectedCamera) : "missing";

    const sectionCardStyle = {
        background: "#111827",
        border: "1px solid #1f2937",
        borderRadius: 12,
        padding: 12,
        display: "flex",
        flexDirection: "column" as const,
        gap: 9,
    };

    const smallBtnStyle = {
        padding: "6px 10px",
        borderRadius: 8,
        border: "1px solid #334155",
        background: "#1e293b",
        color: "#e2e8f0",
        fontSize: 12,
        fontWeight: 600,
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
    };

    const camTextareaStyle = {
        width: "100%",
        boxSizing: "border-box" as const,
        padding: "7px 9px",
        borderRadius: 8,
        border: "1px solid #334155",
        background: "#090e17",
        color: "#f8fafc",
        fontSize: 12,
        resize: "vertical" as const,
        outline: "none",
    };

    return (
        <div
            data-canvas-no-zoom
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.stopPropagation()}
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 99999,
                background: "#070b12",
                color: "#f1f5f9",
                fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                userSelect: "none",
            }}
        >
            {/* Thanh tiêu đề trên cùng */}
            <div
                style={{
                    height: 54,
                    padding: "0 18px",
                    background: "#0d131f",
                    borderBottom: "1px solid #1e293b",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 14,
                    flexShrink: 0,
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span
                        style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            background: "rgba(16, 185, 129, 0.16)",
                            border: "1px solid rgba(16, 185, 129, 0.4)",
                            display: "grid",
                            placeItems: "center",
                            fontSize: 18,
                        }}
                    >
                        🏠
                    </span>
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 15, fontWeight: 700, color: "#f8fafc" }}>Phim trường AI</span>
                            <span
                                style={{
                                    fontSize: 11,
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: "rgba(16, 185, 129, 0.16)",
                                    color: "#34d399",
                                    border: "1px solid rgba(16, 185, 129, 0.35)",
                                    fontWeight: 600,
                                }}
                            >
                                2D Không Gian 0ms • Flow Song Song
                            </span>
                            <span
                                style={{
                                    fontSize: 11,
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: "#1e293b",
                                    color: "#cbd5e1",
                                }}
                            >
                                {presetCfg.icon} {presetCfg.title}
                            </span>
                        </div>
                        <div style={{ fontSize: 11, color: "#94a3b8" }}>
                            Khóa cứng trục không gian Bắc-Đông-Nam-Tây • Sinh đồng loạt C1..C{cameras.length} • Ghép One-Take liền mạch
                        </div>
                    </div>
                </div>

                {statusBanner && (
                    <div
                        style={{
                            flex: "1 1 auto",
                            maxWidth: 620,
                            padding: "7px 12px",
                            borderRadius: 9,
                            fontSize: 12,
                            fontWeight: 500,
                            background:
                                statusBanner.type === "err"
                                    ? "rgba(239, 68, 68, 0.16)"
                                    : statusBanner.type === "ok"
                                        ? "rgba(16, 185, 129, 0.16)"
                                        : "rgba(59, 130, 246, 0.16)",
                            border: `1px solid ${
                                statusBanner.type === "err"
                                    ? "rgba(239, 68, 68, 0.45)"
                                    : statusBanner.type === "ok"
                                        ? "rgba(16, 185, 129, 0.45)"
                                        : "rgba(59, 130, 246, 0.45)"
                            }`,
                            color:
                                statusBanner.type === "err"
                                    ? "#fca5a5"
                                    : statusBanner.type === "ok"
                                        ? "#6ee7b7"
                                        : "#93c5fd",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                        title={statusBanner.text}
                    >
                        {busyTask ? "⏳ " : statusBanner.type === "err" ? "⚠️ " : "✅ "}
                        {statusBanner.text}
                    </div>
                )}

                <button
                    type="button"
                    onClick={onClose}
                    style={{
                        padding: "7px 14px",
                        borderRadius: 9,
                        border: "1px solid #334155",
                        background: "#1e293b",
                        color: "#f8fafc",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                        flexShrink: 0,
                    }}
                >
                    ✕ Đóng Studio (Esc)
                </button>
            </div>

            {/* Bố cục 3 cột chính */}
            <div
                style={{
                    flex: 1,
                    minHeight: 0,
                    display: "grid",
                    gridTemplateColumns: "330px minmax(420px, 1fr) 390px",
                    gap: 0,
                }}
            >
                {/* ==================== CỘT TRÁI: BẢN ĐỒ & PRESET KHÔNG GIAN ==================== */}
                <div
                    style={{
                        borderRight: "1px solid #1e293b",
                        background: "#0b101b",
                        padding: 14,
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                    }}
                >
                    {/* 0. Kênh tạo ảnh/video: Flow hoặc Muse */}
                    <div style={sectionCardStyle}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.4 }}>
                            Kênh tạo ảnh &amp; video
                        </span>
                        <div style={{ display: "flex", gap: 6 }}>
                            {(["flow", "muse"] as const).map((pv) => {
                                const active = (meta.provider === "muse" ? "muse" : "flow") === pv;
                                return (
                                    <button
                                        key={pv}
                                        type="button"
                                        disabled={Boolean(busyTask)}
                                        onClick={() => ctx.updateMetadata({ provider: pv })}
                                        style={{
                                            flex: 1,
                                            padding: "7px 9px",
                                            borderRadius: 9,
                                            border: active ? "1.5px solid #10b981" : "1px solid #1f2937",
                                            background: active ? "rgba(16, 185, 129, 0.13)" : "#0f172a",
                                            color: "#f1f5f9",
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: busyTask ? "not-allowed" : "pointer",
                                        }}
                                    >
                                        {pv === "flow" ? "Google Flow" : "Muse"}
                                    </button>
                                );
                            })}
                        </div>
                        <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}>
                            {meta.provider === "muse"
                                ? "Muse: ảnh góc máy tối đa 4 ảnh tham chiếu, không dấu sao. Video Muse chỉ nhận khung đầu (≤10s) nên điểm cuối mỗi chặng kém chắc hơn Flow. Video Đa Thành Phần chỉ chạy Flow."
                                : "Flow: video từng chặng khoá cả khung đầu lẫn khung cuối (giữ bối cảnh tốt nhất), Video Đa Thành Phần tối đa 10 ảnh."}
                        </div>
                    </div>

                    {/* 1. 3 Preset Không gian */}
                    <div style={sectionCardStyle}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.4 }}>
                                1. Preset Không Gian
                            </span>
                            <button
                                type="button"
                                onClick={handleResetPresetCameras}
                                style={{ ...smallBtnStyle, padding: "3px 8px", fontSize: 11 }}
                                title="Đặt bộ máy quay C1..C3 mẫu theo loại không gian này"
                            >
                                🔄 Đặt mẫu C1..C3
                            </button>
                        </div>

                        {(Object.keys(SPACE_PRESETS) as SpacePresetId[]).map((pid) => {
                            const item = SPACE_PRESETS[pid];
                            const active = pid === preset;
                            return (
                                <button
                                    key={pid}
                                    type="button"
                                    onClick={() => handleSwitchPreset(pid)}
                                    style={{
                                        textAlign: "left",
                                        padding: "9px 11px",
                                        borderRadius: 10,
                                        border: active ? "1.5px solid #10b981" : "1px solid #1f2937",
                                        background: active ? "rgba(16, 185, 129, 0.13)" : "#0f172a",
                                        color: "#f1f5f9",
                                        cursor: "pointer",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 3,
                                    }}
                                >
                                    <div style={{ fontSize: 13, fontWeight: 700, color: active ? "#34d399" : "#e2e8f0" }}>
                                        {item.icon} {item.title}
                                    </div>
                                    <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.35 }}>{item.subtitle}</div>
                                </button>
                            );
                        })}
                    </div>

                    {/* 2. Nguồn Bản đồ — Cách 1: Tạo Bản đồ 3D (Flow) */}
                    <div style={sectionCardStyle}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.4 }}>
                                2. Tạo Bản Đồ 3D Mới
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    setMapPromptDraft(presetCfg.samplePrompt);
                                    ctx.updateMetadata({ mapPrompt: presetCfg.samplePrompt });
                                }}
                                style={{ ...smallBtnStyle, padding: "2px 7px", fontSize: 11 }}
                            >
                                💡 Gợi ý mẫu
                            </button>
                        </div>

                        <textarea
                            value={mapPromptDraft}
                            onChange={(e) => {
                                setMapPromptDraft(e.target.value);
                                ctx.updateMetadata({ mapPrompt: e.target.value });
                            }}
                            placeholder={`Mô tả bố cục không gian (${presetCfg.subtitle})...`}
                            rows={3}
                            style={{
                                width: "100%",
                                boxSizing: "border-box",
                                borderRadius: 8,
                                border: "1px solid #334155",
                                background: "#090e17",
                                color: "#f1f5f9",
                                padding: "8px 10px",
                                fontSize: 12,
                                lineHeight: 1.45,
                                resize: "vertical",
                                outline: "none",
                            }}
                        />

                        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11.5, color: "#cbd5e1", cursor: "pointer" }}>
                            <input
                                type="checkbox"
                                checked={emitMapNodeOnGenerate}
                                onChange={(e) => ctx.updateMetadata({ emitMapNodeOnGenerate: e.target.checked })}
                            />
                            <span>Đẩy thêm 1 node ảnh Bản đồ gốc ra Canvas</span>
                        </label>

                        <button
                            type="button"
                            disabled={Boolean(busyTask)}
                            onClick={() => void handleGenerate3dMap()}
                            style={{
                                width: "100%",
                                padding: "9px 12px",
                                borderRadius: 9,
                                border: "none",
                                background: "linear-gradient(135deg, #10b981, #059669)",
                                color: "#ffffff",
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: busyTask ? "wait" : "pointer",
                                opacity: busyTask ? 0.65 : 1,
                            }}
                        >
                            {busyTask === "map-gen" ? "⏳ Đang tạo Bản đồ 3D..." : "✨ Tạo Bản đồ 3D (Flow)"}
                        </button>
                    </div>

                    {/* Nguồn Bản đồ — Cách 2: Lấy từ ảnh nối vào */}
                    <div style={sectionCardStyle}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.4 }}>
                            3. Ảnh Nối Vào Đầu Vào
                        </span>
                        <button
                            type="button"
                            disabled={loadingUpstream || Boolean(busyTask)}
                            onClick={() => void handleScanUpstreamImages()}
                            style={{ ...smallBtnStyle, width: "100%", padding: "8px 10px" }}
                        >
                            {loadingUpstream ? "⏳ Đang đọc ảnh nối vào..." : "📥 Lấy từ ảnh nối vào"}
                        </button>

                        {upstreamList.length > 0 && (
                            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 2 }}>
                                {upstreamList.map((item) => {
                                    const isMap = meta.mapNodeId === item.nodeId;
                                    const isChar = meta.characterNodeId === item.nodeId;
                                    return (
                                        <div
                                            key={item.nodeId}
                                            style={{
                                                display: "flex",
                                                gap: 8,
                                                padding: 7,
                                                borderRadius: 9,
                                                background: "#0b1120",
                                                border: "1px solid #1e293b",
                                                alignItems: "center",
                                            }}
                                        >
                                            <img
                                                src={item.dataUrl}
                                                alt={item.title}
                                                style={{
                                                    width: 54,
                                                    height: 42,
                                                    objectFit: "cover",
                                                    borderRadius: 6,
                                                    flexShrink: 0,
                                                    background: "#000",
                                                }}
                                            />
                                            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
                                                <div
                                                    style={{
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        color: "#e2e8f0",
                                                        overflow: "hidden",
                                                        textOverflow: "ellipsis",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                    title={item.title}
                                                >
                                                    {item.title}
                                                </div>
                                                <div style={{ display: "flex", gap: 5 }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleAssignUpstreamAsMap(item)}
                                                        style={{
                                                            flex: 1,
                                                            padding: "4px 6px",
                                                            borderRadius: 6,
                                                            border: isMap ? "1px solid #10b981" : "1px solid #334155",
                                                            background: isMap ? "rgba(16, 185, 129, 0.22)" : "#1e293b",
                                                            color: isMap ? "#6ee7b7" : "#cbd5e1",
                                                            fontSize: 10.5,
                                                            fontWeight: 700,
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        [Bản đồ]
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleAssignUpstreamAsChar(item)}
                                                        style={{
                                                            flex: 1,
                                                            padding: "4px 6px",
                                                            borderRadius: 6,
                                                            border: isChar ? "1px solid #f59e0b" : "1px solid #334155",
                                                            background: isChar ? "rgba(245, 158, 11, 0.22)" : "#1e293b",
                                                            color: isChar ? "#fcd34d" : "#cbd5e1",
                                                            fontSize: 10.5,
                                                            fontWeight: 700,
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        [Nhân vật]
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => addCanonicalRef(item)}
                                                        title="Dùng ảnh này làm Ảnh chuẩn khu vực (khóa bố cục cho các góc cùng vùng, gần cùng hướng)"
                                                        style={{
                                                            flex: 1,
                                                            padding: "4px 6px",
                                                            borderRadius: 6,
                                                            border: canonicalRefs.some((r) => r.sourceNodeId === item.nodeId) ? "1px solid #38bdf8" : "1px solid #334155",
                                                            background: canonicalRefs.some((r) => r.sourceNodeId === item.nodeId) ? "rgba(56, 189, 248, 0.2)" : "#1e293b",
                                                            color: canonicalRefs.some((r) => r.sourceNodeId === item.nodeId) ? "#7dd3fc" : "#cbd5e1",
                                                            fontSize: 10.5,
                                                            fontWeight: 700,
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        [Ảnh chuẩn]
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Nguồn Bản đồ — Cách 3: Tải ảnh từ máy & Nâng cấp 2D -> 3D */}
                    <div style={sectionCardStyle}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.4 }}>
                            4. Tải Từ Máy &amp; Sơ Đồ 2D → 3D
                        </span>

                        <input
                            ref={mapFileRef}
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={(e) => {
                                void handleUploadLocalMap(e.target.files?.[0]);
                                e.currentTarget.value = "";
                            }}
                        />
                        <input
                            ref={charFileRef}
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={(e) => {
                                void handleUploadLocalChar(e.target.files?.[0]);
                                e.currentTarget.value = "";
                            }}
                        />

                        <div style={{ display: "flex", gap: 6 }}>
                            <button
                                type="button"
                                disabled={Boolean(busyTask)}
                                onClick={() => mapFileRef.current?.click()}
                                style={{ ...smallBtnStyle, flex: 1, padding: "8px 8px" }}
                            >
                                📂 Tải ảnh từ máy
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(busyTask)}
                                onClick={() => charFileRef.current?.click()}
                                style={{ ...smallBtnStyle, padding: "8px 9px" }}
                                title="Tải ảnh Nhân vật tham chiếu từ máy"
                            >
                                👤 Tải NV
                            </button>
                        </div>

                        <button
                            type="button"
                            disabled={Boolean(busyTask) || !mapDataUrl}
                            onClick={() => void handleUpgrade2dTo3dMap()}
                            style={{
                                ...smallBtnStyle,
                                width: "100%",
                                padding: "8px 10px",
                                border: "1px solid rgba(139, 92, 246, 0.5)",
                                background: "rgba(139, 92, 246, 0.16)",
                                color: "#ddd6fe",
                                opacity: !mapDataUrl || busyTask ? 0.55 : 1,
                            }}
                        >
                            {busyTask === "upgrade-2d" ? "⏳ Đang dựng 3D từ sơ đồ 2D..." : "🪄 Nâng cấp sơ đồ 2D → Mặt bằng 3D"}
                        </button>
                    </div>

                    {/* Hiển thị thẻ Nhân vật tham chiếu hiện tại */}
                    {characterDataUrl && (
                        <div style={{ ...sectionCardStyle, borderColor: "rgba(245, 158, 11, 0.4)" }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <span style={{ fontSize: 11.5, fontWeight: 700, color: "#fbbf24" }}>
                                    👤 Nhân vật tham chiếu đã nạp
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        ctx.updateMetadata({
                                            characterDataUrl: "",
                                            characterNodeId: "",
                                            characterLabel: "",
                                        })
                                    }
                                    style={{
                                        border: "none",
                                        background: "transparent",
                                        color: "#94a3b8",
                                        fontSize: 11,
                                        cursor: "pointer",
                                    }}
                                >
                                    ✕ Bỏ chọn
                                </button>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                                <img
                                    src={characterDataUrl}
                                    alt={characterLabel}
                                    style={{ width: 48, height: 48, borderRadius: 8, objectFit: "cover", border: "1px solid #475569" }}
                                />
                                <div style={{ fontSize: 12, color: "#e2e8f0", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>
                                    {characterLabel}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 5. Ảnh chuẩn khu vực + cấu trúc cố định (khóa bố cục giữa các góc) */}
                    <div style={{ ...sectionCardStyle, borderColor: "rgba(56, 189, 248, 0.35)" }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#7dd3fc", textTransform: "uppercase", letterSpacing: 0.4 }}>
                            5. Ảnh chuẩn khu vực ({canonicalRefs.length})
                        </span>
                        <div style={{ fontSize: 10.5, color: "#94a3b8", lineHeight: 1.45 }}>
                            Chọn ảnh đã duyệt trong mục 3 bằng nút <b>[Ảnh chuẩn]</b>. Camera có tên phòng chứa tên khu vực và hướng lệch ≤ 90° sẽ tự
                            dùng ảnh gần hướng nhất (ưu tiên ảnh đã chốt). Không dùng ảnh vừa sinh chưa kiểm tra làm chuẩn chung.
                        </div>

                        {refConflicts.map(([a, b]) => (
                            <div
                                key={`conf-${a.uid}-${b.uid}`}
                                style={{ padding: 8, borderRadius: 9, border: "1px solid rgba(239, 68, 68, 0.5)", background: "rgba(239, 68, 68, 0.1)" }}
                            >
                                <div style={{ fontSize: 11, color: "#fca5a5", fontWeight: 700, marginBottom: 6 }}>
                                    ⚠️ 2 ảnh chuẩn đã chốt cùng khu vực "{a.zone}", hướng lệch {Math.round(yawGap(a.facingYaw, b.facingYaw))}°. Chọn 1 ảnh trước khi sinh tiếp:
                                </div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                                    {[
                                        [a, b],
                                        [b, a],
                                    ].map(([keep, drop]) => (
                                        <div key={keep.uid} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                            {nodeThumb(keep.sourceNodeId) ? (
                                                <img src={nodeThumb(keep.sourceNodeId)} alt={keep.zone} style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 6 }} />
                                            ) : (
                                                <div style={{ aspectRatio: "16 / 9", borderRadius: 6, background: "#0b1120", fontSize: 10, color: "#64748b", display: "grid", placeItems: "center" }}>
                                                    Không đọc được ảnh
                                                </div>
                                            )}
                                            <span style={{ fontSize: 10, color: "#cbd5e1" }}>{refLabel(keep)}</span>
                                            <button type="button" onClick={() => keepRefOnly(keep, drop)} style={{ ...smallBtnStyle, padding: "3px 6px", fontSize: 10.5 }}>
                                                Giữ ảnh này
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}

                        {canonicalRefs.map((ref) => {
                            const thumb = nodeThumb(ref.sourceNodeId);
                            const inputStyle = {
                                width: "100%",
                                boxSizing: "border-box" as const,
                                padding: "4px 7px",
                                borderRadius: 6,
                                border: "1px solid #334155",
                                background: "#090e17",
                                color: "#f1f5f9",
                                fontSize: 11,
                                outline: "none",
                            };
                            return (
                                <div
                                    key={ref.uid}
                                    style={{
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 5,
                                        padding: 7,
                                        borderRadius: 9,
                                        background: "#0b1120",
                                        border: `1px solid ${ref.locked ? "rgba(56, 189, 248, 0.55)" : "#1e293b"}`,
                                    }}
                                >
                                    <div style={{ display: "flex", gap: 7, alignItems: "flex-start" }}>
                                        {thumb ? (
                                            <img src={thumb} alt={ref.zone} style={{ width: 64, height: 40, objectFit: "cover", borderRadius: 5, flexShrink: 0 }} />
                                        ) : (
                                            <div style={{ width: 64, height: 40, borderRadius: 5, background: "#04070d", flexShrink: 0, fontSize: 9, color: "#64748b", display: "grid", placeItems: "center" }}>
                                                mất ảnh
                                            </div>
                                        )}
                                        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                                            <input
                                                value={ref.zone}
                                                onChange={(e) => patchRef(ref.uid, { zone: e.target.value })}
                                                placeholder="Khu vực (vd: Phòng khách)"
                                                style={inputStyle}
                                            />
                                            <div style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 10.5, color: "#94a3b8" }}>
                                                <span>Hướng</span>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={359}
                                                    value={Math.round(ref.facingYaw)}
                                                    onChange={(e) => patchRef(ref.uid, { facingYaw: normalizeYaw(Number(e.target.value) || 0) })}
                                                    style={{ ...inputStyle, width: 58 }}
                                                />
                                                <span>° {compassDirectionVi(ref.facingYaw)}</span>
                                                <span style={{ marginLeft: "auto" }}>v{ref.version}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <textarea
                                        rows={2}
                                        value={ref.visibleObjects}
                                        onChange={(e) => patchRef(ref.uid, { visibleObjects: e.target.value })}
                                        placeholder="Vật thể nhìn thấy & vị trí (vd: đèn cây trái sofa, cửa óc chó bên phải, không tranh)"
                                        style={{ ...inputStyle, resize: "vertical" }}
                                    />
                                    <input
                                        value={ref.note ?? ""}
                                        onChange={(e) => patchRef(ref.uid, { note: e.target.value })}
                                        placeholder="Ghi chú"
                                        style={inputStyle}
                                    />
                                    <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                                        <button
                                            type="button"
                                            onClick={() => patchRef(ref.uid, { locked: !ref.locked })}
                                            style={{
                                                ...smallBtnStyle,
                                                padding: "3px 7px",
                                                fontSize: 10.5,
                                                ...(ref.locked ? { borderColor: "#38bdf8", color: "#7dd3fc" } : {}),
                                            }}
                                        >
                                            {ref.locked ? "🔒 Đã chốt" : "🔓 Chốt"}
                                        </button>
                                        <select
                                            value=""
                                            disabled={!upstreamList.length}
                                            onChange={(e) => {
                                                const item = upstreamList.find((i) => i.nodeId === e.target.value);
                                                if (item) replaceRefImage(ref, item);
                                            }}
                                            title={upstreamList.length ? "Thay bằng ảnh nối vào khác (tăng phiên bản)" : "Bấm 📥 Lấy từ ảnh nối vào trước"}
                                            style={{ ...inputStyle, flex: 1, width: "auto", padding: "3px 5px" }}
                                        >
                                            <option value="">🔁 Thay ảnh…</option>
                                            {upstreamList.map((i) => (
                                                <option key={i.nodeId} value={i.nodeId}>
                                                    {i.title}
                                                </option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            onClick={() => removeRef(ref.uid)}
                                            style={{ border: "none", background: "transparent", color: "#94a3b8", fontSize: 11, cursor: "pointer" }}
                                        >
                                            ✕
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        <div>
                            <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>Cấu trúc cố định (không đổi giữa các cảnh)</div>
                            <textarea
                                rows={2}
                                value={fixedStructure}
                                onChange={(e) => ctx.updateMetadata({ fixedStructure: e.target.value })}
                                placeholder="Vd: vòm cong nửa Nam tường Đông bếp; cửa phòng ngủ 1 cánh óc chó bên phải sofa, tay nắm trái"
                                style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    padding: "6px 8px",
                                    borderRadius: 8,
                                    border: "1px solid #334155",
                                    background: "#090e17",
                                    color: "#f1f5f9",
                                    fontSize: 11.5,
                                    resize: "vertical",
                                    outline: "none",
                                }}
                            />
                        </div>
                    </div>
                </div>

                {/* ==================== CỘT GIỮA: BÀN ĐIỀU PHỐI MÁY QUAY 2D (0ms) ==================== */}
                <div
                    style={{
                        background: "#070b12",
                        padding: 16,
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                        minWidth: 0,
                        overflow: "hidden",
                    }}
                >
                    {/* Thanh điều khiển trên bản đồ */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 10,
                            flexWrap: "wrap",
                            background: "#0f172a",
                            border: "1px solid #1e293b",
                            borderRadius: 10,
                            padding: "8px 12px",
                        }}
                    >
                        <div style={{ fontSize: 12, color: "#cbd5e1" }}>
                            🖱️ <b>Click</b> lên bản đồ để thêm máy quay • <b>Kéo tâm</b> để dời vị trí • <b>Kéo chấm đầu nón</b> để xoay hướng nhìn
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <label
                                style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 6,
                                    padding: "5px 10px",
                                    borderRadius: 8,
                                    background: showOneTakeRoute ? "rgba(16, 185, 129, 0.16)" : "#1e293b",
                                    border: `1px solid ${showOneTakeRoute ? "#10b981" : "#334155"}`,
                                    color: showOneTakeRoute ? "#6ee7b7" : "#cbd5e1",
                                    fontSize: 12,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                }}
                            >
                                <input
                                    type="checkbox"
                                    checked={showOneTakeRoute}
                                    onChange={(e) => ctx.updateMetadata({ showOneTakeRoute: e.target.checked })}
                                />
                                <span>🔗 Lộ trình One-Take</span>
                            </label>

                            <button
                                type="button"
                                onClick={() => {
                                    const list = storedCameras();
                                    const nextIdx = list.length + 1;
                                    const newCam: AiSetCamera = {
                                        uid: newCameraUid(),
                                        id: `C${nextIdx}`,
                                        name: `Điểm quay ${nextIdx}`,
                                        x: clamp01(0.3 + (list.length % 5) * 0.1),
                                        y: clamp01(0.35 + (list.length % 4) * 0.1),
                                        yaw: 60,
                                        fov: 55,
                                        pitch: "eye",
                                        action: "",
                                    };
                                    updateCameras([...list, newCam], newCam.uid);
                                }}
                                style={smallBtnStyle}
                            >
                                ➕ Thêm máy
                            </button>

                            <button
                                type="button"
                                onClick={duplicateSelectedCamera}
                                title="Nhân bản camera đang chọn (định danh mới, không mang theo ảnh)"
                                style={smallBtnStyle}
                            >
                                ⧉ Nhân bản {selectedCamera?.id}
                            </button>

                            <button
                                type="button"
                                onClick={removeSelectedCamera}
                                style={{ ...smallBtnStyle, color: "#fca5a5", borderColor: "rgba(239,68,68,0.35)" }}
                            >
                                🗑️ Xóa {selectedCamera?.id}
                            </button>
                        </div>
                    </div>

                    {/* Vùng hiển thị Bản đồ lớn + Lớp phủ SVG nón FOV & lộ trình */}
                    <div
                        style={{
                            flex: 1,
                            minHeight: 0,
                            display: "grid",
                            placeItems: "center",
                            background: "#04070d",
                            border: "1px solid #1e293b",
                            borderRadius: 14,
                            padding: 12,
                            position: "relative",
                            overflow: "hidden",
                        }}
                    >
                        <div
                            ref={mapBoxRef}
                            onClick={handleMapClick}
                            style={{
                                position: "relative",
                                width: "100%",
                                maxWidth: "100%",
                                maxHeight: "100%",
                                aspectRatio: `${mapAspect}`,
                                borderRadius: 10,
                                overflow: "hidden",
                                cursor: "crosshair",
                                boxShadow: "0 16px 48px rgba(0,0,0,0.6)",
                                border: "1px solid #334155",
                                background:
                                    "radial-gradient(circle at 50% 50%, #131c2e 0%, #090e18 100%)",
                            }}
                        >
                            {mapDataUrl ? (
                                <img
                                    src={mapDataUrl}
                                    alt="Bản đồ Phim trường AI"
                                    draggable={false}
                                    style={{
                                        width: "100%",
                                        height: "100%",
                                        objectFit: "fill",
                                        display: "block",
                                        pointerEvents: "none",
                                    }}
                                />
                            ) : (
                                <div
                                    style={{
                                        position: "absolute",
                                        inset: 0,
                                        backgroundImage:
                                            "linear-gradient(to right, rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.08) 1px, transparent 1px)",
                                        backgroundSize: "48px 48px",
                                        display: "flex",
                                        flexDirection: "column",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: 8,
                                        color: "#64748b",
                                        pointerEvents: "none",
                                        padding: 24,
                                        textAlign: "center",
                                    }}
                                >
                                    <span style={{ fontSize: 36 }}>🗺️</span>
                                    <div style={{ fontSize: 14, fontWeight: 700, color: "#cbd5e1" }}>
                                        Chưa có ảnh Bản đồ Mặt bằng 3D
                                    </div>
                                    <div style={{ fontSize: 12, maxWidth: 440, lineHeight: 1.5 }}>
                                        Ở cột trái, hãy bấm <b>✨ Tạo Bản đồ 3D (Flow)</b>, <b>📥 Lấy từ ảnh nối vào</b>, hoặc <b>📂 Tải ảnh từ máy</b>. Bạn vẫn có thể đặt và xoay thử các máy quay C1..CN ngay trên lưới này!
                                    </div>
                                </div>
                            )}

                            {/* La bàn phương hướng chuẩn Bắc ↑ / Đông → */}
                            <div
                                style={{
                                    position: "absolute",
                                    top: 10,
                                    right: 10,
                                    padding: "6px 10px",
                                    borderRadius: 9,
                                    background: "rgba(9, 13, 22, 0.84)",
                                    border: "1px solid rgba(148, 163, 184, 0.3)",
                                    color: "#e2e8f0",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    pointerEvents: "none",
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "center",
                                    gap: 2,
                                    backdropFilter: "blur(4px)",
                                }}
                            >
                                <span style={{ color: "#34d399" }}>Bắc ↑ (0°)</span>
                                <span style={{ color: "#93c5fd" }}>Tây ← • Đông → (90°)</span>
                                <span style={{ color: "#94a3b8", fontSize: 10 }}>Nam ↓ (180°)</span>
                            </div>

                            {/* Lớp phủ SVG tương tác (viewBox 1000 x 1000 chuẩn hóa) */}
                            <svg
                                viewBox={`0 0 ${1000 * mapAspect} 1000`}
                                preserveAspectRatio="none"
                                style={{
                                    position: "absolute",
                                    inset: 0,
                                    width: "100%",
                                    height: "100%",
                                    overflow: "visible",
                                }}
                            >
                                <defs>
                                    <marker
                                        id="aiset-route-arrow"
                                        viewBox="0 0 10 10"
                                        refX="7"
                                        refY="5"
                                        markerWidth="6"
                                        markerHeight="6"
                                        orient="auto-start-reverse"
                                    >
                                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981" />
                                    </marker>
                                </defs>

                                {/* Đường đứt nét lộ trình One-Take C1 -> C2 -> C3... */}
                                {showOneTakeRoute &&
                                    displayCameras.length >= 2 &&
                                    displayCameras.slice(0, -1).map((camA, i) => {
                                        const camB = displayCameras[i + 1];
                                        const x1 = camA.x * 1000 * mapAspect;
                                        const y1 = camA.y * 1000;
                                        const x2 = camB.x * 1000 * mapAspect;
                                        const y2 = camB.y * 1000;
                                        const dx = x2 - x1;
                                        const dy = y2 - y1;
                                        const len = Math.hypot(dx, dy) || 1;
                                        const pad = Math.min(24, len * 0.22);
                                        const sx = x1 + (dx / len) * pad;
                                        const sy = y1 + (dy / len) * pad;
                                        const ex = x2 - (dx / len) * pad;
                                        const ey = y2 - (dy / len) * pad;
                                        return (
                                            <line
                                                key={`route-${camA.uid}-${camB.uid}`}
                                                x1={sx}
                                                y1={sy}
                                                x2={ex}
                                                y2={ey}
                                                stroke="#10b981"
                                                strokeWidth={3.5}
                                                strokeDasharray="10 7"
                                                markerEnd="url(#aiset-route-arrow)"
                                                style={{ pointerEvents: "none" }}
                                            />
                                        );
                                    })}

                                {/* Hình nón góc nhìn (FOV cone) của từng máy quay */}
                                {displayCameras.map((cam, idx) => {
                                    const isSel = cam.uid === selectedCamera?.uid;
                                    const color = CAMERA_COLORS[idx % CAMERA_COLORS.length];
                                    const cx = cam.x * 1000 * mapAspect;
                                    const cy = cam.y * 1000;
                                    const radius = isSel ? 175 : 135;
                                    const centerRad = yawToCanvasRad(cam.yaw);
                                    const halfRad = ((cam.fov / 2) * Math.PI) / 180;
                                    const xStart = cx + Math.cos(centerRad - halfRad) * radius;
                                    const yStart = cy + Math.sin(centerRad - halfRad) * radius;
                                    const xEnd = cx + Math.cos(centerRad + halfRad) * radius;
                                    const yEnd = cy + Math.sin(centerRad + halfRad) * radius;
                                    const tipX = cx + Math.cos(centerRad) * radius;
                                    const tipY = cy + Math.sin(centerRad) * radius;
                                    const largeArc = cam.fov > 180 ? 1 : 0;
                                    const pathD = `M ${cx} ${cy} L ${xStart} ${yStart} A ${radius} ${radius} 0 ${largeArc} 1 ${xEnd} ${yEnd} Z`;

                                    return (
                                        <g key={cam.uid}>
                                            <path
                                                d={pathD}
                                                fill={color}
                                                fillOpacity={isSel ? 0.30 : 0.16}
                                                stroke={isSel ? "#ffffff" : color}
                                                strokeOpacity={isSel ? 0.95 : 0.65}
                                                strokeWidth={isSel ? 2.4 : 1.5}
                                                style={{ pointerEvents: "none" }}
                                            />
                                            <line
                                                x1={cx}
                                                y1={cy}
                                                x2={tipX}
                                                y2={tipY}
                                                stroke={isSel ? "#ffffff" : color}
                                                strokeWidth={isSel ? 2.6 : 1.8}
                                                strokeDasharray={isSel ? undefined : "5 4"}
                                                style={{ pointerEvents: "none" }}
                                            />
                                        </g>
                                    );
                                })}
                            </svg>

                            {/* Nút HTML sắc nét không bị méo tỉ lệ cho Tâm máy quay + Chấm đầu hình nón xoay Yaw + Nhãn phòng */}
                            {displayCameras.map((cam, idx) => {
                                const isSel = cam.uid === selectedCamera?.uid;
                                const color = CAMERA_COLORS[idx % CAMERA_COLORS.length];
                                const radiusPct = isSel ? 17.5 : 13.5;
                                const centerRad = yawToCanvasRad(cam.yaw);
                                // radiusPct tính theo chiều cao; quy đổi sang % chiều rộng theo tỉ lệ ảnh để khớp nón SVG.
                                const tipLeftPct = cam.x * 100 + (Math.cos(centerRad) * radiusPct) / mapAspect;
                                const tipTopPct = cam.y * 100 + Math.sin(centerRad) * radiusPct;
                                const badge = VIEW_BADGE[statuses[idx]];

                                return (
                                    <div key={`pin-${cam.uid}`}>
                                        {/* Chấm đầu hình nón: Kéo thả để xoay trực tiếp hướng ống kính yaw */}
                                        <div
                                            title={`Kéo để xoay hướng ống kính ${cam.id} (${cam.yaw}°)`}
                                            onClick={(e) => e.stopPropagation()}
                                            onPointerDown={(e) => {
                                                e.stopPropagation();
                                                selectCamera(cam.uid);
                                                setDragState({ kind: "yaw", uid: cam.uid });
                                            }}
                                            style={{
                                                position: "absolute",
                                                left: `${tipLeftPct}%`,
                                                top: `${tipTopPct}%`,
                                                transform: "translate(-50%, -50%)",
                                                width: isSel ? 16 : 12,
                                                height: isSel ? 16 : 12,
                                                borderRadius: "50%",
                                                background: isSel ? "#facc15" : color,
                                                border: "2px solid #ffffff",
                                                boxShadow: "0 2px 8px rgba(0,0,0,0.65)",
                                                cursor: "grab",
                                                zIndex: isSel ? 25 : 15,
                                            }}
                                        />

                                        {/* Tâm máy quay Ci: Click để chọn, Kéo thả để đổi vị trí (x, y) */}
                                        <div
                                            title={`${cam.id}: ${cam.name} — Kéo để dời vị trí`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                selectCamera(cam.uid);
                                            }}
                                            onPointerDown={(e) => {
                                                e.stopPropagation();
                                                selectCamera(cam.uid);
                                                setDragState({ kind: "move", uid: cam.uid });
                                            }}
                                            style={{
                                                position: "absolute",
                                                left: `${cam.x * 100}%`,
                                                top: `${cam.y * 100}%`,
                                                transform: "translate(-50%, -50%)",
                                                width: isSel ? 30 : 24,
                                                height: isSel ? 30 : 24,
                                                borderRadius: "50%",
                                                background: color,
                                                border: isSel ? "3px solid #ffffff" : "2px solid rgba(255,255,255,0.85)",
                                                boxShadow: isSel
                                                    ? `0 0 0 3px ${color}88, 0 4px 14px rgba(0,0,0,0.7)`
                                                    : "0 2px 8px rgba(0,0,0,0.6)",
                                                color: "#ffffff",
                                                fontSize: isSel ? 11.5 : 10.5,
                                                fontWeight: 800,
                                                display: "grid",
                                                placeItems: "center",
                                                cursor: "grab",
                                                zIndex: isSel ? 30 : 20,
                                            }}
                                        >
                                            {cam.id}
                                        </div>

                                        {/* Nhãn C1: Tên phòng */}
                                        <div
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                selectCamera(cam.uid);
                                            }}
                                            style={{
                                                position: "absolute",
                                                left: `${cam.x * 100}%`,
                                                top: `calc(${cam.y * 100}% + ${isSel ? 20 : 16}px)`,
                                                transform: "translateX(-50%)",
                                                padding: "2px 8px",
                                                borderRadius: 6,
                                                background: isSel ? "rgba(15, 23, 42, 0.95)" : "rgba(15, 23, 42, 0.80)",
                                                border: `1px solid ${isSel ? "#ffffff" : color}`,
                                                color: "#f8fafc",
                                                fontSize: 11,
                                                fontWeight: 600,
                                                whiteSpace: "nowrap",
                                                cursor: "pointer",
                                                zIndex: isSel ? 29 : 19,
                                                boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
                                            }}
                                        >
                                            {cam.id}: {cam.name}{" "}
                                            <span style={{ color: badge.color }} title={badge.text}>
                                                {badge.icon}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Thanh danh sách C1..CN: trạng thái từng góc, thử lại góc lỗi, sắp xếp thứ tự lộ trình (theo uid) */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            overflowX: "auto",
                            paddingBottom: 2,
                            flexShrink: 0,
                        }}
                    >
                        {displayCameras.map((cam, idx) => {
                            const isSel = cam.uid === selectedCamera?.uid;
                            const color = CAMERA_COLORS[idx % CAMERA_COLORS.length];
                            const st = statuses[idx];
                            const badge = VIEW_BADGE[st];
                            const arrowStyle = (off: boolean) => ({
                                border: "none",
                                background: "#334155",
                                color: "#e2e8f0",
                                borderRadius: 4,
                                fontSize: 10,
                                padding: "1px 5px",
                                cursor: off ? "not-allowed" : "pointer",
                                opacity: off ? 0.4 : 1,
                            });
                            return (
                                <div
                                    key={cam.uid}
                                    onClick={() => selectCamera(cam.uid)}
                                    style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 6,
                                        padding: "6px 10px",
                                        borderRadius: 9,
                                        background: isSel ? "#1e293b" : "#0f172a",
                                        border: isSel ? `1.5px solid ${color}` : "1px solid #1e293b",
                                        cursor: "pointer",
                                        flexShrink: 0,
                                    }}
                                >
                                    <span style={{ width: 10, height: 10, borderRadius: "50%", background: color, display: "inline-block" }} />
                                    <span style={{ fontSize: 12, fontWeight: 700, color: isSel ? "#ffffff" : "#cbd5e1" }}>
                                        {cam.id}: {cam.name}
                                    </span>
                                    <span
                                        style={{ fontSize: 10.5, color: badge.color, fontWeight: 700 }}
                                        title={st === "error" && cam.view?.error ? `Lỗi: ${cam.view.error}` : badge.text}
                                    >
                                        {badge.icon} {badge.text}
                                    </span>
                                    {st === "error" && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                void runCameraViews([cam.uid]);
                                            }}
                                            title={`Thử lại riêng ${cam.id}`}
                                            style={{ ...arrowStyle(false), background: "rgba(239,68,68,0.25)", color: "#fecaca" }}
                                        >
                                            ↻ Thử lại
                                        </button>
                                    )}
                                    {isSel && displayCameras.length > 1 && (
                                        <span style={{ display: "inline-flex", gap: 2, marginLeft: 2 }}>
                                            <button
                                                type="button"
                                                disabled={idx === 0}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    moveCameraOrder(cam.uid, -1);
                                                }}
                                                title="Đẩy lên trước trong lộ trình (ảnh đi theo camera)"
                                                style={arrowStyle(idx === 0)}
                                            >
                                                ◀
                                            </button>
                                            <button
                                                type="button"
                                                disabled={idx === displayCameras.length - 1}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    moveCameraOrder(cam.uid, 1);
                                                }}
                                                title="Đẩy ra sau trong lộ trình (ảnh đi theo camera)"
                                                style={arrowStyle(idx === displayCameras.length - 1)}
                                            >
                                                ▶
                                            </button>
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* ==================== CỘT PHẢI: CHI TIẾT GÓC MÁY, KỊCH BẢN & XUẤT SONG SONG ==================== */}
                <div
                    style={{
                        borderLeft: "1px solid #1e293b",
                        background: "#0b101b",
                        padding: 14,
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                    }}
                >
                    {/* 1. Chỉnh chi tiết máy đang chọn Ci */}
                    {selectedCamera && (
                        <div style={sectionCardStyle}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#34d399" }}>
                                    🎥 Đang chỉnh {selectedCamera.id} ({Math.round(selectedCamera.x * 100)}%, {Math.round(selectedCamera.y * 100)}%)
                                </span>
                                <span style={{ fontSize: 11, color: "#94a3b8" }}>
                                    {compassDirectionVi(selectedCamera.yaw)}
                                </span>
                            </div>

                            {/* Tên phòng / vị trí */}
                            <div>
                                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>Tên phòng / vị trí máy quay</div>
                                <input
                                    type="text"
                                    value={selectedCamera.name}
                                    onChange={(e) => patchSelectedCamera({ name: e.target.value })}
                                    placeholder="Vd: Phòng khách, Hành lang, Bếp..."
                                    style={{
                                        width: "100%",
                                        boxSizing: "border-box",
                                        padding: "7px 10px",
                                        borderRadius: 8,
                                        border: "1px solid #334155",
                                        background: "#090e17",
                                        color: "#f8fafc",
                                        fontSize: 12.5,
                                        outline: "none",
                                    }}
                                />
                            </div>

                            {/* Hướng xoay yaw (0°..360°) */}
                            <div>
                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
                                    <span>Hướng ống kính (yaw): <b style={{ color: "#f8fafc" }}>{selectedCamera.yaw}°</b></span>
                                    <span style={{ display: "flex", gap: 4 }}>
                                        {[
                                            { l: "Bắc 0°", v: 0 },
                                            { l: "Đông 90°", v: 90 },
                                            { l: "Nam 180°", v: 180 },
                                            { l: "Tây 270°", v: 270 },
                                        ].map((q) => (
                                            <button
                                                key={q.v}
                                                type="button"
                                                onClick={() => patchSelectedCamera({ yaw: q.v })}
                                                style={{
                                                    border: "1px solid #334155",
                                                    background: selectedCamera.yaw === q.v ? "#10b981" : "#1e293b",
                                                    color: selectedCamera.yaw === q.v ? "#052e16" : "#cbd5e1",
                                                    borderRadius: 5,
                                                    padding: "1px 5px",
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                    cursor: "pointer",
                                                }}
                                            >
                                                {q.l}
                                            </button>
                                        ))}
                                    </span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={359}
                                    value={normalizeYaw(selectedCamera.yaw)}
                                    onChange={(e) => patchSelectedCamera({ yaw: Number(e.target.value) })}
                                    style={{ width: "100%", accentColor: "#10b981", cursor: "pointer" }}
                                />
                            </div>

                            {/* Tiêu cự fov */}
                            <div>
                                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>Tiêu cự ống kính (FOV)</div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
                                    {FOV_OPTIONS.map((opt) => {
                                        const active = Math.abs(selectedCamera.fov - opt.value) <= 6;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => patchSelectedCamera({ fov: opt.value })}
                                                style={{
                                                    padding: "6px 4px",
                                                    borderRadius: 7,
                                                    border: active ? "1.5px solid #10b981" : "1px solid #334155",
                                                    background: active ? "rgba(16, 185, 129, 0.18)" : "#0f172a",
                                                    color: active ? "#6ee7b7" : "#cbd5e1",
                                                    fontSize: 11,
                                                    fontWeight: 600,
                                                    cursor: "pointer",
                                                }}
                                            >
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Độ cao pitch */}
                            <div>
                                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>Độ cao &amp; góc máy (Pitch)</div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
                                    {PITCH_OPTIONS.map((opt) => {
                                        const active = selectedCamera.pitch === opt.value;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => patchSelectedCamera({ pitch: opt.value as CameraPitchId })}
                                                style={{
                                                    padding: "6px 4px",
                                                    borderRadius: 7,
                                                    border: active ? "1.5px solid #3b82f6" : "1px solid #334155",
                                                    background: active ? "rgba(59, 130, 246, 0.2)" : "#0f172a",
                                                    color: active ? "#93c5fd" : "#cbd5e1",
                                                    fontSize: 10.5,
                                                    fontWeight: 600,
                                                    cursor: "pointer",
                                                }}
                                            >
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Hành động / vị trí nhân vật tại điểm này */}
                            <div>
                                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
                                    Hành động / vị trí nhân vật tại {selectedCamera.id} (tùy chọn)
                                </div>
                                <textarea
                                    rows={2}
                                    value={selectedCamera.action || ""}
                                    onChange={(e) => patchSelectedCamera({ action: e.target.value })}
                                    placeholder='Vd: "Người mẹ quay người vội vã bước về phía cửa hành lang"'
                                    style={{
                                        width: "100%",
                                        boxSizing: "border-box",
                                        padding: "7px 9px",
                                        borderRadius: 8,
                                        border: "1px solid #334155",
                                        background: "#090e17",
                                        color: "#f8fafc",
                                        fontSize: 12,
                                        resize: "vertical",
                                        outline: "none",
                                    }}
                                />
                            </div>

                            {/* Lời thoại (không ảnh hưởng ảnh nền) + trạng thái theo cảnh (có ảnh hưởng ảnh) */}
                            <div>
                                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
                                    Lời thoại tại {selectedCamera.id} (tiếng Việt, "Tên: lời" — đổi thoại không sinh lại ảnh)
                                </div>
                                <textarea
                                    rows={2}
                                    value={selectedCamera.dialogue || ""}
                                    onChange={(e) => patchSelectedCamera({ dialogue: e.target.value })}
                                    placeholder='Vd: "Lan: Anh về rồi à?"'
                                    style={camTextareaStyle}
                                />
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
                                    Trạng thái theo cảnh (cửa mở/đóng, đạo cụ, người ở phòng nào — đổi sẽ làm ảnh thành "cũ")
                                </div>
                                <textarea
                                    rows={2}
                                    value={selectedCamera.sceneState || ""}
                                    onChange={(e) => patchSelectedCamera({ sceneState: e.target.value })}
                                    placeholder='Vd: "cửa phòng ngủ đóng; túi tote kem trên bàn bếp; Minh ở phòng khách"'
                                    style={camTextareaStyle}
                                />
                            </div>

                            {canonicalRefs.length > 0 && (
                                <div>
                                    <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>Ảnh chuẩn khu vực cho {selectedCamera.id}</div>
                                    <select
                                        value={selectedCamera.canonicalRefUid ?? ""}
                                        onChange={(e) => patchSelectedCamera({ canonicalRefUid: e.target.value || undefined })}
                                        style={{ ...camTextareaStyle, padding: "5px 7px", resize: undefined }}
                                    >
                                        <option value="">
                                            Tự chọn {autoRefForSelected ? `(đang dùng: ${refLabel(autoRefForSelected)})` : "(chưa khớp ảnh nào — tên phòng chưa chứa khu vực)"}
                                        </option>
                                        {canonicalRefs.map((r) => (
                                            <option key={r.uid} value={r.uid}>
                                                {refLabel(r)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* Nút riêng cho góc máy đang chọn: sinh (dùng lại nếu đạt) / biến thể mới / Bàn 3D */}
                            <div style={{ fontSize: 11, color: VIEW_BADGE[selectedStatus].color }}>
                                Trạng thái ảnh {selectedCamera.id}: {VIEW_BADGE[selectedStatus].icon} {VIEW_BADGE[selectedStatus].text}
                                {selectedStatus === "error" && selectedCamera.view?.error ? ` — ${selectedCamera.view.error}` : ""}
                                {selectedStatus === "stale" ? " (đầu vào đã đổi, ảnh tốt cũ vẫn giữ tới khi sinh lại)" : ""}
                            </div>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                <button
                                    type="button"
                                    disabled={Boolean(busyTask) || selectedStatus === "pending"}
                                    onClick={() => void runCameraViews([selectedCamera.uid])}
                                    title="Đầu vào không đổi và ảnh còn → dùng lại, không gọi model"
                                    style={{
                                        ...smallBtnStyle,
                                        flex: 1,
                                        padding: "8px 10px",
                                        background: "#1e293b",
                                        borderColor: "#10b981",
                                        color: "#6ee7b7",
                                        opacity: busyTask || selectedStatus === "pending" ? 0.5 : 1,
                                    }}
                                >
                                    {selectedStatus === "pending"
                                        ? "⏳ Đang sinh..."
                                        : selectedStatus === "error"
                                          ? "↻ Thử lại góc này"
                                          : selectedStatus === "ok"
                                            ? "📸 Sinh góc này (đã đạt → dùng lại)"
                                            : "📸 Sinh riêng góc này"}
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(busyTask) || selectedStatus === "pending" || !mapDataUrl}
                                    onClick={() => void runCameraViews([selectedCamera.uid], true)}
                                    title="Bỏ qua bộ nhớ đệm, gọi model tạo bản khác; ảnh hiện tại chuyển vào bản cũ"
                                    style={{ ...smallBtnStyle, padding: "8px 10px", opacity: busyTask || selectedStatus === "pending" ? 0.5 : 1 }}
                                >
                                    🎲 Tạo biến thể mới
                                </button>
                                <button
                                    type="button"
                                    disabled={!cameraViewNode(ctx.getNode, selectedCamera)}
                                    onClick={handleSendToDirectorDesk}
                                    title="Tạo ngay 1 node Bàn đạo diễn 3D nối dây từ ảnh góc máy này để uốn pose khớp xương chi tiết"
                                    style={{
                                        ...smallBtnStyle,
                                        padding: "8px 10px",
                                        borderColor: "rgba(139, 92, 246, 0.55)",
                                        background: "rgba(139, 92, 246, 0.16)",
                                        color: "#ddd6fe",
                                        opacity: cameraViewNode(ctx.getNode, selectedCamera) ? 1 : 0.45,
                                    }}
                                >
                                    🕺 Sang Bàn 3D
                                </button>
                            </div>
                        </div>
                    )}

                    {/* 2. Chế độ Nhân vật & Các Nút Chủ Lực Tốc Độ Cao */}
                    <div style={sectionCardStyle}>
                        <label
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                padding: "8px 10px",
                                borderRadius: 9,
                                background: withCharacter ? "rgba(245, 158, 11, 0.14)" : "#0f172a",
                                border: `1px solid ${withCharacter ? "rgba(245, 158, 11, 0.45)" : "#1f2937"}`,
                                cursor: "pointer",
                            }}
                        >
                            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontSize: 12, fontWeight: 700, color: withCharacter ? "#fcd34d" : "#e2e8f0" }}>
                                    👤 Đặt luôn Nhân vật vào khung chốt One-Take
                                </span>
                                <span style={{ fontSize: 10.5, color: "#94a3b8" }}>
                                    {characterDataUrl
                                        ? `Đang dùng: "${characterLabel}" (ra thẳng người thật trong phòng chỉ 1 bước)`
                                        : "Chưa nạp ảnh Nhân vật (chọn ở cột trái nếu muốn chèn nhân vật đồng nhất)"}
                                </span>
                            </div>
                            <input
                                type="checkbox"
                                checked={withCharacter}
                                onChange={(e) => ctx.updateMetadata({ withCharacter: e.target.checked })}
                            />
                        </label>

                        {/* Nút chủ lực #1: Sinh tất cả — chỉ góc thiếu/cũ/lỗi, góc đạt dùng lại */}
                        <button
                            type="button"
                            disabled={Boolean(busyTask)}
                            onClick={handleGenerateAllCamerasParallel}
                            style={{
                                width: "100%",
                                padding: "11px 14px",
                                borderRadius: 10,
                                border: "none",
                                background: "linear-gradient(135deg, #10b981, #047857)",
                                color: "#ffffff",
                                fontSize: 13.5,
                                fontWeight: 800,
                                cursor: busyTask ? "wait" : "pointer",
                                opacity: busyTask ? 0.65 : 1,
                                boxShadow: "0 6px 18px rgba(16, 185, 129, 0.25)",
                            }}
                        >
                            {needUids.length
                                ? `⚡ Sinh tất cả góc còn thiếu/cũ/lỗi (${needUids.length} góc, song song)`
                                : runningCount
                                  ? `⏳ Đang chạy ${runningCount} góc...`
                                  : `✓ Đủ ${okCount}/${displayCameras.length} góc — bấm sẽ dùng lại, không gọi model`}
                        </button>
                        <div style={{ fontSize: 10.5, color: "#94a3b8" }}>
                            Đạt {okCount}/{displayCameras.length}
                            {runningCount ? ` • đang chạy ${runningCount}` : ""} • Góc đạt được dùng lại; muốn bản khác của 1 góc hãy bấm 🎲 Tạo biến thể mới.
                        </div>

                        {/* Nút #2: Xem nhanh (không model) + Vẽ storyboard AI (dùng model ảnh) */}
                        <div style={{ display: "flex", gap: 6 }}>
                            <button
                                type="button"
                                disabled={Boolean(busyTask)}
                                onClick={() => void handleQuickView()}
                                title="Ghép lưới ảnh góc đã có: số cảnh, hành động, thoại, ô THIẾU ẢNH. Không gọi model."
                                style={{
                                    flex: 1,
                                    padding: "9px 10px",
                                    borderRadius: 9,
                                    border: "1px solid rgba(16, 185, 129, 0.5)",
                                    background: "rgba(16, 185, 129, 0.12)",
                                    color: "#a7f3d0",
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: busyTask ? "wait" : "pointer",
                                    opacity: busyTask ? 0.65 : 1,
                                }}
                            >
                                {busyTask === "quick" ? "⏳ Đang ghép..." : "👁️ Xem nhanh (không model)"}
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(busyTask)}
                                onClick={() => void handleGenerateStoryboard()}
                                style={{
                                    flex: 1,
                                    padding: "9px 10px",
                                    borderRadius: 9,
                                    border: "1px solid #475569",
                                    background: "#1e293b",
                                    color: "#f1f5f9",
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: busyTask ? "wait" : "pointer",
                                    opacity: busyTask ? 0.65 : 1,
                                }}
                            >
                                {busyTask === "storyboard" ? "⏳ Đang vẽ storyboard..." : "✏️ Vẽ storyboard AI (dùng model ảnh)"}
                            </button>
                        </div>
                    </div>

                    {/* 3. Kịch bản Khóa Trục Không Gian (1ms) */}
                    <div style={sectionCardStyle}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "#93c5fd" }}>
                                📝 Kịch bản Khóa Trục Không Gian
                            </span>
                            <div style={{ display: "flex", gap: 4 }}>
                                {manualSegmentsDirty && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setManualSegmentsDirty(false);
                                            ctx.updateMetadata({ segmentPrompts: autoSegmentPrompts });
                                            notify("info", "Đã đồng bộ lại câu lệnh tự biên dịch 1ms từ vị trí máy quay.");
                                        }}
                                        style={{ ...smallBtnStyle, padding: "3px 7px", fontSize: 10.5 }}
                                    >
                                        🔄 Tự đồng bộ
                                    </button>
                                )}
                                <button
                                    type="button"
                                    disabled={Boolean(busyTask) || cameras.length < 2}
                                    onClick={() => void handlePolishPromptsWithAi()}
                                    style={{
                                        ...smallBtnStyle,
                                        padding: "3px 8px",
                                        fontSize: 11,
                                        borderColor: "rgba(59,130,246,0.5)",
                                        background: "rgba(59,130,246,0.16)",
                                        color: "#bfdbfe",
                                    }}
                                >
                                    {busyTask === "polish-llm" ? "⏳ Đang trau chuốt..." : "✨ AI trau chuốt câu lệnh"}
                                </button>
                            </div>
                        </div>

                        <div
                            style={{
                                padding: "8px 10px",
                                borderRadius: 8,
                                background: "#080d17",
                                border: "1px solid #1e293b",
                                fontSize: 11,
                                color: "#94a3b8",
                                lineHeight: 1.48,
                                whiteSpace: "pre-wrap",
                                maxHeight: 120,
                                overflowY: "auto",
                                userSelect: "text",
                            }}
                        >
                            {autoAxisRules}
                        </div>

                        {cameras.length >= 2 && (
                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                {effectiveSegmentPrompts.map((segPrompt, idx) => (
                                    <div key={`seg-${idx}`} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                        <span style={{ fontSize: 11, fontWeight: 700, color: "#cbd5e1" }}>
                                            Chặng {idx + 1}: {cameras[idx]?.id} ({cameras[idx]?.name}) → {cameras[idx + 1]?.id} ({cameras[idx + 1]?.name})
                                        </span>
                                        <textarea
                                            rows={3}
                                            value={segPrompt}
                                            onChange={(e) => {
                                                const copy = [...effectiveSegmentPrompts];
                                                copy[idx] = e.target.value;
                                                setManualSegmentsDirty(true);
                                                ctx.updateMetadata({ segmentPrompts: copy });
                                            }}
                                            style={{
                                                width: "100%",
                                                boxSizing: "border-box",
                                                padding: "6px 8px",
                                                borderRadius: 7,
                                                border: "1px solid #334155",
                                                background: "#090e17",
                                                color: "#e2e8f0",
                                                fontSize: 11.5,
                                                lineHeight: 1.4,
                                                resize: "vertical",
                                                outline: "none",
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 4, 5, 6. Tạo Chuỗi Video One-Take Song Song, Đa Thành Phần 15s & Ghép One-Take (.mp4) */}
                    <div style={{ ...sectionCardStyle, borderColor: "rgba(16, 185, 129, 0.35)" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "#6ee7b7" }}>
                                🎬 Xuất Video Flow &amp; Ghép One-Take
                            </span>
                            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "#94a3b8" }}>
                                <span>Mỗi chặng:</span>
                                <select
                                    value={relaySeconds}
                                    onChange={(e) => ctx.updateMetadata({ relaySeconds: e.target.value })}
                                    style={{
                                        borderRadius: 6,
                                        border: "1px solid #334155",
                                        background: "#0f172a",
                                        color: "#f8fafc",
                                        padding: "2px 6px",
                                        fontSize: 11,
                                    }}
                                >
                                    {["4", "5", "6", "8", "10"].map((s) => (
                                        <option key={s} value={s}>
                                            {s}s
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div style={{ fontSize: 11, color: "#94a3b8" }}>
                            Ảnh góc máy đạt: <b style={{ color: "#f8fafc" }}>{okCount}/{displayCameras.length}</b> • Video chặng đã hoàn tất:{" "}
                            <b style={{ color: "#34d399" }}>{readyRelayVideos.length}</b>
                        </div>

                        {/* Điểm bắt đầu Follow/Relay + im lặng / có thoại */}
                        <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 11, color: "#94a3b8", flexWrap: "wrap" }}>
                            <span>Bắt đầu từ</span>
                            <select
                                value={followStartUid ?? ""}
                                onChange={(e) => ctx.updateMetadata({ followStartUid: e.target.value })}
                                style={{ borderRadius: 6, border: "1px solid #334155", background: "#0f172a", color: "#f8fafc", padding: "2px 6px", fontSize: 11 }}
                            >
                                {cameras.map((c, i) => (
                                    <option key={c.uid} value={c.uid}>
                                        {c.id}: {c.name} ({VIEW_BADGE[statuses[i]].text})
                                    </option>
                                ))}
                            </select>
                            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer", marginLeft: "auto" }}>
                                <input type="checkbox" checked={followSilent} onChange={(e) => ctx.updateMetadata({ followSilent: e.target.checked })} />
                                <span title={hasDialogue ? "Cảnh có lời thoại: mặc định có tiếng nói" : "Không có lời thoại: mặc định im lặng"}>
                                    🔇 Im lặng{hasDialogue ? "" : " (chưa có thoại)"}
                                </span>
                            </label>
                        </div>

                        {/* Nút chủ lực #4a (khuyên dùng): 1 video One-Take chỉ khung đầu của điểm bắt đầu, máy đi theo */}
                        <div style={{ display: "flex", gap: 6, alignItems: "stretch" }}>
                            <button
                                type="button"
                                disabled={Boolean(busyTask) || !followRoute.ok}
                                onClick={handleCreateFollowVideo}
                                title={followRoute.message}
                                style={{
                                    flex: 1,
                                    padding: "10px 12px",
                                    borderRadius: 9,
                                    border: "none",
                                    background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                                    color: "#ffffff",
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: !followRoute.ok || busyTask ? "not-allowed" : "pointer",
                                    opacity: !followRoute.ok || busyTask ? 0.5 : 1,
                                }}
                            >
                                🎥 One-Take đi theo từ khung {followStartLabel} (khuyên dùng)
                            </button>
                            <select
                                value={followSeconds}
                                onChange={(e) => ctx.updateMetadata({ followSeconds: e.target.value })}
                                style={{
                                    borderRadius: 9,
                                    border: "1px solid #334155",
                                    background: "#0f172a",
                                    color: "#f8fafc",
                                    padding: "2px 6px",
                                    fontSize: 11.5,
                                }}
                            >
                                {["8", "10", "12", "15"].map((s) => (
                                    <option key={s} value={s}>
                                        {s}s
                                    </option>
                                ))}
                            </select>
                        </div>
                        {followRoute.message && (
                            <div style={{ fontSize: 10.5, color: followRoute.ok ? "#fbbf24" : "#fca5a5", lineHeight: 1.45 }}>
                                {followRoute.ok ? "" : "Follow: "}
                                {followRoute.message}
                            </div>
                        )}
                        <div style={{ fontSize: 10.5, color: "#94a3b8", lineHeight: 1.45 }}>
                            Chỉ cần ảnh của điểm bắt đầu (kể cả chỉ có 1 ảnh). Không ép khung cuối nên không nhảy bố cục. Muốn thêm góc quay ngược: lấy khung từ chính video này làm tham chiếu, ghi rõ cửa tường nào, đối diện là gì, mấy cánh cửa, rồi cắt sang.
                        </div>

                        {/* Nút #4 (cũ): Chuỗi chặng khung đầu/cuối — thiếu điểm nào báo đúng điểm đó, không nối nhảy qua */}
                        <button
                            type="button"
                            disabled={Boolean(busyTask) || !relayRoute.ok}
                            onClick={handleCreateRelayVideos}
                            style={{
                                width: "100%",
                                padding: "10px 12px",
                                borderRadius: 9,
                                border: "none",
                                background: "rgba(37, 99, 235, 0.14)",
                                color: "#bfdbfe",
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: !relayRoute.ok || busyTask ? "not-allowed" : "pointer",
                                opacity: !relayRoute.ok || busyTask ? 0.5 : 1,
                            }}
                        >
                            🎬 Chuỗi chặng khung đầu/cuối từ {followStartLabel} ({Math.max(0, relayRoute.cameras.length - 1)} chặng, dễ lệch cảnh)
                        </button>
                        {!relayRoute.ok && cameras.length >= 2 && relayRoute.message && (
                            <div style={{ fontSize: 10.5, color: "#fca5a5", lineHeight: 1.45 }}>Relay: {relayRoute.message}</div>
                        )}

                        {/* Nút chủ lực #5: Tạo 1 Video Đa Thành Phần (Flow Ingredients 15s) */}
                        <button
                            type="button"
                            disabled={Boolean(busyTask) || viewNodes.length < 1}
                            onClick={handleCreateIngredientsVideo}
                            style={{
                                width: "100%",
                                padding: "9px 12px",
                                borderRadius: 9,
                                border: "1px solid rgba(59, 130, 246, 0.45)",
                                background: "rgba(37, 99, 235, 0.14)",
                                color: "#bfdbfe",
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: viewNodes.length < 1 || busyTask ? "not-allowed" : "pointer",
                                opacity: viewNodes.length < 1 || busyTask ? 0.5 : 1,
                            }}
                        >
                            🎬 Tạo 1 Video Đa Thành Phần (Flow Ingredients 15s)
                        </button>

                        {/* Nút chủ lực #6: Ghép One-Take Liền Mạch (.mp4) */}
                        <button
                            type="button"
                            disabled={Boolean(busyTask) || readyRelayVideos.length < 2}
                            onClick={() => void handleStitchOneTake()}
                            style={{
                                width: "100%",
                                padding: "10px 12px",
                                borderRadius: 9,
                                border: "1px solid rgba(16, 185, 129, 0.6)",
                                background:
                                    readyRelayVideos.length >= 2
                                        ? "linear-gradient(135deg, #059669, #047857)"
                                        : "#1e293b",
                                color: "#ffffff",
                                fontSize: 12.5,
                                fontWeight: 800,
                                cursor: readyRelayVideos.length < 2 || busyTask ? "not-allowed" : "pointer",
                                opacity: readyRelayVideos.length < 2 || busyTask ? 0.48 : 1,
                            }}
                        >
                            {busyTask === "stitch"
                                ? "⏳ Đang ghép FFmpeg One-Take..."
                                : `🔗 Ghép One-Take Liền Mạch (.mp4) (${readyRelayVideos.length} video sẵn sàng)`}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
