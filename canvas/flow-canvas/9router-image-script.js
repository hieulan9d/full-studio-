/**
 * Infinite Canvas model request script: ảnh GPT qua 9router (proxy chạy trên máy, mặc định http://localhost:20128).
 * 9router không có /v1/images/edits: ảnh tham chiếu gửi trong JSON `images` của /v1/images/generations.
 * 9router/Codex không bám theo `size`, nên tỉ lệ khung hình được ghi thêm vào prompt.
 * API Key trong cài đặt chỉ cần điền thật khi bật "Require API key" trong 9router.
 * model: cx/gpt-image-*
 */
async function routerImage({ prompt, images, params, model, baseUrl, apiKey, request }) {
  const size = String((params && params.size) || "auto");
  const m = size.match(/^(\d+)\s*[x:]\s*(\d+)$/);
  const r = m ? m[1] / m[2] : 0;
  const ratio = !r ? "" : r > 1.6 ? "16:9" : r > 1.4 ? "3:2" : r > 1.1 ? "4:3" : r > 0.9 ? "1:1" : r > 0.7 ? "3:4" : r > 0.62 ? "2:3" : "9:16";
  const refs = (images || []).slice(0, 8);
  // canvas gọi ảnh tham chiếu là "Ảnh 1 (tên node)"; 9router đặt tên chúng là image1, image2…
  let text = String(prompt).replace(/^Nhãn ảnh tham chiếu:[^\n]*\n+/, "").replace(/【[^】\n]*】\s*/g, "");
  if (refs.length) text = text.replace(/Ảnh (\d+)(?: \([^)\n]*\))?/g, "image$1");
  if (ratio) text += `\n\nAspect ratio ${ratio} (${r > 1 ? "landscape" : r < 1 ? "portrait" : "square"} composition).`;

  const quality = params && params.quality;
  const one = async () => {
    const data = await request({
      method: "post",
      url: `${String(baseUrl).replace(/\/+$/, "").replace(/\/v1$/, "")}/v1/images/generations`,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      data: {
        model,
        prompt: text,
        n: 1,
        output_format: "png",
        ...(r ? { size: r > 1 ? "1536x1024" : r < 1 ? "1024x1536" : "1024x1024" } : {}),
        ...(["low", "medium", "high"].includes(quality) ? { quality } : {}),
        ...(params && params.background ? { background: params.background } : {}),
        ...(refs.length ? { images: refs } : {}),
      },
    });
    const out = (data.data || []).map((item) => (item.b64_json ? `data:image/png;base64,${item.b64_json}` : item.url)).filter(Boolean);
    if (!out.length) throw new Error((data.error && data.error.message) || "9router không trả về ảnh");
    return out;
  };
  // mỗi lần gọi một ảnh: xin nhiều ảnh thì gọi lần lượt
  const count = Math.min(4, Math.max(1, Number(params && params.count) || 1));
  const results = [];
  for (let i = 0; i < count; i++) results.push(...(await one()));
  return results;
}

return await routerImage({ prompt, images, params, model, baseUrl, apiKey, request });
