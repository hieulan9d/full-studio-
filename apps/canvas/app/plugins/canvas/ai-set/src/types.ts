export type SpacePresetId = "interior" | "military" | "exterior";

export type CameraPitchId = "eye" | "high" | "low";

/** Ảnh hiện hành của 1 camera (lưu trong metadata, chỉ tham chiếu node). */
export type CameraViewRecord = {
    nodeId?: string;
    /** Khóa đầu vào lúc tạo ảnh này (core/input-key.ts). */
    inputKey?: string;
    requestId?: string;
    status: "ok" | "error" | "pending";
    error?: string;
    at: string;
};

/** Trạng thái tính ra (không lưu): stale = có ảnh nhưng đầu vào hiện tại đã khác. */
export type CameraViewStatus = "ok" | "stale" | "missing" | "error" | "pending";

export type AiSetCamera = {
    /** Định danh ổn định (cam-xxxxxx), cấp 1 lần, không đổi khi kéo/sắp xếp; nhân bản cấp uid mới. */
    uid: string;
    /** Chỉ là nhãn hiển thị C1..Cn, luôn đánh lại theo thứ tự (relabelCameras). */
    id: string;
    name: string;
    /** Tọa độ chuẩn hóa ngang trên bản đồ: 0..1 (Trái=Tây -> Phải=Đông) */
    x: number;
    /** Tọa độ chuẩn hóa dọc trên bản đồ: 0..1 (Trên=Bắc -> Dưới=Nam) */
    y: number;
    /** Hướng nhìn ống kính: 0° = Bắc (-Y), 90° = Đông (+X), 180° = Nam (+Y), 270° = Tây (-X) */
    yaw: number;
    /** Góc mở ống kính (độ): 75 (Rộng 24mm) | 55 (Vừa 35mm) | 40 (Cận 50mm) */
    fov: number;
    /** Độ cao / góc chúc ngẩng máy quay */
    pitch: CameraPitchId;
    /** Hành động / vị trí nhân vật tại điểm này (tùy chọn) */
    action?: string;
    /** Lời thoại của cảnh (tiếng Việt, nên ghi "Tên: lời"). Không ảnh hưởng ảnh nền. */
    dialogue?: string;
    /** Trạng thái theo cảnh: cửa mở/đóng, đạo cụ, người đang ở phòng nào… */
    sceneState?: string;
    /** Chọn tay ảnh chuẩn khu vực (uid trong AiSetMetadata.canonicalRefs). */
    canonicalRefUid?: string;
    view?: CameraViewRecord;
    /** Node ảnh bản cũ / kết quả đến muộn (không phải ảnh hiện hành). */
    previousViewNodeIds?: string[];
};

/** Ảnh chuẩn khu vực: khóa bố cục cho các góc nhìn cùng vùng, gần cùng hướng. */
export type AiSetCanonicalRef = {
    uid: string;
    /** Tên khu vực (vd "bếp", "phòng khách"); so với tên camera để chọn. */
    zone: string;
    /** Hướng nhìn của ảnh chuẩn (độ, 0=Bắc). */
    facingYaw: number;
    visibleObjects: string;
    sourceNodeId: string;
    sourceKind: "image" | "video-frame";
    contentId: string;
    version: number;
    locked: boolean;
    note?: string;
};

export type AiSetRequestCameraInput = {
    /** Giữ uid để không mất ảnh cũ khi gửi lại; thiếu thì cấp mới. */
    uid?: string;
    id?: string;
    name?: string;
    x: number;
    y: number;
    yaw: number;
    fov?: number;
    pitch?: string;
    action?: string;
    dialogue?: string;
    sceneState?: string;
};

/** Kênh tạo: "flow" (mặc định, video khung đầu/cuối, tối đa 10 ảnh) hoặc "muse" (ảnh tối đa 4 tham chiếu, video chỉ khung đầu, ≤10s). */
export type AiSetProvider = "flow" | "muse";

export type AiSetRequest = {
    provider?: AiSetProvider;
    id: string;
    preset?: SpacePresetId;
    mapPrompt?: string;
    emitMapNode?: boolean;
    useUpstreamMap?: boolean;
    useUpstreamCharacter?: boolean;
    upstreamMapNodeId?: string;
    upstreamCharacterNodeId?: string;
    withCharacter?: boolean;
    cameras?: AiSetRequestCameraInput[];
    generateViews?: boolean;
    generateStoryboard?: boolean;
    /** Khuyên dùng: 1 video One-Take chỉ từ khung đầu C1, máy đi theo sau lưng qua mọi điểm (không ép khung cuối). */
    createFollowVideo?: boolean;
    /** Số giây cho video đi theo (mặc định "12"; Flow 3–15, Muse 1–10). */
    followSeconds?: string;
    /** Cũ: chuỗi chặng khung đầu/cuối Fi→Fi+1; dễ nhảy bố cục vì các khung chốt vẽ riêng không khớp nhau. */
    createRelayVideos?: boolean;
    createIngredientsVideo?: boolean;
    seconds?: string;
    /** Điểm bắt đầu Follow/Relay: nhãn C# hoặc uid. Mặc định camera đầu tiên. */
    followStartCameraId?: string;
    /** true = video không lời (giữ NO_TALK) kể cả khi cảnh có thoại. */
    followSilent?: boolean;
    /** Bỏ qua bộ nhớ đệm, tạo biến thể mới. */
    newVariant?: boolean;
    /** Xem nhanh: ghép lưới ảnh góc đã có, không gọi model. */
    quickView?: boolean;
    /** Node ảnh có sẵn trên Canvas dùng làm ảnh chuẩn khu vực. */
    /** Ảnh chuẩn khu vực từ node ảnh có sẵn: id node (zone = tiêu đề node, hướng 0°) hoặc
     *  { nodeId, zone?, facingYaw? } để ghi rõ khu vực và hướng nhìn thật của ảnh (nên dùng: ảnh nhìn Nam mà ghi 0° sẽ không khớp camera nhìn Nam). */
    canonicalRefNodeIds?: (string | { nodeId: string; zone?: string; facingYaw?: number })[];
};

export type AiSetCameraResult = {
    uid: string;
    label: string;
    status: "ok" | "reused" | "error" | "missing" | "stale";
    nodeId?: string;
    error?: string;
    /** Ảnh tham chiếu bị loại vì vượt giới hạn provider (kèm lý do). */
    droppedRefs?: string[];
};

export type RunMetrics = {
    prepMs: number;
    /** Thời gian có ít nhất 1 lời gọi provider đang chờ (hợp các khoảng, không cộng dồn song song). */
    providerWaitMs: number;
    firstResultMs?: number;
    totalMs: number;
    requests: number;
    reused: number;
    deduped: number;
    retries: number;
};

export type AiSetResult = {
    /** id của aiSetRequest tương ứng, để agent đối chiếu kết quả. */
    requestId?: string;
    /** running = đang chạy; done = xong; error = lỗi. */
    status?: "running" | "done" | "error";
    ok: boolean;
    at: string;
    mapReady: boolean;
    mapNodeId?: string;
    viewNodeIds: string[];
    storyboardNodeId?: string;
    quickViewNodeId?: string;
    videoNodeIds: string[];
    /** Các góc máy sinh ảnh thất bại (khi thành công một phần). */
    failedCameraIds?: string[];
    errors?: string[];
    error?: string;
    cameraResults?: AiSetCameraResult[];
    metrics?: RunMetrics;
};

export type AiSetMetadata = {
    provider?: AiSetProvider;
    preset?: SpacePresetId;
    mapPrompt?: string;
    mapDataUrl?: string;
    mapNodeId?: string;
    characterDataUrl?: string;
    characterNodeId?: string;
    characterLabel?: string;
    withCharacter?: boolean;
    showOneTakeRoute?: boolean;
    emitMapNodeOnGenerate?: boolean;
    cameras?: AiSetCamera[];
    selectedCameraId?: string;
    /** ID nội dung bản đồ, tính 1 lần khi nhập/thay bản đồ (contentIdForDataUrl). */
    mapContentId?: string;
    canonicalRefs?: AiSetCanonicalRef[];
    /** Cấu trúc cố định: vị trí cửa, vòm, cửa sổ… (khác trạng thái theo cảnh). */
    fixedStructure?: string;
    followStartUid?: string;
    followSilent?: boolean;
    axisLockText?: string;
    segmentPrompts?: string[];
    relaySeconds?: string;
    storyboardNodeId?: string;
    quickViewNodeId?: string;
    relayVideoNodeIds?: string[];
    followVideoNodeId?: string;
    followSeconds?: string;
    stitchedVideoNodeId?: string;
    aiSetRequest?: AiSetRequest;
    aiSetHandled?: string;
    aiSetResult?: AiSetResult;
};

export type UpstreamImageItem = {
    nodeId: string;
    title: string;
    dataUrl: string;
    width: number;
    height: number;
};
