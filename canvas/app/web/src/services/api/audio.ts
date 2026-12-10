import axios from "axios";

import i18n from "@/i18n";
import { audioMimeType, normalizeAudioFormatValue, normalizeAudioSpeedValue, normalizeAudioVoiceValue } from "@/lib/audio-generation";
import { uploadMediaFile, type UploadedFile } from "@/services/file-storage";
import { buildApiUrl, modelOptionName, resolveModelChannel, resolveModelRequestConfig, resolveModelScript, withLocalProxy, type AiConfig } from "@/stores/use-config-store";
import { recordApiCall } from "@/stores/use-api-stats-store";
import { runModelPlugin } from "./model-plugin";

type RequestOptions = { signal?: AbortSignal };
const apiText = (key: string, options?: Record<string, unknown>) => i18n.t(`apiErrors.${key}`, options);

function aiApiUrl(config: AiConfig, path: string) {
    return buildApiUrl(config.baseUrl, path);
}

function aiHeaders(config: AiConfig) {
    return {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
    };
}

export async function requestAudioGeneration(config: AiConfig, prompt: string, options?: RequestOptions): Promise<Blob> {
    const rawModel = config.model || config.audioModel;
    const channel = resolveModelChannel(config, rawModel).name;
    const startedAt = Date.now();
    const requestConfig = resolveModelRequestConfig(config, rawModel);
    const model = requestConfig.model.trim();
    const statModel = model || modelOptionName(rawModel);
    const format = normalizeAudioFormatValue(config.audioFormat);
    const script = resolveModelScript(config, rawModel);
    if (script) {
        try {
            if (!model) throw new Error(apiText("audioModelRequired"));
            if (!requestConfig.baseUrl.trim()) throw new Error(apiText("baseUrlRequired"));
            if (!requestConfig.apiKey.trim()) throw new Error(apiText("apiKeyRequired"));
            const result = await runModelPlugin({
                capability: "audio",
                script,
                config: requestConfig,
                prompt,
                params: { voice: normalizeAudioVoiceValue(config.audioVoice), format, speed: normalizeAudioSpeedValue(config.audioSpeed), instructions: config.audioInstructions.trim(), language: (config.audioLanguage || "").trim() },
                signal: options?.signal,
            });
            const blob = await audioPluginBlob(result, format);
            recordApiCall({ kind: "audio", channel, model: statModel, durationMs: Date.now() - startedAt, ok: true });
            return blob;
        } catch (error) {
            const message = readAxiosError(error, apiText("audioGenerationFailed"));
            recordApiCall({ kind: "audio", channel, model: statModel, durationMs: Date.now() - startedAt, ok: false, error: message });
            throw new Error(message);
        }
    }
    try {
        assertAudioConfig(requestConfig, model);
        const instructions = config.audioInstructions.trim();
        const response = await axios.post<Blob>(
            aiApiUrl(requestConfig, "/audio/speech"),
            {
                model,
                input: prompt,
                voice: normalizeAudioVoiceValue(config.audioVoice),
                response_format: format,
                speed: Number(normalizeAudioSpeedValue(config.audioSpeed)),
                ...(instructions ? { instructions } : {}),
                ...(config.audioLanguage ? { language: config.audioLanguage } : {}),
            },
            { headers: aiHeaders(requestConfig), responseType: "blob", signal: options?.signal },
        );
        await assertAudioBlob(response.data);
        const blob = response.data.type.startsWith("audio/") ? response.data : new Blob([response.data], { type: audioMimeType(format) });
        recordApiCall({ kind: "audio", channel, model: statModel, durationMs: Date.now() - startedAt, ok: true });
        return blob;
    } catch (error) {
        const message = readAxiosError(error, apiText("audioGenerationFailed"));
        recordApiCall({ kind: "audio", channel, model: statModel, durationMs: Date.now() - startedAt, ok: false, error: message });
        throw new Error(message);
    }
}

async function audioPluginBlob(result: unknown, format: string): Promise<Blob> {
    if (result instanceof Blob) return result.type.startsWith("audio/") ? result : new Blob([result], { type: audioMimeType(format) });
    let source = "";
    if (typeof result === "string") source = result;
    else if (result && typeof result === "object") {
        const record = result as Record<string, unknown>;
        source = typeof record.b64_json === "string" ? record.b64_json : typeof record.data === "string" ? record.data : typeof record.url === "string" ? record.url : "";
    }
    if (!source) throw new Error(apiText("scriptNoAudio"));
    const url = source.startsWith("data:") || /^https?:/i.test(source) ? source : `data:${audioMimeType(format)};base64,${source}`;
    const blob = await (await fetch(withLocalProxy(url))).blob();
    return blob.type.startsWith("audio/") ? blob : new Blob([blob], { type: audioMimeType(format) });
}

export async function storeGeneratedAudio(blob: Blob, format = "mp3"): Promise<UploadedFile> {
    const audio = blob.type.startsWith("audio/") ? blob : new Blob([blob], { type: audioMimeType(format) });
    return uploadMediaFile(audio, "audio");
}

function assertAudioConfig(config: AiConfig, model: string) {
    if (!model) throw new Error(apiText("audioModelRequired"));
    if (!config.baseUrl.trim()) throw new Error(apiText("baseUrlRequired"));
    if (!config.apiKey.trim()) throw new Error(apiText("apiKeyRequired"));
    if (config.apiFormat === "gemini") throw new Error(apiText("geminiAudioUnsupported"));
}

async function assertAudioBlob(blob: Blob) {
    if (!blob.type.includes("json")) return;
    let payload: { code?: number; msg?: string; error?: { message?: string } };
    try {
        payload = JSON.parse(await blob.text()) as { code?: number; msg?: string; error?: { message?: string } };
    } catch {
        return;
    }
    if (typeof payload.code === "number" && payload.code !== 0) throw new Error(payload.msg || apiText("audioGenerationFailed"));
    if (payload.error?.message) throw new Error(payload.error.message);
}

function readApiErrorMessage(value: unknown): string {
    if (!value) return "";
    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            const inner = readApiErrorMessage(parsed) || value;
            if (inner === value && typeof parsed === "object" && Object.keys(parsed).length === 0) return "";
            return inner;
        } catch {
            if (/<[a-z][\s\S]*>/i.test(value)) return apiText("htmlError", { preview: `${value.slice(0, 80)}...` });
            return value;
        }
    }
    if (typeof value !== "object") return "";
    const payload = value as { msg?: unknown; message?: unknown; error?: unknown; detail?: unknown };
    const errorMsg =
        typeof payload.error === "string"
            ? payload.error
            : (payload.error as { message?: unknown })?.message;
    return (
        readApiErrorMessage(payload.msg) ||
        readApiErrorMessage(payload.message) ||
        readApiErrorMessage(errorMsg) ||
        readApiErrorMessage(payload.detail) ||
        ""
    );
}

function readAxiosError(error: unknown, fallback: string) {
    if (axios.isCancel(error)) return apiText("requestCanceled");
    if (axios.isAxiosError(error)) {
        if (!error.response && error.code === "ERR_NETWORK") return apiText("requestFailed");
        const responseData = error.response?.data;
        const apiMsg = readApiErrorMessage(responseData);
        if (apiMsg) return apiMsg;
        const statusMsg = statusMessage(error.response?.status, fallback);
        if (statusMsg) return statusMsg;
        return error.message || fallback;
    }
    if (error instanceof DOMException && error.name === "AbortError") return apiText("requestCanceled");
    return error instanceof Error ? readApiErrorMessage(error.message) || error.message : fallback;
}

function statusMessage(status: number | undefined, fallback: string) {
    if (status === 401 || status === 403) return apiText("authenticationFailed");
    if (status === 429) return apiText("rateLimited");
    if (status === 404) return apiText("notFound");
    if (status === 502) return apiText("badGateway");
    if (status === 503) return apiText("serviceBusy");
    return status ? apiText("httpFailed", { status }) : fallback;
}

export type ProviderVoice = { id: string; name: string };

/** Lists the voices of the selected audio model's provider via GET /audio/voices (VoiceStudio style: { voices: [{ voice_id, name }] }). */
export async function fetchProviderVoices(config: AiConfig): Promise<ProviderVoice[]> {
    const requestConfig = resolveModelRequestConfig(config, config.model || config.audioModel);
    if (!requestConfig.baseUrl.trim()) throw new Error(apiText("baseUrlRequired"));
    const response = await axios.get(aiApiUrl(requestConfig, "/audio/voices"), { headers: { Authorization: `Bearer ${requestConfig.apiKey}` }, timeout: 15000 });
    const list: unknown[] = Array.isArray(response.data) ? response.data : response.data?.voices || response.data?.data || [];
    return list.flatMap((item) => {
        if (typeof item === "string") return [{ id: item, name: item }];
        const record = item as Record<string, unknown>;
        const id = String(record?.voice_id ?? record?.id ?? "");
        return id ? [{ id, name: String(record?.name ?? id) }] : [];
    });
}
