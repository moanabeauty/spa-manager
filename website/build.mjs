// Dựng website tĩnh vào thư mục dist/ — chạy: node build.mjs
// Không cần cài thư viện nào (chỉ dùng Node 20+).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from './src/data.mjs';
import { MONTH_PROMOS, BRANCHES } from './src/site.mjs';
import { SITE } from './src/site.mjs';
import { renderHome } from './src/pages/home.mjs';
import { renderAbout, vlogPages, renderPrivacy, renderContact, render404 } from './src/pages/other.mjs';
import { catalogPages } from './src/pages/catalog.mjs';
import { productPages } from './src/pages/products.mjs';
import { renderBooking, renderBookingDone } from './src/pages/booking.mjs';
import { INDEXNOW_KEY, STATE_FILE, pageHash, loadPreviousState, diffState, submitIndexNow, markUnsent } from './src/indexnow.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');
const buildId = Date.now().toString(36);

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'src/assets'), path.join(OUT, 'assets'), { recursive: true });

const write = (urlPath, html) => {
  // cleanUrls: /lieu-trinh -> dist/lieu-trinh.html
  const file = urlPath === '/' ? 'index.html' : `${urlPath.slice(1)}.html`;
  const full = path.join(OUT, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
};

const data = await loadData();
console.log(`Dữ liệu (${data.source}): ${data.services.length} liệu trình, ${data.packages.length} combo, ${data.products.length} sản phẩm, ${data.promotions.length} ưu đãi, ${data.posts.length} bài viết`);

const pages = [
  { path: '/', html: renderHome(data, buildId) },
  ...catalogPages(data, buildId).pages,
  ...productPages(data, buildId),
  { path: '/ve-moana', html: renderAbout(data, buildId) },
  ...vlogPages(data, buildId),
  { path: '/lien-he', html: renderContact(buildId) },
  { path: '/dat-lich', html: renderBooking(data, buildId) },
  { path: '/chinh-sach-bao-mat', html: renderPrivacy(buildId) },
];
const seen = new Set();
for (const p of pages) {
  if (seen.has(p.path)) throw new Error(`Trùng đường dẫn: ${p.path}`);
  seen.add(p.path);
  write(p.path, p.html);
}
write('/404', render404(buildId));
write('/dat-lich-thanh-cong', renderBookingDone(buildId)); // noindex, không vào sitemap
// Dữ liệu Google (layout.mjs › SPECIALTIES) trỏ cố định tới trang Acne Tweezer — báo nếu tên trong app đổi làm đổi đường dẫn.
if (!seen.has('/lieu-trinh/kiem-soat-mun-chuyen-sau')) console.warn('⚠ Không còn trang /lieu-trinh/kiem-soat-mun-chuyen-sau — sửa SPECIALTIES trong src/layout.mjs');
const indexed = pages.map((p) => p.path);
console.log(`${pages.length} trang`);

const today = new Date().toISOString().slice(0, 10);

// IndexNow + lastmod: so với bản đang chạy trên moanabeauty.vn (xem src/indexnow.mjs)
const prev = await loadPreviousState(SITE.url);
const goodData = data.source === 'supabase';
const { state, changed, removed } = goodData
  ? diffState(prev, Object.fromEntries(pages.map((p) => [p.path, pageHash(p.html, buildId)])), today)
  : { state: prev || { pages: {} }, changed: [], removed: [] }; // dữ liệu dự phòng → không coi là thay đổi thật
fs.writeFileSync(path.join(OUT, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);

fs.writeFileSync(path.join(OUT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexed
    .map((p) => `  <url><loc>${SITE.url}${p}</loc><lastmod>${state.pages[p]?.lastmod || today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
// Mở cho mọi bot, ghi rõ các bot AI (ChatGPT, Google AI, Perplexity, Claude…) để không bị hiểu nhầm là chặn.
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'Google-Extended', 'Googlebot', 'Bingbot', 'PerplexityBot', 'ClaudeBot', 'Claude-SearchBot', 'Applebot-Extended', 'CCBot', 'coccocbot-web'];
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\n${AI_BOTS.map((b) => `User-agent: ${b}\nAllow: /`).join('\n\n')}\n\nSitemap: ${SITE.url}/sitemap.xml\n`);
// llms.txt: bản tóm tắt cho bot AI (đọc nhanh Moana là ai, có gì, trang nào quan trọng)
const llmsPromo = MONTH_PROMOS?.items?.length && !(MONTH_PROMOS.until < today)
  ? `\n## ${MONTH_PROMOS.title} (đến ${MONTH_PROMOS.until})\n${MONTH_PROMOS.items.map((p) => `- ${p.name}: ${p.items.join(', ')} (${p.sessions} buổi) — ${Number(p.price).toLocaleString('vi-VN')}đ, giá gốc ${Number(p.listPrice).toLocaleString('vi-VN')}đ`).join('\n')}\n- Chi tiết: ${SITE.url}/promotion\n`
  : '';
fs.writeFileSync(path.join(OUT, 'llms.txt'), `# Moana Beauty — Spa chăm sóc da mặt tại Hà Nội

> ${SITE.description}

Moana Beauty (thành lập 2019) là spa chuyên chăm sóc da mặt và gội đầu dưỡng sinh (head spa) tại Hà Nội: lấy nhân mụn không đau bằng kỹ thuật Acne Tweezer, kiểm soát mụn nội tiết, mụn dậy thì và mụn do thay đổi thời tiết, hạn chế tái phát; spa uy tín thực hiện đầy đủ liệu trình Biologique Recherche (Pháp).

## Cơ sở
${BRANCHES.map((b) => `- ${b.name}: ${b.address} — hotline/Zalo ${b.phoneLabel}`).join('\n')}
- Giờ mở cửa: ${SITE.hours.replace(/^Mở cửa\s*/i, '')}
${llmsPromo}
## Trang chính
- [Trang chủ](${SITE.url}/)
- [Liệu trình chăm sóc da](${SITE.url}/lieu-trinh)
- [Bảng giá](${SITE.url}/bang-gia)
- [Promotion — ưu đãi theo tháng](${SITE.url}/promotion)
${MONTH_PROMOS?.bridal?.page ? `- [Chăm sóc da cô dâu trước cưới — Glow Cô Dâu](${SITE.url}${MONTH_PROMOS.bridal.page})\n` : ''}- [Sản phẩm Biologique Recherche](${SITE.url}/san-pham)
- [Về Moana](${SITE.url}/ve-moana)
- [Beauty Vlog](${SITE.url}/beauty-vlog)
- [Liên hệ](${SITE.url}/lien-he)
- [Đặt lịch (không cần tài khoản)](${SITE.url}/dat-lich)
`);

const toSubmit = [...changed, ...removed];
console.log(`IndexNow: ${prev ? 'so với bản đang chạy' : 'chưa có bản trước'} → ${changed.length} trang mới/đổi, ${removed.length} trang bị xoá`);
if (!goodData) console.log('IndexNow: bỏ qua (đang dùng dữ liệu dự phòng)');
else if (process.env.VERCEL_ENV !== 'production') console.log('IndexNow: bỏ qua (không phải bản Production)');
else if (toSubmit.length) {
  try {
    await submitIndexNow(SITE.url, toSubmit);
    console.log(`IndexNow: đã gửi ${toSubmit.length} đường dẫn`);
  } catch (err) {
    console.warn('⚠ IndexNow: gửi không được, lần deploy sau sẽ gửi lại (website vẫn deploy bình thường):', err.message);
    markUnsent(state, changed, removed, today);
  }
}
state.updated = new Date().toISOString();
fs.writeFileSync(path.join(OUT, STATE_FILE), JSON.stringify(state));

console.log(`Xong: ${fs.readdirSync(OUT).length} mục trong dist/`);
