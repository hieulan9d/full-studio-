// Đọc trang gemini.google.com/usage: mức đã dùng và giờ đặt lại của khung hiện tại và hạn mức tuần.
const { parseReset } = require("./flow-reset");

// "Đặt lại lúc 18:32" (không có ngày): hôm nay, đã qua thì là ngày mai
function resetTime(chunk, now) {
  const r = parseReset(chunk, now);
  if (!r || r.at) return r;
  const m = r.text.match(/(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (!m || /thg|tháng|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(r.text)) return r;
  let hour = Number(m[1]);
  if (m[3]) hour = (hour % 12) + (/pm/i.test(m[3]) ? 12 : 0);
  const at = new Date(now);
  at.setHours(hour, Number(m[2]), 0, 0);
  if (at.getTime() <= now) at.setDate(at.getDate() + 1);
  return { text: r.text, at: at.getTime() };
}

function part(chunk, now) {
  const used = chunk.match(/(\d{1,3})\s*%/);
  if (!used) return null;
  const reset = resetTime(chunk, now);
  return { used: Number(used[1]), resetAt: reset?.at ?? null, resetText: reset?.text || "" };
}

// -> { current, weekly, at } hoặc null nếu trang không có số liệu
function parseUsage(body, now = Date.now()) {
  const text = String(body || "");
  const c = text.search(/Mức sử dụng hiện tại|Current usage/i);
  const w = text.search(/Hạn mức hằng tuần|Hạn mức hàng tuần|Weekly (?:usage )?limit/i);
  const current = c < 0 ? null : part(text.slice(c, w > c ? w : c + 300), now);
  const weekly = w < 0 ? null : part(text.slice(w, w + 150), now);
  return current || weekly ? { current, weekly, at: now } : null;
}

// khung nào đã đầy thì nghỉ tới giờ đặt lại của khung đó (tuần trước, vì lâu hơn)
function fullUntil(usage) {
  for (const p of [usage?.weekly, usage?.current]) if (p && p.used >= 100 && p.resetAt) return p.resetAt;
  return null;
}

// Gemini đã khoá tạo video (có khi chưa tới 100%): nghỉ tới giờ đặt lại khung hiện tại; không đọc được thì null
function lockedUntil(usage, now = Date.now()) {
  const at = fullUntil(usage) || usage?.current?.resetAt || null;
  return at && at > now ? at : null;
}

module.exports = { parseUsage, fullUntil, lockedUntil };
