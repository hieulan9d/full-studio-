/**
 * Infinite Canvas model request script: video Muse (muse2api) qua API JSON.
 * API ngoài (muse2api gốc) chỉ nhận JSON ở POST /v1/videos, không nhận multipart như canvas gửi mặc định
 * (lỗi "body: Input should be a valid dictionary or object to extract fields from").
 * Muse tối đa 10 giây; chỉ dùng ảnh tham chiếu ĐẦU TIÊN làm khung hình đầu.
 * model: muse-video
 */
async function museVideo({ prompt, images, params, model, http, poll }) {
  const p = params || {};
  const seconds = Math.min(10, Math.max(1, Math.round(+p.seconds || 6)));
  const text = String(prompt)
    .replace(/^Nhãn ảnh tham chiếu:[^\n]*\n+/, "")
    .replace(/【[^】\n]*】\s*/g, "")
    .replace(/Ảnh (\d+)(?: \([^)\n]*\))?/g, "ảnh tham chiếu");

  const body = { model: String(model || "muse-video").split("::").pop(), prompt: text, seconds };
  if (p.size) body.size = String(p.size);
  const first = (images || [])[0];
  if (first) body.image = first;

  const created = await http.post("/videos", body);
  const id = created && created.id;
  if (!id) throw new Error("Muse không trả về mã tác vụ video");

  const urlOf = (t) => (t && (t.url || t.video_url || (t.result && t.result.url))) || "";
  const done = await poll(
    () => http.get(`/videos/${id}`),
    (t) => {
      const status = String((t && t.status) || "").toLowerCase();
      if (/fail|error|cancel/.test(status)) throw new Error((t.error && (t.error.message || t.error)) || "Muse tạo video thất bại");
      return urlOf(t) && /complete|success|done|finish|succeed/.test(status) ? t : null;
    },
    { intervalMs: 4000, timeoutMs: 600000 },
  );

  const url = urlOf(done);
  try {
    const blob = await http.get(url, { responseType: "blob" });
    if (blob instanceof Blob && blob.size > 0) return { blob };
  } catch { /* tải thẳng không được thì để canvas tự tải theo URL */ }
  return { url };
}

return await museVideo({ prompt, images, params, model, http, poll });
