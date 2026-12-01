// Nhận form đặt lịch trên moanabeauty.vn/dat-lich (POST, không cần JavaScript) → tạo lịch trong app spa-manager
// qua hàm public.web_book (Supabase). Thành công → chuyển tới /dat-lich-thanh-cong; lỗi → hiện lại form kèm câu báo lỗi.
import { BRANCHES } from '../src/site.mjs';
import { renderBooking } from '../src/pages/booking.mjs';

const URL_ = process.env.SUPABASE_URL || 'https://gbkanpqajzfyyhlslxdj.supabase.co';
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_woVwiX6fwua-U5rTAQebHQ_xMDCn_33';

async function rpc(fn, body) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  if (!res.ok) {
    const err = new Error((json && json.message) || `HTTP ${res.status}`);
    // P0001 = câu báo lỗi do hàm web_book / trigger tự viết (tiếng Việt, cho khách đọc được)
    err.fromDb = Boolean(json && json.code === 'P0001' && json.message);
    throw err;
  }
  return json;
}

const str = (x) => (Array.isArray(x) ? x[0] : x ?? '').toString().trim();

// Ngày từ ô date: "2026-12-05" (trình duyệt mới) hoặc "05/12/2026" (máy cũ hiện ô chữ)
function parseDate(s) {
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return [m[1], m[2], m[3]];
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return [m[3], m[2], m[1]];
  return null;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = typeof req.body === 'string' ? req.body : '';
  if (!raw) for await (const c of req) raw += c;
  return Object.fromEntries(new URLSearchParams(raw));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.statusCode = 303;
    res.setHeader('Location', '/dat-lich');
    return res.end();
  }
  const b = await readBody(req);
  const values = {
    branch: str(b.branch), name: str(b.name), phone: str(b.phone), date: str(b.date),
    time: str(b.time), service: str(b.service), note: str(b.note),
  };

  const done = () => { res.statusCode = 303; res.setHeader('Location', '/dat-lich-thanh-cong'); res.end(); };
  // Ô ẩn chống bot: người thật không thấy nên để trống
  if (str(b.website)) return done();

  const fail = async (message) => {
    let services = [];
    try { services = await rpc('web_services', {}); } catch {}
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(renderBooking({ services }, Date.now().toString(36), { values, error: message }));
  };

  const branch = BRANCHES.find((x) => x.key === values.branch);
  if (!branch) return fail('Vui lòng chọn cơ sở.');
  if (!values.name) return fail('Vui lòng nhập họ tên.');
  const d = parseDate(values.date);
  if (!d) return fail('Vui lòng chọn ngày (ví dụ 05/12/2026).');
  if (!/^\d{2}:\d{2}$/.test(values.time)) return fail('Vui lòng chọn giờ.');
  const startAt = `${d[0]}-${d[1].padStart(2, '0')}-${d[2].padStart(2, '0')}T${values.time}:00+07:00`;
  if (Number.isNaN(Date.parse(startAt))) return fail('Ngày chưa đúng, bạn chọn lại giúp Moana nhé.');

  try {
    await rpc('web_book', {
      p_branch_id: branch.appId,
      p_start_at: startAt,
      p_name: values.name,
      p_phone: values.phone,
      p_service_id: /^[0-9a-f-]{36}$/i.test(values.service) ? values.service : null,
      p_note: values.note || null,
    });
    return done();
  } catch (err) {
    console.error('web_book lỗi:', err.message);
    return fail(err.fromDb
      ? err.message.replace(/\s*\(chủ \/ quản lý[^)]*\)/, '')
      : `Chưa gửi được lịch (lỗi hệ thống). Bạn gọi hoặc nhắn Zalo ${branch.phoneLabel} giúp Moana nhé.`);
  }
}
