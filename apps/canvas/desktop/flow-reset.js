// Giờ Flow đặt lại điểm, đọc từ menu tài khoản: "Đặt lại lúc 14:24 vào 15 thg 12".
const EN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// -> { text, at } (at: mili giây, null nếu không hiểu được chữ) hoặc null nếu trang không có dòng này
function parseReset(body, now = Date.now()) {
  const text = (String(body || "").match(/(?:Đặt lại|Resets?\s+(?:at|on))[^\n]*/i) || [])[0]?.trim();
  if (!text) return null;
  const time = text.match(/(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  const vi = text.match(/(\d{1,2})\s*(?:thg|tháng)\s*(\d{1,2})/i);
  const en = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i);
  const day = vi ? Number(vi[1]) : en ? Number(en[2]) : 0;
  const month = vi ? Number(vi[2]) - 1 : en ? EN.indexOf(en[1].toLowerCase()) : -1;
  if (!time || !day || month < 0 || month > 11) return { text, at: null };
  let hour = Number(time[1]);
  if (time[3]) hour = (hour % 12) + (/pm/i.test(time[3]) ? 12 : 0);
  const year = new Date(now).getFullYear();
  let at = new Date(year, month, day, hour, Number(time[2])).getTime();
  if (at < now - 180 * 86400000) at = new Date(year + 1, month, day, hour, Number(time[2])).getTime(); // đọc cuối tháng 12, đặt lại đầu tháng 1
  return { text, at };
}

// đã qua giờ đặt lại thì số điểm đang lưu không còn đúng: coi như chưa biết
const resetPassed = (a, now = Date.now()) => !!a.resetAt && now >= a.resetAt;

module.exports = { parseReset, resetPassed };
