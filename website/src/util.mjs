// Hàm dùng chung cho các trang.
import { WEB_NAMES, PRODUCT_CATS } from './site.mjs';
import { esc } from './layout.mjs';

// "Cấp ẩm cơ bản" -> "cap-am-co-ban"
export const slugify = (s) =>
  String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// 850000 -> "850.000đ"
export const money = (n) => (n == null || n === '' ? '' : `${Number(n).toLocaleString('vi-VN')}đ`);

// Viết hoa chữ cái đầu mỗi từ cho tên sản phẩm BR (dữ liệu trong app có chỗ viết hoa hết).
export const niceName = (s) =>
  String(s).toLowerCase().replace(/(^|[\s'’(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(Vip|Msr|Pigm|Ac|Rl|Vg|P50\w?|O2|Pto|Mc110|Ph|Spf|Ii|Iii)\b/gi, (m) => m.toUpperCase());

// Chuẩn hoá câu chữ theo guideline thương hiệu khi hiển thị trên web (không sửa dữ liệu trong app).
export const webText = (s) =>
  String(s ?? '')
    .replace(/Điều trị/g, 'Chăm sóc').replace(/điều trị/g, 'chăm sóc')
    .replace(/Photo ?Skin/gi, 'PhotoSKin');

// Tên tiếng Việt hiển thị của liệu trình (cho phép đổi riêng trên web qua WEB_NAMES).
// Trên web không dùng chữ "Phi kim" (chủ spa chốt 15/12/2026): "Phi kim cấp ẩm…" -> "MTS cấp ẩm…".
export const svcName = (s) =>
  webText(WEB_NAMES[(s.name_en || '').toUpperCase()] || s.name).replace(/^phi kim(?=\s|$)/i, 'MTS');

// "GLOW PEELING" -> "Glow Peeling" (giữ nguyên các chữ viết tắt như MTS, BR, CVS, MC110)
export const titleEn = (s) =>
  String(s || '').toLowerCase().replace(/(^|[\s'’(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(Mts|Cvs|Mc110|Vip|O2|Br|Rf)\b/gi, (m) => m.toUpperCase());

export const svcSlug = (s) => slugify(svcName(s));
export const pkgSlug = (p) => slugify(p.name);
export const prodSlug = (p) => slugify(p.sku);

export const catLabel = (c) => (PRODUCT_CATS.find((x) => x.key === c) || { label: niceName(c || 'Khác') }).label;

export const img = (name, alt, { cls = '', eager = false, sizes = '100vw' } = {}) =>
  `<img class="${cls}" src="/images/${name}.webp" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" sizes="${sizes}">`;

// Văn bản nhiều dòng (bài viết, điều khoản) -> các đoạn <p>, giữ an toàn HTML.
export const paragraphs = (text) =>
  String(text || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');

export const fmtDate = (d) => {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return `${day}/${m}/${y}`;
};

// Nội dung bài viết soạn trong app: dòng trống tách đoạn; "## " = tiêu đề nhỏ; "- " = gạch đầu dòng;
// "1. " = danh sách đánh số; **chữ đậm**; [chữ](/duong-dan) = link; dòng riêng ![mô tả](/images/blog/x.webp) = ảnh
const safeHref = (u) => /^(\/(?!\/)|https:\/\/)/.test(u) ? u : null;
function postInline(t) {
  let s = esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => {
    const h = safeHref(href.replace(/&amp;/g, '&'));
    return h ? `<a href="${esc(h)}"${h.startsWith('https://') ? ' rel="noopener"' : ''}>${label}</a>` : label;
  });
  return s;
}
export function postBody(text) {
  const out = [];
  for (const block of String(text || '').replace(/\r/g, '').split(/\n{2,}/)) {
    let para = [], list = [], ol = [];
    const flushP = () => { if (para.length) out.push(`<p>${para.map(postInline).join('<br>')}</p>`); para = []; };
    const flushL = () => { if (list.length) out.push(`<ul>${list.map((l) => `<li>${postInline(l)}</li>`).join('')}</ul>`); list = []; };
    const flushO = () => { if (ol.length) out.push(`<ol>${ol.map((l) => `<li>${postInline(l)}</li>`).join('')}</ol>`); ol = []; };
    const flush = () => { flushP(); flushL(); flushO(); };
    for (const raw of block.split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      const im = l.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      if (im && safeHref(im[2])) { flush(); out.push(`<figure class="post-img"><img src="${esc(im[2])}" alt="${esc(im[1])}" loading="lazy" decoding="async"></figure>`); }
      else if (l.startsWith('## ')) { flush(); out.push(`<h2>${postInline(l.slice(3))}</h2>`); }
      else if (l.startsWith('- ')) { flushP(); flushO(); list.push(l.slice(2)); }
      else if (/^\d+\. /.test(l)) { flushP(); flushL(); ol.push(l.replace(/^\d+\. /, '')); }
      else { flushL(); flushO(); para.push(l); }
    }
    flush();
  }
  return out.join('\n');
}

// Câu hỏi thường gặp trong bài: sau "## Câu hỏi thường gặp", câu hỏi **in đậm có dấu ?**, trả lời ở dòng ngay dưới.
export function postFaq(text) {
  const src = String(text || '').replace(/\r/g, '');
  const i = src.search(/^## Câu hỏi thường gặp/m);
  if (i < 0) return [];
  const strip = (s) => s.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
  const faq = [];
  for (const block of src.slice(i).split(/\n{2,}/)) {
    const [q, ...a] = block.trim().split('\n');
    const m = q && q.match(/^\*\*(.+\?)\*\*$/);
    if (m && a.length) faq.push({ q: strip(m[1]), a: strip(a.join(' ')) });
  }
  return faq;
}

// Link video TikTok / YouTube -> khung nhúng (giống app). null nếu không nhận ra.
export function videoEmbed(url) {
  const u = String(url || '').trim();
  if (!u) return null;
  let m = u.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/i);
  if (m) return { src: `https://www.tiktok.com/player/v1/${m[1]}`, vertical: true, site: 'TikTok' };
  m = u.match(/youtube\.com\/shorts\/([\w-]{6,})/i);
  if (m) return { src: `https://www.youtube-nocookie.com/embed/${m[1]}`, vertical: true, site: 'YouTube', id: m[1] };
  m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/i);
  if (m) return { src: `https://www.youtube-nocookie.com/embed/${m[1]}`, vertical: false, site: 'YouTube', id: m[1] };
  return null;
}

export function videoBlock(url, title = 'Video') {
  if (!url) return '';
  const v = videoEmbed(url);
  if (!v) return `<p><a class="btn btn-outline" href="${esc(url)}" rel="noopener">Xem video</a></p>`;
  return `<div class="video${v.vertical ? ' video-v' : ''}"><iframe src="${v.src}" title="${esc(title)}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`;
}
