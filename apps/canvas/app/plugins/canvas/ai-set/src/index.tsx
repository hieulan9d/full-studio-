import { definePlugin, useEffect, useMemo, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasAgentOp, CanvasNodeContentProps } from "@infinite-canvas/plugin-sdk";
import {
    applyCameraPatches,
    buildQuickViewSheet,
    createBodyPortal,
    extractNodeImageDataUrl,
    generateParallelCameraViews,
    getMapAssets,
    generateStoryboardSheet,
    loadAllUpstreamImages,
    normalizeImageDataUrl,
    pickFlowImageModel,
    resolveReadyDownstreamRelayVideos,
    spawnFollowOneTakeVideo,
    spawnParallelRelayVideos,
    stitchRelayVideosToOneTakeNode,
} from "./media";
import {
    build3dMapGenerationPrompt,
    CAMERA_COLORS,
    compileRelaySegmentPrompts,
    compileSpatialAxisLockRules,
    createDefaultCameras,
    sanitizeRequestCameras,
    SPACE_PRESETS,
    yawToCanvasRad,
} from "./spatial";
import { relabelCameras, findCamera } from "./core/identity";
import { contentIdForDataUrl } from "./core/input-key";
import { cameraViewNode, cameraViewStatus, resolveRoute } from "./core/view-status";
import { AiSetStudioModal } from "./studio-modal";
import type {
    AiSetCamera,
    AiSetCameraResult,
    AiSetCanonicalRef,
    AiSetMetadata,
    AiSetProvider,
    AiSetRequest,
    RunMetrics,
    SpacePresetId,
} from "./types";

/** Ảnh góc máy hiện hành của một uid trên canvas (node ảnh do chính node studio này tạo, không phải "bản cũ"). */
function recoverCameraView(ctx: CanvasNodeContentProps["ctx"], uid: string): AiSetCamera["view"] | undefined {
    const ts = (id: string) => Number(/-(\d{10,})-/.exec(id)?.[1] ?? 0);
    const hit = ctx
        .getNodes()
        .filter(
            (n) =>
                n.type === "image" &&
                n.metadata?.aiSetCameraUid === uid &&
                n.metadata?.status === "success" &&
                typeof n.metadata?.aiSetInputKey === "string" &&
                !/bản cũ/.test(n.title || ""),
        )
        .sort((a, b) => ts(b.id) - ts(a.id))[0];
    if (!hit) return undefined;
    return {
        nodeId: hit.id,
        inputKey: String(hit.metadata!.aiSetInputKey),
        requestId: String(hit.metadata!.aiSetRequestId ?? ""),
        status: "ok",
        at: new Date().toISOString(),
    };
}

function isLikelyCharacterTitle(title: string): boolean {
    return /nhân\s*vật|nhan\s*vat|character|char\b|người|nguoi|diễn\s*viên|hero|person|actor|cô\s*gái|chàng\s*trai|mẹ|bố/i.test(
        title,
    );
}

function AiSetCard({ ctx }: CanvasNodeContentProps) {
    const [open, setOpen] = useState(false);
    const [cardBusy, setCardBusy] = useState<"" | "auto" | "relay" | "follow" | "stitch" | "quick">("");
    const [cardToast, setCardToast] = useState<string>("");
    const autoRunningRef = useRef(false);
    const ctxRef = useRef(ctx);
    ctxRef.current = ctx;

    const meta = (ctx.node.metadata ?? {}) as AiSetMetadata;
    const preset: SpacePresetId = meta.preset && SPACE_PRESETS[meta.preset] ? meta.preset : "interior";
    const presetCfg = SPACE_PRESETS[preset];

    const cameras: AiSetCamera[] = useMemo(
        () => (Array.isArray(meta.cameras) && meta.cameras.length > 0 ? meta.cameras : createDefaultCameras(preset)),
        [meta.cameras, preset],
    );

    const mapDataUrl = typeof meta.mapDataUrl === "string" ? meta.mapDataUrl : "";
    const showRoute = meta.showOneTakeRoute !== false;
    const relaySeconds = typeof meta.relaySeconds === "string" && meta.relaySeconds ? meta.relaySeconds : "6";
    const followSeconds = typeof meta.followSeconds === "string" && meta.followSeconds ? meta.followSeconds : "12";

    const followStartRef = meta.followStartUid;
    const followRoute = resolveRoute({ cameras, startUid: followStartRef, mode: "follow", getNode: ctx.getNode });
    const relayRoute = resolveRoute({ cameras, startUid: followStartRef, mode: "relay", getNode: ctx.getNode });
    const imageCount = cameras.filter((c) => cameraViewNode(ctx.getNode, c)).length;
    const viewSummary = (() => {
        const bad = cameras
            .map((c) => ({ c, st: cameraViewStatus(ctx.getNode, c) }))
            .filter((x) => x.st !== "ok")
            .map((x) => `${x.c.id} ${{ stale: "cũ", missing: "thiếu", error: "lỗi", pending: "đang tạo", ok: "" }[x.st]}`);
        return `${imageCount}/${cameras.length} góc ok${bad.length ? `, ${bad.join(", ")}` : ""}`;
    })();
    const mapAspectOf = async (): Promise<number | undefined> => {
        if (!mapDataUrl) return undefined;
        try {
            return (await getMapAssets(mapDataUrl, meta.mapContentId)).aspect;
        } catch {
            return undefined;
        }
    };
    const readyRelayVideos = resolveReadyDownstreamRelayVideos(ctx, meta);

    // -----------------------------------------------------------------------
    // Tự động hóa tốc độ cao cho AI Agent qua metadata.aiSetRequest (0ms 2D + Promise.all)
    // -----------------------------------------------------------------------
    const aiSetRequest = meta.aiSetRequest as AiSetRequest | undefined;
    const aiSetHandled = typeof meta.aiSetHandled === "string" ? meta.aiSetHandled : "";

    useEffect(() => {
        const reqId = aiSetRequest?.id;
        if (!reqId || reqId === aiSetHandled || autoRunningRef.current) {
            return;
        }

        const reqSnapshot: AiSetRequest = { ...aiSetRequest };
        autoRunningRef.current = true;
        setCardBusy("auto");
        setCardToast("⚡ AI đang dựng Phim trường & bắn góc máy song song...");
        ctxRef.current.updateMetadata({
            aiSetHandled: reqId,
            aiSetResult: { requestId: reqId, status: "running", ok: false, at: new Date().toISOString(), mapReady: false, viewNodeIds: [], videoNodeIds: [] },
        });

        const runAutomation = async () => {
            const currentCtx = ctxRef.current;
            const currentMeta = (currentCtx.node.metadata ?? {}) as AiSetMetadata;

            const activeProvider: AiSetProvider = reqSnapshot.provider === "muse" || (!reqSnapshot.provider && currentMeta.provider === "muse") ? "muse" : "flow";
            const activePreset: SpacePresetId =
                reqSnapshot.preset && SPACE_PRESETS[reqSnapshot.preset]
                    ? reqSnapshot.preset
                    : currentMeta.preset && SPACE_PRESETS[currentMeta.preset]
                        ? currentMeta.preset
                        : "interior";

            let activeMapUrl = typeof currentMeta.mapDataUrl === "string" ? currentMeta.mapDataUrl : "";
            let activeMapNodeId = currentMeta.mapNodeId;
            let activeCharUrl = typeof currentMeta.characterDataUrl === "string" ? currentMeta.characterDataUrl : "";
            let activeCharNodeId = currentMeta.characterNodeId;
            let activeCharLabel = currentMeta.characterLabel || "Nhân vật tham chiếu";

            let viewNodeIds: string[] = [];
            let failedViews: { camId: string; error: string }[] = [];
            let storyboardNodeId: string | undefined = currentMeta.storyboardNodeId;
            let videoNodeIds: string[] = [];
            let cameraResults: AiSetCameraResult[] = [];
            let metrics: RunMetrics | undefined;
            let quickViewNodeId: string | undefined;
            const videoErrors: string[] = [];

            try {
                // 1. Đọc ảnh nối vào nếu yêu cầu hoặc chưa có bản đồ
                if (
                    reqSnapshot.useUpstreamMap ||
                    reqSnapshot.useUpstreamCharacter ||
                    reqSnapshot.upstreamMapNodeId ||
                    reqSnapshot.upstreamCharacterNodeId ||
                    (!activeMapUrl && !reqSnapshot.mapPrompt)
                ) {
                    const upstreams = await loadAllUpstreamImages(currentCtx);
                    if (upstreams.length > 0) {
                        const explicitMap = reqSnapshot.upstreamMapNodeId
                            ? upstreams.find((u) => u.nodeId === reqSnapshot.upstreamMapNodeId)
                            : undefined;
                        const explicitChar = reqSnapshot.upstreamCharacterNodeId
                            ? upstreams.find((u) => u.nodeId === reqSnapshot.upstreamCharacterNodeId)
                            : undefined;

                        // Tự phân biệt thông minh node Nhân vật và node Bản đồ theo tiêu đề hoặc thứ tự
                        const guessedChar =
                            explicitChar ||
                            upstreams.find((u) => u.nodeId !== explicitMap?.nodeId && isLikelyCharacterTitle(u.title)) ||
                            (upstreams.length >= 2 ? upstreams[1] : undefined);

                        const guessedMap =
                            explicitMap ||
                            upstreams.find((u) => u.nodeId !== guessedChar?.nodeId) ||
                            upstreams[0];

                        if ((reqSnapshot.useUpstreamMap !== false || !activeMapUrl) && guessedMap) {
                            const normMap = await normalizeImageDataUrl(guessedMap.dataUrl, 1600, "image/jpeg");
                            activeMapUrl = normMap.dataUrl;
                            activeMapNodeId = guessedMap.nodeId;
                        }

                        if ((reqSnapshot.useUpstreamCharacter || reqSnapshot.withCharacter || explicitChar) && guessedChar) {
                            const normChar = await normalizeImageDataUrl(guessedChar.dataUrl, 1280, "image/jpeg");
                            activeCharUrl = normChar.dataUrl;
                            activeCharNodeId = guessedChar.nodeId;
                            activeCharLabel = guessedChar.title;
                        }
                    }
                }

                // 2. Nếu có mapPrompt và chưa có bản đồ (hoặc yêu cầu sinh mới khi không lấy upstream)
                if (reqSnapshot.mapPrompt?.trim() && (!activeMapUrl || reqSnapshot.useUpstreamMap === false)) {
                    const mapPromptFull = build3dMapGenerationPrompt(activePreset, reqSnapshot.mapPrompt);
                    const flowImgModel = pickFlowImageModel(currentCtx);
                    const mapRes = await currentCtx.ai.generateImage(mapPromptFull, {
                        model: flowImgModel,
                        size: "16:9",
                        count: 1,
                    });
                    const rawMap = mapRes.images?.[0];
                    if (!rawMap) {
                        throw new Error("Không tạo được ảnh Bản đồ 3D từ mapPrompt.");
                    }
                    const normMap = await normalizeImageDataUrl(rawMap, 1600, "image/jpeg");
                    activeMapUrl = normMap.dataUrl;

                    if (reqSnapshot.emitMapNode !== false) {
                        const nodeW = 384;
                        const nodeH = Math.max(200, Math.round((nodeW * normMap.height) / Math.max(1, normMap.width)));
                        const mNodeId = `img-aiset-map-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                        activeMapNodeId = mNodeId;
                        const mapOps: CanvasAgentOp[] = [
                            {
                                type: "add_node",
                                id: mNodeId,
                                nodeType: "image",
                                title: `🗺️ Bản đồ 3D (${SPACE_PRESETS[activePreset].title})`,
                                position: {
                                    x: currentCtx.node.position.x - nodeW - 80,
                                    y: currentCtx.node.position.y,
                                },
                                width: nodeW,
                                height: nodeH,
                                metadata: {
                                    content: rawMap,
                                    prompt: mapPromptFull,
                                    naturalWidth: normMap.width,
                                    naturalHeight: normMap.height,
                                    isAiSetMasterMap: true,
                                    status: "success",
                                },
                            },
                            {
                                type: "connect_nodes",
                                fromNodeId: mNodeId,
                                toNodeId: currentCtx.node.id,
                            },
                        ];
                        currentCtx.applyOps(mapOps);
                    }
                }

                // 3. Chuẩn hóa danh sách máy quay. Request giữ uid + ảnh cũ chỉ khi camera nhập có `uid` hoặc `id`
                //    (nhãn) trùng camera cũ; còn lại là camera mới (uid mới). Không ghép theo vị trí/tên.
                const oldCameras: AiSetCamera[] = Array.isArray(currentMeta.cameras) ? currentMeta.cameras : [];
                let activeCameras: AiSetCamera[];
                if (Array.isArray(reqSnapshot.cameras) && reqSnapshot.cameras.length > 0) {
                    const used = new Set<string>();
                    activeCameras = relabelCameras(
                        sanitizeRequestCameras(reqSnapshot.cameras, activePreset).map((cam, i) => {
                            const inp = reqSnapshot.cameras![i];
                            const prev =
                                (inp.uid && oldCameras.find((o) => o.uid === inp.uid)) ||
                                (inp.id && oldCameras.find((o) => o.id.toLowerCase() === inp.id!.trim().toLowerCase())) ||
                                undefined;
                            if (!prev || used.has(prev.uid)) {
                                // uid gửi lên nhưng camera đó không còn trên node (vd. lần trước chỉ gửi 1 camera):
                                // vẫn giữ uid và tìm lại ảnh góc máy của uid đó trên canvas để dùng lại được.
                                const want = typeof inp.uid === "string" ? inp.uid.trim() : "";
                                if (!want || used.has(want) || oldCameras.some((o) => o.uid === want)) return cam;
                                used.add(want);
                                const view = recoverCameraView(currentCtx, want);
                                return { ...cam, uid: want, ...(view ? { view } : {}) };
                            }
                            used.add(prev.uid);
                            return {
                                ...cam,
                                uid: prev.uid,
                                view: prev.view,
                                previousViewNodeIds: prev.previousViewNodeIds,
                                canonicalRefUid: prev.canonicalRefUid,
                            };
                        }),
                    );
                } else {
                    activeCameras = oldCameras.length > 0 ? oldCameras : createDefaultCameras(activePreset);
                }

                const useCharacter =
                    reqSnapshot.withCharacter !== undefined
                        ? Boolean(reqSnapshot.withCharacter)
                        : Boolean(activeCharUrl);
                const segSeconds = reqSnapshot.seconds?.trim() || relaySeconds || "6";

                // Bản đồ: id nội dung + tỉ lệ (cache theo id, tính 1 lần)
                let mapContentId = currentMeta.mapContentId;
                let mapAspect: number | undefined;
                if (activeMapUrl) {
                    const assets = await getMapAssets(activeMapUrl, activeMapUrl === currentMeta.mapDataUrl ? mapContentId : undefined);
                    mapContentId = assets.contentId;
                    mapAspect = assets.aspect;
                }
                const opts = { aspect: mapAspect };

                // Ảnh chuẩn khu vực từ node ảnh có sẵn (zone = tiêu đề node; hướng 0 nếu không biết)
                let canonicalRefs: AiSetCanonicalRef[] | undefined = currentMeta.canonicalRefs;
                if (reqSnapshot.canonicalRefNodeIds?.length) {
                    const refs = [...(canonicalRefs ?? [])];
                    for (const entry of reqSnapshot.canonicalRefNodeIds) {
                        const spec = typeof entry === "string" ? { nodeId: entry } : entry;
                        const nid = spec?.nodeId;
                        if (!nid) continue;
                        const node = currentCtx.getNode(nid);
                        const img = node ? await extractNodeImageDataUrl(node) : null;
                        if (!node || !img) throw new Error(`Không đọc được ảnh chuẩn từ node ${nid}.`);
                        // tiêu đề node sinh qua canvas có thể kèm tiền tố "【Text 1】" và xuống dòng: bỏ đi
                        const zone = (spec.zone ?? node.title ?? "").replace(/【[^】]*】/g, " ").replace(/\s+/g, " ").trim();
                        const facingYaw = Number.isFinite(spec.facingYaw) ? ((Math.round(spec.facingYaw!) % 360) + 360) % 360 : 0;
                        const old = refs.findIndex((r) => r.sourceNodeId === nid);
                        if (old >= 0) {
                            const r = refs[old];
                            // đã có: chỉ cập nhật khi khu vực/hướng/ảnh đổi (version+1 để các góc dùng nó thành "cũ")
                            const cid = contentIdForDataUrl(img.dataUrl);
                            if (r.zone !== zone || r.facingYaw !== facingYaw || r.contentId !== cid) {
                                refs[old] = { ...r, zone, facingYaw, contentId: cid, version: r.version + 1 };
                            }
                            continue;
                        }
                        refs.push({
                            uid: `ref-${Math.random().toString(36).slice(2, 8)}`,
                            zone,
                            facingYaw,
                            visibleObjects: "",
                            sourceNodeId: nid,
                            sourceKind: "image",
                            contentId: contentIdForDataUrl(img.dataUrl),
                            version: 1,
                            locked: true,
                        });
                    }
                    canonicalRefs = refs;
                }

                // Lưu ngay danh sách camera mới để kết quả từng góc có chỗ ghi vào
                let liveCameras = activeCameras;
                // Luôn đọc camera mới nhất trên node (người dùng có thể kéo/sửa trong modal lúc đang sinh)
                const readStoredCameras = (): AiSetCamera[] => {
                    const c = ctxRef.current;
                    const m = c.getNode(c.node.id)?.metadata?.cameras;
                    return Array.isArray(m) && m.length ? (m as AiSetCamera[]) : liveCameras;
                };
                currentCtx.updateMetadata({
                    cameras: activeCameras,
                    ...(mapContentId ? { mapContentId } : {}),
                    ...(canonicalRefs ? { canonicalRefs } : {}),
                });

                // 4. Sinh góc song song. Góc đã có ảnh đúng khóa đầu vào được dùng lại (không gọi model);
                //    chỉ góc thiếu/cũ/lỗi được sinh, trừ khi newVariant.
                const shouldGenViews =
                    reqSnapshot.generateViews !== undefined
                        ? Boolean(reqSnapshot.generateViews)
                        : !reqSnapshot.quickView && Boolean(reqSnapshot.cameras?.length);

                if (shouldGenViews) {
                    if (!activeMapUrl) {
                        throw new Error("Thiếu ảnh Bản đồ (mapDataUrl) để sinh các góc máy C1..CN.");
                    }
                    const genOut = await generateParallelCameraViews({
                        ctx: currentCtx,
                        mapDataUrl: activeMapUrl,
                        mapContentId,
                        preset: activePreset,
                        cameras: activeCameras,
                        withCharacter: useCharacter,
                        characterDataUrl: activeCharUrl || undefined,
                        canonicalRefs,
                        fixedStructure: currentMeta.fixedStructure,
                        provider: activeProvider,
                        newVariant: reqSnapshot.newVariant,
                        requestId: reqId,
                        getLatestCameras: readStoredCameras,
                        onCameraResult: (r, patch) => {
                            if (!patch) return;
                            ctxRef.current.updateMetadata({ cameras: applyCameraPatches(readStoredCameras(), { [r.uid]: patch }) });
                        },
                    });
                    activeCameras = readStoredCameras();
                    cameraResults = genOut.cameraResults;
                    metrics = genOut.metrics;
                } else {
                    cameraResults = activeCameras.map((c) => {
                        const st = cameraViewStatus(currentCtx.getNode, c);
                        return {
                            uid: c.uid,
                            label: c.id,
                            status: st === "pending" ? "missing" : st,
                            ...(st !== "missing" && c.view?.nodeId ? { nodeId: c.view.nodeId } : {}),
                            ...(c.view?.error ? { error: c.view.error } : {}),
                        } satisfies AiSetCameraResult;
                    });
                }
                viewNodeIds = cameraResults
                    .filter((r) => (r.status === "ok" || r.status === "reused") && r.nodeId)
                    .map((r) => r.nodeId!);
                failedViews = cameraResults
                    .filter((r) => r.status === "error")
                    .map((r) => ({ camId: r.label, error: r.error || "lỗi" }));
                liveCameras = activeCameras;

                // 5a. Xem nhanh: lưới ảnh góc đã có, KHÔNG gọi model
                if (reqSnapshot.quickView) {
                    const q = await buildQuickViewSheet({
                        ctx: ctxRef.current,
                        cameras: activeCameras,
                        existingNodeId: currentMeta.quickViewNodeId,
                    });
                    quickViewNodeId = q.nodeId;
                }

                // 5b. Storyboard AI (dùng model ảnh, khác Xem nhanh)
                if (reqSnapshot.generateStoryboard) {
                    if (!activeMapUrl) {
                        throw new Error("Thiếu ảnh Bản đồ để sinh Storyboard xem trước.");
                    }
                    storyboardNodeId = await generateStoryboardSheet({
                        ctx: currentCtx,
                        mapDataUrl: activeMapUrl,
                        mapContentId,
                        preset: activePreset,
                        cameras: activeCameras,
                        characterDataUrl: useCharacter && activeCharUrl ? activeCharUrl : undefined,
                        existingStoryboardNodeId: storyboardNodeId,
                        provider: activeProvider,
                    });
                }

                const axisLockText = compileSpatialAxisLockRules(activePreset, activeCameras, opts);
                const segmentPrompts = compileRelaySegmentPrompts(activePreset, activeCameras, segSeconds, opts);

                // Điểm bắt đầu Follow/Relay: nhãn hoặc uid; mặc định camera đầu. Không thấy thì báo lỗi, không đoán.
                const startRef = reqSnapshot.followStartCameraId?.trim() || currentMeta.followStartUid;
                let startUid: string | undefined;
                if (startRef) {
                    startUid = findCamera(activeCameras, startRef)?.uid;
                    if (!startUid && (reqSnapshot.createFollowVideo || reqSnapshot.createRelayVideos)) {
                        throw new Error(`Không tìm thấy điểm bắt đầu "${startRef}" trong danh sách camera.`);
                    }
                }
                const silent = reqSnapshot.followSilent ?? currentMeta.followSilent;

                // 6a. Khuyên dùng: 1 video One-Take từ ảnh điểm bắt đầu, máy đi theo sau lưng
                let followVideoNodeId = "";
                const followSecs = reqSnapshot.followSeconds?.trim() || followSeconds;
                if (reqSnapshot.createFollowVideo) {
                    try {
                        followVideoNodeId = spawnFollowOneTakeVideo({
                            ctx: ctxRef.current,
                            cameras: activeCameras,
                            startUid,
                            seconds: followSecs,
                            provider: activeProvider,
                            silent,
                            newVariant: reqSnapshot.newVariant,
                        });
                    } catch (e) {
                        videoErrors.push(e instanceof Error ? e.message : String(e));
                    }
                }

                // 6b. Cũ: chuỗi chặng khung đầu/cuối; không nhảy qua điểm thiếu
                if (reqSnapshot.createRelayVideos) {
                    try {
                        videoNodeIds = spawnParallelRelayVideos({
                            ctx: ctxRef.current,
                            preset: activePreset,
                            cameras: activeCameras,
                            startUid,
                            customSegmentPrompts: segmentPrompts,
                            seconds: segSeconds,
                            provider: activeProvider,
                            aspect: mapAspect,
                            silent,
                            newVariant: reqSnapshot.newVariant,
                        });
                    } catch (e) {
                        videoErrors.push(e instanceof Error ? e.message : String(e));
                    }
                }

                const errors = [...failedViews.map((f) => `${f.camId}: ${f.error}`), ...videoErrors];
                const viewOk = !shouldGenViews || viewNodeIds.length > 0;
                const allOk = viewOk && videoErrors.length === 0;

                ctxRef.current.updateMetadata({
                    preset: activePreset,
                    provider: activeProvider,
                    ...(reqSnapshot.mapPrompt ? { mapPrompt: reqSnapshot.mapPrompt } : {}),
                    ...(activeMapUrl ? { mapDataUrl: activeMapUrl } : {}),
                    ...(mapContentId ? { mapContentId } : {}),
                    ...(activeMapNodeId ? { mapNodeId: activeMapNodeId } : {}),
                    ...(activeCharUrl
                        ? {
                              characterDataUrl: activeCharUrl,
                              characterNodeId: activeCharNodeId,
                              characterLabel: activeCharLabel,
                          }
                        : {}),
                    withCharacter: useCharacter,
                    ...(startUid ? { followStartUid: startUid } : {}),
                    ...(silent !== undefined ? { followSilent: silent } : {}),
                    axisLockText,
                    segmentPrompts,
                    relaySeconds: segSeconds,
                    ...(storyboardNodeId ? { storyboardNodeId } : {}),
                    ...(quickViewNodeId ? { quickViewNodeId } : {}),
                    ...(videoNodeIds.length ? { relayVideoNodeIds: videoNodeIds } : {}),
                    ...(followVideoNodeId ? { followVideoNodeId, followSeconds: followSecs } : {}),
                    aiSetResult: {
                        requestId: reqId,
                        status: allOk ? "done" : "error",
                        ok: allOk,
                        at: new Date().toISOString(),
                        mapReady: Boolean(activeMapUrl),
                        ...(activeMapNodeId ? { mapNodeId: activeMapNodeId } : {}),
                        viewNodeIds,
                        ...(storyboardNodeId ? { storyboardNodeId } : {}),
                        ...(quickViewNodeId ? { quickViewNodeId } : {}),
                        videoNodeIds: followVideoNodeId ? [followVideoNodeId, ...videoNodeIds] : videoNodeIds,
                        cameraResults,
                        ...(metrics ? { metrics } : {}),
                        ...(failedViews.length ? { failedCameraIds: failedViews.map((f) => f.camId) } : {}),
                        ...(errors.length ? { errors } : {}),
                        ...(!allOk ? { error: errors[0] || "Không tạo được góc máy nào." } : {}),
                    },
                });
                const okCount = cameraResults.filter((r) => r.status === "ok" || r.status === "reused").length;
                setCardToast(
                    allOk
                        ? `✅ Hoàn tất: ${okCount}/${activeCameras.length} góc${followVideoNodeId ? ", 1 video One-Take đi theo" : ""}${videoNodeIds.length ? `, ${videoNodeIds.length} video chặng` : ""}${failedViews.length ? ` (lỗi: ${failedViews.map((f) => f.camId).join(", ")})` : ""}`
                        : `⚠️ ${errors[0] || "Không tạo được góc máy nào."}`,
                );
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                ctxRef.current.updateMetadata({
                    aiSetResult: {
                        requestId: reqId,
                        status: "error",
                        ok: false,
                        at: new Date().toISOString(),
                        mapReady: Boolean(activeMapUrl),
                        viewNodeIds,
                        ...(storyboardNodeId ? { storyboardNodeId } : {}),
                        videoNodeIds,
                        cameraResults,
                        ...(metrics ? { metrics } : {}),
                        ...(failedViews.length ? { failedCameraIds: failedViews.map((f) => f.camId) } : {}),
                        error: msg,
                    },
                });
                setCardToast(`⚠️ Lỗi: ${msg}`);
            } finally {
                autoRunningRef.current = false;
                setCardBusy("");
            }
        };

        void runAutomation();
    }, [aiSetRequest, aiSetHandled]);

    // Nút nhanh trên thẻ Node: 1 video One-Take chỉ từ ảnh điểm bắt đầu (khuyên dùng)
    const handleQuickFollowVideo = () => {
        if (cardBusy) return;
        setCardBusy("follow");
        try {
            const start = followRoute.cameras[0];
            const vidId = spawnFollowOneTakeVideo({
                ctx,
                cameras,
                startUid: followStartRef,
                seconds: followSeconds,
                silent: meta.followSilent,
            });
            ctx.updateMetadata({ followVideoNodeId: vidId, followSeconds });
            setCardToast(`✅ Đã tạo video One-Take ${followSeconds}s đi theo từ ${start?.id ?? "điểm đầu"}!`);
        } catch (err) {
            setCardToast(`⚠️ ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setCardBusy("");
        }
    };

    // Nút nhanh: Xem nhanh (lưới ảnh góc đã có, không gọi model)
    const handleQuickView = async () => {
        if (cardBusy) return;
        setCardBusy("quick");
        try {
            const prevId = meta.quickViewNodeId;
            const { nodeId, missingLabels } = await buildQuickViewSheet({ ctx, cameras, existingNodeId: prevId });
            ctx.updateMetadata({ quickViewNodeId: nodeId });
            setCardToast(missingLabels.length ? `✅ Xem nhanh xong, thiếu ảnh ${missingLabels.join(", ")}` : "✅ Đã tạo Xem nhanh (không dùng model)!");
        } catch (err) {
            setCardToast(`⚠️ ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setCardBusy("");
        }
    };

    // Nút nhanh trên thẻ Node: Tạo đồng loạt chuỗi Video Flow One-Take (Relay Frames)
    const handleQuickRelayVideos = async () => {
        if (cardBusy) return;
        setCardBusy("relay");
        try {
            const aspect = await mapAspectOf();
            const segPrompts = compileRelaySegmentPrompts(preset, cameras, relaySeconds, { aspect });
            const vidIds = spawnParallelRelayVideos({
                ctx,
                preset,
                cameras,
                startUid: followStartRef,
                customSegmentPrompts: segPrompts,
                seconds: relaySeconds,
                aspect,
                silent: meta.followSilent,
            });
            ctx.updateMetadata({ relayVideoNodeIds: vidIds, segmentPrompts: segPrompts });
            setCardToast(`✅ Đã bắn song song ${vidIds.length} chặng Video Flow!`);
        } catch (err) {
            setCardToast(`⚠️ ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setCardBusy("");
        }
    };

    // Nút nhanh trên thẻ Node: Ghép One-Take (.mp4)
    const handleQuickStitch = async () => {
        if (cardBusy) return;
        setCardBusy("stitch");
        setCardToast(`⏳ Đang ghép ${readyRelayVideos.length} video thành 1 file .mp4...`);
        try {
            const { nodeId } = await stitchRelayVideosToOneTakeNode(ctx, readyRelayVideos);
            ctx.updateMetadata({ stitchedVideoNodeId: nodeId });
            setCardToast("✅ Đã tạo node Video One-Take Hoàn Chỉnh (.mp4)!");
        } catch (err) {
            setCardToast(`⚠️ ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setCardBusy("");
        }
    };

    const stopEvents = {
        onMouseDown: (e: { stopPropagation: () => void }) => e.stopPropagation(),
        onPointerDown: (e: { stopPropagation: () => void }) => e.stopPropagation(),
    };

    return (
        <>
            <div
                style={{
                    height: "100%",
                    width: "100%",
                    borderRadius: 16,
                    background: ctx.theme.node.fill,
                    color: ctx.theme.node.text,
                    padding: 14,
                    boxSizing: "border-box",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: 10,
                    overflow: "hidden",
                }}
            >
                {/* Tiêu đề & Preset đang chọn */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                        <div
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: 10,
                                display: "grid",
                                placeItems: "center",
                                fontSize: 18,
                                background: "rgba(16, 185, 129, 0.16)",
                                border: "1px solid rgba(16, 185, 129, 0.4)",
                                flexShrink: 0,
                            }}
                        >
                            🏠
                        </div>
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.25 }}>🏠 Phim trường AI</div>
                            <div
                                style={{
                                    fontSize: 11.5,
                                    color: ctx.theme.node.muted,
                                    marginTop: 2,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {presetCfg.icon} {presetCfg.title}
                            </div>
                        </div>
                    </div>

                    <div
                        style={{
                            padding: "3px 8px",
                            borderRadius: 999,
                            background: "rgba(16, 185, 129, 0.14)",
                            border: "1px solid rgba(16, 185, 129, 0.35)",
                            color: "#10b981",
                            fontSize: 10.5,
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                            flexShrink: 0,
                        }}
                    >
                        {cameras.length} máy • {imageCount} ảnh
                    </div>
                </div>

                {/* Preview thu nhỏ của Bản đồ mặt bằng + các chấm máy quay C1..CN & đường nối lộ trình */}
                <div
                    onClick={(e) => {
                        e.stopPropagation();
                        if (!cardBusy) setOpen(true);
                    }}
                    title="Bấm để mở Phim trường AI toàn màn hình (0ms)"
                    style={{
                        flex: 1,
                        minHeight: 110,
                        borderRadius: 11,
                        overflow: "hidden",
                        position: "relative",
                        border: `1px solid ${ctx.theme.node.stroke}`,
                        background: "#0b1120",
                        cursor: "pointer",
                    }}
                >
                    {mapDataUrl ? (
                        <img
                            src={mapDataUrl}
                            alt="Preview Bản đồ Phim trường"
                            draggable={false}
                            style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                display: "block",
                                opacity: 0.9,
                            }}
                        />
                    ) : (
                        <div
                            style={{
                                position: "absolute",
                                inset: 0,
                                backgroundImage:
                                    "linear-gradient(to right, rgba(148,163,184,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.10) 1px, transparent 1px)",
                                backgroundSize: "24px 24px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                padding: 10,
                                textAlign: "center",
                                color: "#94a3b8",
                                fontSize: 11,
                            }}
                        >
                            Chưa có ảnh Bản đồ • Bấm mở Studio để tạo 3D hoặc lấy ảnh nối vào
                        </div>
                    )}

                    {/* Lớp phủ SVG thu nhỏ hiển thị nón máy quay C1..CN và đường lộ trình One-Take */}
                    <svg
                        viewBox="0 0 300 160"
                        preserveAspectRatio="none"
                        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
                    >
                        {showRoute &&
                            cameras.length >= 2 &&
                            cameras.slice(0, -1).map((a, idx) => {
                                const b = cameras[idx + 1];
                                return (
                                    <line
                                        key={`mini-r-${idx}`}
                                        x1={a.x * 300}
                                        y1={a.y * 160}
                                        x2={b.x * 300}
                                        y2={b.y * 160}
                                        stroke="#10b981"
                                        strokeWidth={2}
                                        strokeDasharray="5 4"
                                    />
                                );
                            })}

                        {cameras.map((cam, idx) => {
                            const color = CAMERA_COLORS[idx % CAMERA_COLORS.length];
                            const cx = cam.x * 300;
                            const cy = cam.y * 160;
                            const r = 24;
                            const rad = yawToCanvasRad(cam.yaw);
                            const half = ((cam.fov / 2) * Math.PI) / 180;
                            const x1 = cx + Math.cos(rad - half) * r;
                            const y1 = cy + Math.sin(rad - half) * r;
                            const x2 = cx + Math.cos(rad + half) * r;
                            const y2 = cy + Math.sin(rad + half) * r;
                            return (
                                <g key={`mini-c-${cam.id}`}>
                                    <path
                                        d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`}
                                        fill={color}
                                        fillOpacity={0.32}
                                        stroke={color}
                                        strokeWidth={1.1}
                                    />
                                    <circle cx={cx} cy={cy} r={6.5} fill={color} stroke="#ffffff" strokeWidth={1.4} />
                                    <text
                                        x={cx}
                                        y={cy + 2.4}
                                        textAnchor="middle"
                                        fill="#ffffff"
                                        fontSize="6.5"
                                        fontWeight="bold"
                                    >
                                        {cam.id}
                                    </text>
                                </g>
                            );
                        })}
                    </svg>

                    <div
                        style={{
                            position: "absolute",
                            top: 6,
                            right: 7,
                            padding: "2px 6px",
                            borderRadius: 5,
                            background: "rgba(9, 13, 22, 0.78)",
                            color: "#6ee7b7",
                            fontSize: 9.5,
                            fontWeight: 700,
                        }}
                    >
                        Bắc ↑ • Đông →
                    </div>
                </div>

                <div
                    style={{ fontSize: 11, color: ctx.theme.node.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                    title={viewSummary}
                >
                    {viewSummary}
                </div>

                {cardToast && (
                    <div
                        style={{
                            fontSize: 11,
                            color: cardToast.startsWith("⚠️") ? "#f87171" : "#10b981",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                        title={cardToast}
                    >
                        {cardToast}
                    </div>
                )}

                {/* Các nút thao tác nhanh ngay trên thẻ Node */}
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {(imageCount >= 1 || readyRelayVideos.length >= 2) && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {imageCount >= 1 && (
                                <button
                                    type="button"
                                    disabled={Boolean(cardBusy) || !followRoute.ok}
                                    {...stopEvents}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleQuickFollowVideo();
                                    }}
                                    title={followRoute.ok ? "Khuyên dùng: 1 video liền từ ảnh điểm đầu, máy đi theo sau lưng qua mọi điểm, không nhảy cảnh" : followRoute.message}
                                    style={{
                                        flex: 1,
                                        padding: "7px 8px",
                                        borderRadius: 8,
                                        border: "1px solid rgba(37, 99, 235, 0.6)",
                                        background: "rgba(37, 99, 235, 0.18)",
                                        color: ctx.theme.node.text,
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: cardBusy ? "wait" : "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: 4,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    <span>🎥 One-Take đi theo</span>
                                </button>
                            )}
                            {imageCount >= 2 && (
                                <button
                                    type="button"
                                    disabled={Boolean(cardBusy) || !relayRoute.ok}
                                    title={relayRoute.ok ? "Chuỗi chặng khung đầu/cuối" : relayRoute.message}
                                    {...stopEvents}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        void handleQuickRelayVideos();
                                    }}
                                    style={{
                                        flex: 1,
                                        padding: "7px 8px",
                                        borderRadius: 8,
                                        border: `1px solid ${ctx.theme.node.stroke}`,
                                        background: ctx.theme.node.panel,
                                        color: ctx.theme.node.text,
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: cardBusy ? "wait" : "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: 4,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    <span>🎬 Chuỗi chặng</span>
                                </button>
                            )}

                            {imageCount >= 1 && (
                                <button
                                    type="button"
                                    disabled={Boolean(cardBusy)}
                                    title="Xem nhanh: ghép lưới ảnh góc đã có, không gọi model"
                                    {...stopEvents}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        void handleQuickView();
                                    }}
                                    style={{
                                        flex: 1,
                                        padding: "7px 8px",
                                        borderRadius: 8,
                                        border: `1px solid ${ctx.theme.node.stroke}`,
                                        background: ctx.theme.node.panel,
                                        color: ctx.theme.node.text,
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: cardBusy ? "wait" : "pointer",
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    <span>👁 Xem nhanh</span>
                                </button>
                            )}

                            {readyRelayVideos.length >= 2 && (
                                <button
                                    type="button"
                                    disabled={Boolean(cardBusy)}
                                    {...stopEvents}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        void handleQuickStitch();
                                    }}
                                    style={{
                                        flex: 1,
                                        padding: "7px 8px",
                                        borderRadius: 8,
                                        border: "1px solid rgba(16, 185, 129, 0.55)",
                                        background: "rgba(16, 185, 129, 0.16)",
                                        color: "#10b981",
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: cardBusy ? "wait" : "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: 4,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    <span>
                                        {cardBusy === "stitch" ? "⏳ Đang ghép..." : "🔗 Ghép One-Take (.mp4)"}
                                    </span>
                                </button>
                            )}
                        </div>
                    )}

                    <button
                        type="button"
                        disabled={cardBusy === "auto"}
                        {...stopEvents}
                        onClick={(e) => {
                            e.stopPropagation();
                            setOpen(true);
                        }}
                        style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: 10,
                            border: "none",
                            background: "#10b981",
                            color: "#ffffff",
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: cardBusy === "auto" ? "wait" : "pointer",
                            opacity: cardBusy === "auto" ? 0.75 : 1,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 7,
                        }}
                    >
                        <span>🗺️</span>
                        <span>
                            {cardBusy === "auto" ? "Đang chạy tự động Phim trường AI..." : "Mở Phim trường AI"}
                        </span>
                    </button>
                </div>
            </div>

            {open && createBodyPortal(<AiSetStudioModal ctx={ctx} onClose={() => setOpen(false)} />, `ai-set-${ctx.node.id}`)}
        </>
    );
}

export default definePlugin({
    id: "ai-set",
    name: "Phim trường AI",
    version: "1.0.0",
    description:
        "Phim trường AI 2D tốc độ 0ms: dựng mặt bằng không gian 3D, đặt nhiều máy quay C1..CN khóa cứng trục không gian, bắn song song khung chốt & chuỗi video One-Take trên Google Flow, ghép .mp4 liền mạch",
    nodes: [
        {
            type: "ai-set:studio",
            title: "Phim trường AI",
            icon: "🏠",
            description: "Bàn điều phối không gian nhiều phòng, lộ trình máy quay C1..CN & One-Take song song",
            defaultSize: { width: 360, height: 310 },
            defaultMetadata: {
                preset: "interior",
                showOneTakeRoute: true,
                withCharacter: true,
                emitMapNodeOnGenerate: true,
                relaySeconds: "6",
            },
            minimapColor: "#10b981",
            hidePanel: true,
            Content: AiSetCard,
        },
    ],
});
