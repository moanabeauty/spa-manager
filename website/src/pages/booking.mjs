// Trang đặt lịch ngay trên website: /dat-lich (form) và /dat-lich-thanh-cong.
// Form là HTML thuần, gửi bằng POST tới /api/dat-lich (hàm máy chủ của website) → không cần đăng nhập,
// không cần JavaScript → điện thoại đời cũ, trình duyệt trong Zalo/Facebook đều đặt được.
import { SITE, BRANCHES } from '../site.mjs';
import { esc, page } from '../layout.mjs';
import { banner, zaloButtons } from '../parts.mjs';
import { svcName } from '../util.mjs';

// Suất 30 phút từ 9:00 đến 17:00 (mở cửa 9:00 – 18:00, suất cuối để kịp làm xong trước giờ đóng cửa)
export const SLOTS = (() => {
  const out = [];
  for (let m = 9 * 60; m <= 17 * 60; m += 30) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
})();

const CSS = `<style>
.bk { max-width: 640px; margin: 0 auto; }
.bk-field { margin: 0 0 22px; }
.bk-field > label, .bk-legend { display: block; margin: 0 0 8px; font-size: 12px; font-weight: 500; letter-spacing: 0.08em; text-transform: uppercase; }
.bk input[type=text], .bk input[type=tel], .bk input[type=date], .bk select, .bk textarea {
  display: block; width: 100%; min-height: 48px; padding: 10px 14px; border: 1px solid #C9C6BF; border-radius: 0;
  background: #fff; color: #2B2D64; font: inherit; font-size: 16px; -webkit-appearance: none; appearance: none; }
.bk select { background-image: linear-gradient(45deg, transparent 50%, #2B2D64 50%), linear-gradient(135deg, #2B2D64 50%, transparent 50%);
  background-position: calc(100% - 20px) 21px, calc(100% - 15px) 21px; background-size: 5px 5px; background-repeat: no-repeat; padding-right: 40px; }
.bk textarea { min-height: 96px; resize: vertical; }
.bk input:focus, .bk select:focus, .bk textarea:focus { outline: 2px solid #2B2D64; outline-offset: 0; }
.bk fieldset { border: 0; margin: 0 0 22px; padding: 0; }
.bk-choice { display: block; margin: 0 0 8px; padding: 12px 14px; border: 1px solid #C9C6BF; cursor: pointer; }
.bk-choice input { margin: 0 10px 0 0; vertical-align: middle; }
.bk-choice small { display: block; margin: 2px 0 0 26px; color: #5E6170; }
.bk-row { display: flex; flex-wrap: wrap; gap: 0 14px; }
.bk-row .bk-field { flex: 1 1 200px; }
.bk-hint { margin: 6px 0 0; font-size: 13px; color: #5E6170; }
.bk-error { margin: 0 0 24px; padding: 14px 16px; border-left: 3px solid #B3261E; background: #FCEEEE; color: #8C1D18; }
.bk-hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
.bk .btn { width: 100%; font-size: 14px; }
.bk-or { margin: 36px 0 12px; text-align: center; color: #5E6170; }
</style>`;

const opt = (value, label, selected) => `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;

function serviceOptions(services, chosen) {
  const groups = new Map();
  for (const s of services || []) {
    const g = s.category || 'Liệu trình khác';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(s);
  }
  return [...groups.entries()].map(([g, list]) => `<optgroup label="${esc(g)}">
      ${list.map((s) => opt(s.id, `${svcName(s)}${s.duration_minutes ? ` (${s.duration_minutes} phút)` : ''}`, chosen === s.id)).join('\n      ')}
    </optgroup>`).join('\n    ');
}

/** Nội dung form. values: giá trị khách đã nhập (khi báo lỗi), error: câu báo lỗi. */
export function bookingForm(services, { values = {}, error = '' } = {}) {
  const v = values;
  const branch = v.branch || '';
  return `${CSS}
<section class="wrap section pt-0">
  <form class="bk" method="post" action="/api/dat-lich" accept-charset="utf-8">
    ${error ? `<p class="bk-error" role="alert">${esc(error)}</p>` : ''}
    <fieldset>
      <legend class="bk-legend">Cơ sở</legend>
      ${BRANCHES.map((b) => `<label class="bk-choice"><input type="radio" name="branch" value="${b.key}" required${branch === b.key ? ' checked' : ''}>${esc(b.name)}<small>${esc(b.address)}</small></label>`).join('\n      ')}
    </fieldset>
    <div class="bk-field">
      <label for="bk-name">Họ và tên</label>
      <input id="bk-name" type="text" name="name" maxlength="80" required autocomplete="name" value="${esc(v.name)}">
    </div>
    <div class="bk-field">
      <label for="bk-phone">Số điện thoại (Zalo)</label>
      <input id="bk-phone" type="tel" name="phone" maxlength="15" required autocomplete="tel" inputmode="tel" placeholder="0912 345 678" value="${esc(v.phone)}">
      <p class="bk-hint">Moana gọi hoặc nhắn Zalo số này để xác nhận lịch.</p>
    </div>
    <div class="bk-row">
      <div class="bk-field">
        <label for="bk-date">Ngày</label>
        <input id="bk-date" type="date" name="date" required placeholder="dd/mm/yyyy" value="${esc(v.date)}">
      </div>
      <div class="bk-field">
        <label for="bk-time">Giờ</label>
        <select id="bk-time" name="time" required>
          ${opt('', 'Chọn giờ', !v.time)}
          ${SLOTS.map((t) => opt(t, t, v.time === t)).join('')}
        </select>
      </div>
    </div>
    <div class="bk-field">
      <label for="bk-svc">Liệu trình</label>
      <select id="bk-svc" name="service">
        ${opt('', 'Chưa chọn liệu trình – đặt lịch tư vấn', !v.service)}
        ${serviceOptions(services, v.service)}
      </select>
      <p class="bk-hint">Chưa biết chọn gì? Cứ để "đặt lịch tư vấn", chuyên viên Moana soi da và tư vấn khi bạn đến.</p>
    </div>
    <div class="bk-field">
      <label for="bk-note">Ghi chú (không bắt buộc)</label>
      <textarea id="bk-note" name="note" maxlength="500">${esc(v.note)}</textarea>
    </div>
    <div class="bk-hp" aria-hidden="true"><label>Để trống ô này <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <button class="btn btn-solid" type="submit">Gửi yêu cầu đặt lịch</button>
    <p class="bk-hint">Lịch được giữ sau khi Moana xác nhận. Khi gửi, bạn đồng ý với <a href="/chinh-sach-bao-mat">chính sách bảo mật</a>.</p>
    <p class="bk-or">Hoặc nhắn Zalo / gọi hotline:</p>
    <div class="btn-row center">
      ${zaloButtons()}
    </div>
  </form>
</section>
<script>
// Chỉ để tiện: không cho chọn ngày đã qua (máy cũ không chạy được đoạn này vẫn đặt bình thường)
try { var d = document.getElementById('bk-date'); if (d && d.type === 'date') { var n = new Date(Date.now() + 7 * 3600e3); d.min = n.toISOString().slice(0, 10); } } catch (e) {}
</script>`;
}

const INTRO = 'Chọn cơ sở, ngày giờ và liệu trình — Moana sẽ gọi hoặc nhắn Zalo để xác nhận lịch với bạn. Không cần tạo tài khoản.';

export function renderBooking(data, buildId, opts = {}) {
  const body = `${banner('Đặt lịch', INTRO)}\n${bookingForm(data.services, opts)}`;
  return page({ path: '/dat-lich', title: 'Đặt lịch chăm sóc da', description: 'Đặt lịch chăm sóc da tại Moana Beauty (67 Lưu Quang Vũ, Cầu Giấy và 109 Nguyễn Sơn, Long Biên). Không cần tạo tài khoản, Moana gọi hoặc nhắn Zalo xác nhận.', body, buildId });
}

export function renderBookingDone(buildId, info = null) {
  const detail = info ? `<p><strong>${esc(info.branch)}</strong> — ${esc(info.start)}</p>` : '';
  const body = `${banner('Đã gửi yêu cầu đặt lịch', 'Cảm ơn bạn! Moana sẽ gọi hoặc nhắn Zalo để xác nhận lịch trong giờ làm việc.')}
<section class="wrap section pt-0 center">
  ${detail}
  <p class="muted">Cần đổi giờ hoặc hỏi thêm, bạn nhắn Zalo cơ sở giúp Moana nhé.</p>
  <div class="btn-row center mt-s">
    ${zaloButtons()}
  </div>
  <div class="btn-row center mt-s">
    <a class="btn btn-solid" href="/">Về trang chủ</a>
    <a class="btn btn-outline" href="/lieu-trinh">Xem liệu trình</a>
  </div>
</section>`;
  return page({ path: '/dat-lich-thanh-cong', title: 'Đã gửi yêu cầu đặt lịch', body, buildId, noindex: true });
}
