// Chia việc tạo Flow / Gemini cho nhiều tài khoản chạy song song (canvas). Mỗi tài khoản một việc tại một thời điểm.
// Captcha, "hoạt động bất thường", đòi đăng nhập: dừng tài khoản đó và KHÔNG gửi lại việc đó ở đâu khác.
// Hết điểm hoặc tài khoản đang bận ở tiến trình khác: chuyển việc sang tài khoản khác.
const FLAGGED = /captcha|google\.com\/sorry|unusual activity|hoạt động bất thường|Cần đăng nhập|accounts\.google|xác minh|Chưa chọn project/i;
const OTHER_ACCOUNT = /không đủ điểm|hết điểm|đang bận tạo/i;

// accounts() -> id các tài khoản dùng được (ưu tiên trước đứng trước); limit() -> số cửa sổ chạy cùng lúc; run(id, job) -> Promise
function createFlowPool({ accounts, limit, run, log = console.log, name = "Flow", none, moveOn = (e) => !e.stage && OTHER_ACCOUNT.test(String(e.message || e)) }) {
  const jobs = []; // việc đang chờ
  const holds = []; // thao tác quản lý tài khoản đang chờ
  const busy = new Set(); // tài khoản đang tạo
  const held = new Set(); // tài khoản đang bị thao tác quản lý giữ
  const blocked = new Map(); // id -> lý do, tới khi người dùng mở lại tài khoản

  function pump() {
    for (let i = 0; i < holds.length; i++) {
      const hold = holds[i];
      const ids = hold.id ? [hold.id] : [...new Set([...busy, ...held])];
      if (ids.some((id) => busy.has(id) || held.has(id))) {
        if (!hold.id) return; // giữ tất cả: không phát thêm việc mới
        continue;
      }
      holds.splice(i--, 1);
      const keys = hold.id ? [hold.id] : ["*"];
      keys.forEach((k) => held.add(k));
      Promise.resolve().then(hold.fn).then(hold.resolve, hold.reject).finally(() => { keys.forEach((k) => held.delete(k)); pump(); });
    }
    if (held.has("*")) return;
    for (let i = 0; i < jobs.length; i++) {
      const item = jobs[i];
      const usable = accounts(item.job).filter((id) => !blocked.has(id) && !item.tried.has(id));
      if (!usable.length) {
        jobs.splice(i--, 1);
        const last = String(item.error?.message || [...blocked.values()][0] || "");
        item.reject(none ? new Error(none(last)) : item.error || new Error(last || `Không còn tài khoản ${name} dùng được.`));
        continue;
      }
      const id = busy.size < Math.max(1, limit()) && usable.find((x) => !busy.has(x) && !held.has(x));
      if (!id) continue;
      jobs.splice(i--, 1);
      busy.add(id);
      Promise.resolve().then(() => run(id, item.job)).then(
        (result) => { busy.delete(id); item.resolve(result); pump(); },
        (e) => {
          busy.delete(id);
          const message = String(e.message || e);
          if (FLAGGED.test(message)) { blocked.set(id, message); item.reject(e); }
          else if (moveOn(e)) { item.tried.add(id); item.error = e; jobs.unshift(item); log(`[${name.toLowerCase()}] chuyển việc sang tài khoản khác: ${message.split("\n")[0]}`); }
          else item.reject(e);
          pump();
        },
      );
    }
  }

  return {
    submit: (job) => new Promise((resolve, reject) => { jobs.push({ job, resolve, reject, tried: new Set() }); pump(); }),
    // chạy fn khi tài khoản `id` rảnh (bỏ trống id: khi mọi tài khoản rảnh)
    exclusive: (id, fn) => new Promise((resolve, reject) => { holds.push({ id, fn, resolve, reject }); pump(); }),
    unblock: (id) => { if (id) blocked.delete(id); else blocked.clear(); pump(); },
    state: (id) => ({ busy: busy.has(id), blocked: blocked.get(id) || "" }),
    kick: pump,
  };
}

module.exports = { createFlowPool };
