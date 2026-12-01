// Trang Liệu trình, Promotion (ưu đãi theo tháng + các gói/combo), Bảng giá (+ trang chi tiết).
// Giá liệu trình & gói CHỈ hiện ở trang Bảng giá (quy ước đã chốt). Trên web, "combo" trong app được gọi là Promotion.
import { SITE, GROUPS, COMBO_IMAGES, SERVICE_IMAGES, SHOW_COMBOS, MONTH_PROMOS, BRANCHES } from '../site.mjs';
import { esc, page } from '../layout.mjs';
import { banner, crumbs, ctaBand, zaloButtons } from '../parts.mjs';
import { slugify, img, money, webText, svcName, titleEn, svcSlug, pkgSlug, paragraphs, fmtDate } from '../util.mjs';

// ---------- Chuẩn bị dữ liệu ----------
export function prepare(data) {
  const services = (data.services || []).map((s) => ({ ...s, slug: svcSlug(s), vn: svcName(s), en: titleEn(s.name_en) }));
  // Tên tiếng Việt trùng nhau (vd. 2 liệu trình "Chăm sóc da dầu cơ bản") -> thêm tên tiếng Anh vào đường dẫn
  for (const s of services) {
    if (services.filter((x) => x.slug === s.slug).length > 1) s.dup = true;
  }
  for (const s of services) if (s.dup) s.slug = slugify(`${s.vn} ${s.name_en}`);
  const groups = GROUPS.map((g) => ({
    ...g,
    items: services.filter((s) => (s.category || '').startsWith(g.match)),
  })).filter((g) => g.items.length);
  for (const g of groups) for (const s of g.items) s.group = g;
  // Liệu trình chưa thuộc nhóm nào trong GROUPS vẫn được hiện, gom vào nhóm "Liệu trình khác".
  const loose = services.filter((s) => !s.group);
  if (loose.length) {
    const g = { slug: 'khac', title: 'Liệu trình khác', tags: '', intro: '', image: 'noi-bat', items: loose };
    for (const s of loose) s.group = g;
    groups.push(g);
  }

  // SHOW_COMBOS = false: không dựng combo nào -> không có trang/thẻ/giá combo ở bất kỳ đâu.
  const packages = (SHOW_COMBOS ? (data.packages || []) : []).map((p) => ({
    ...p, slug: pkgSlug(p), desc: webText(p.description),
    items: (p.items || []).map((i) => ({ ...i, label: webText(i.label) })),
  }));
  // Liên kết combo <-> liệu trình: tên tiếng Anh của liệu trình xuất hiện trong nội dung combo,
  // hoặc combo dùng chung cho cả nhóm ("... thuộc nhóm Essential Treatment").
  for (const p of packages) {
    const hay = [p.description, ...p.items.map((i) => i.label)].join(' | ').toLowerCase();
    p.services = services.filter((s) => {
      const en = (s.name_en || '').toLowerCase();
      if (en && hay.includes(en)) return true;
      return s.group?.match && hay.includes(`nhóm ${s.group.match.toLowerCase()}`);
    });
    p.image = (COMBO_IMAGES.find((c) => (p.category || '').startsWith(c.match)) || {}).image
      || p.services[0]?.group?.image || 'noi-bat';
  }
  for (const s of services) s.packages = packages.filter((p) => p.services.includes(s));

  const pkgGroups = [];
  for (const p of packages) {
    const key = p.category || 'Gói khác';
    let g = pkgGroups.find((x) => x.title === key);
    if (!g) pkgGroups.push((g = { title: key, slug: pkgSlug({ name: key }), items: [] }));
    g.items.push(p);
  }
  return { services, groups, packages, pkgGroups, promotions: data.promotions || [] };
}

const duration = (s) => (s.duration_minutes ? `${s.duration_minutes} phút` : '');
const validity = (p) => {
  const d = p.validity_days;
  if (!d) return '';
  if (d % 365 === 0) return `Hạn dùng ${d / 365 === 1 ? '1 năm' : `${d / 365} năm`}`;
  if (d % 30 === 0) return `Hạn dùng ${d / 30} tháng`;
  return `Hạn dùng ${d} ngày`;
};
const itemLine = (i) => `${i.quantity ? `<span class="qty">${i.quantity}×</span> ` : ''}${esc(i.label)}`;
const chips = (list, prefix = '') => `
<nav class="chips wrap" aria-label="Chọn nhóm">
  ${list.map((g) => `<a href="${prefix}#${g.slug}">${esc(g.title)}</a>`).join('\n  ')}
</nav>`;

const svcRow = (s) => `
      <a class="row-link" href="/lieu-trinh/${s.slug}">
        <span class="row-main">
          <span class="row-title">${esc(s.en)}</span>
          <span class="row-sub">${esc(s.vn)}</span>
        </span>
        <span class="row-meta">${esc(duration(s))}</span>
        <span class="row-arrow" aria-hidden="true">→</span>
      </a>`;

const comboCard = (p) => `
    <a class="combo" href="/promotion/${p.slug}">
      <span class="label">${esc(webText(p.category || 'Promotion'))}</span>
      <span class="card-title">${esc(p.name)}</span>
      ${p.desc ? `<span class="combo-desc">${esc(p.desc)}</span>` : ''}
      <ul class="combo-items">${p.items.map((i) => `<li>${itemLine(i)}</li>`).join('')}</ul>
      ${validity(p) ? `<span class="row-meta">${esc(validity(p))}</span>` : ''}
      <span class="link">Xem chi tiết</span>
    </a>`;

// ---------- /lieu-trinh ----------
function renderServicesIndex(ctx, buildId) {
  const body = `${banner('Liệu trình', 'Mỗi liệu trình tại Moana bắt đầu từ tư vấn theo tình trạng da. Chọn nhóm theo nhu cầu, hoặc nhắn Moana để được gợi ý lựa chọn phù hợp.')}
${chips(ctx.groups)}
${ctx.groups.map((g, i) => `
<section class="wrap group${i ? '' : ' group-first'}" id="${g.slug}">
  <div class="group-head">
    <div class="group-img">${img(g.image, g.title, { sizes: '(min-width: 900px) 40vw, 100vw' })}</div>
    <div class="group-text">
      ${g.tags ? `<p class="label">${esc(g.tags)}</p>` : ''}
      <h2 class="h2">${esc(g.title)}</h2>
      ${g.intro ? `<p>${esc(g.intro)}</p>` : ''}
      <p class="muted">${g.items.length} liệu trình</p>
    </div>
  </div>
  <div class="rows">${g.items.map(svcRow).join('')}
  </div>
</section>`).join('')}
<div class="wrap center section-s">
  <div class="btn-row center">
    <a class="btn btn-outline" href="/bang-gia">Xem bảng giá</a>
    <a class="btn btn-outline" href="/promotion">Xem Promotion</a>
  </div>
</div>
${ctaBand()}`;
  return page({
    path: '/lieu-trinh', title: 'Liệu trình', body, buildId,
    description: 'Liệu trình chăm sóc da mặt tại Moana Beauty Hà Nội: lấy nhân mụn không đau; kiểm soát mụn nội tiết, mụn dậy thì, mụn do thay đổi thời tiết; Biologique Recherche (Pháp), peel, phi kim…',
  });
}

// ---------- /lieu-trinh/<slug> ----------
function renderService(s, ctx, buildId) {
  const g = s.group;
  const others = g.items.filter((x) => x !== s);
  const pics = SERVICE_IMAGES[(s.name_en || '').trim().toUpperCase()] || [g.image];
  const body = `${crumbs([{ href: '/lieu-trinh', label: 'Liệu trình' }, { href: `/lieu-trinh#${g.slug}`, label: g.title }, { label: s.en }])}
<section class="wrap detail">
  <div class="detail-img">${img(pics[0], `${s.en} — ${s.vn}`, { eager: true, sizes: '(min-width: 900px) 50vw, 100vw' })}</div>
  <div class="detail-text">
    <p class="label">${esc(g.title)}</p>
    <h1 class="detail-title">${esc(s.en)}</h1>
    <p class="detail-sub">${esc(s.vn)}</p>
    ${duration(s) ? `<p class="muted">Thời lượng khoảng ${esc(duration(s))}</p>` : ''}
    ${s.description ? `<div class="prose">${webText(s.description).split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : (g.intro ? `<p>${esc(g.intro)}</p>` : '')}
    <p>Trước buổi chăm sóc, chuyên viên Moana trao đổi về tình trạng da và nhu cầu của bạn để điều chỉnh các bước cho phù hợp.</p>
    <div class="btn-row">
      <a class="btn btn-solid" href="${SITE.bookingUrl}">Đặt lịch</a>
      ${zaloButtons()}
    </div>
    <p class="mt-s"><a class="link" href="/bang-gia#${s.slug}">Xem giá liệu trình tại Bảng giá</a></p>
  </div>
</section>
${pics.length > 1 ? `
<section class="wrap pt-0 gallery">${pics.slice(1).map((p) => `
  <div class="gallery-img">${img(p, `${s.en} tại Moana`, { sizes: '(min-width: 900px) 33vw, 50vw' })}</div>`).join('')}
</section>` : ''}

<section class="journey">
  <div class="wrap section">
    <h2 class="h2 center">Buổi chăm sóc tại Moana</h2>
    <ol class="steps">
      <li><span class="step-no">01</span><span class="step-t">Tư vấn</span><span>Xác định điều làn da đang cần ưu tiên.</span></li>
      <li><span class="step-no">02</span><span class="step-t">Lựa chọn</span><span>Chọn các bước và sản phẩm phù hợp, giải thích rõ từng bước.</span></li>
      <li><span class="step-no">03</span><span class="step-t">Chăm sóc</span><span>Thực hiện trong không gian yên tĩnh, sạch sẽ.</span></li>
      <li><span class="step-no">04</span><span class="step-t">Theo dõi</span><span>Theo sát làn da sau buổi và điều chỉnh khi cần.</span></li>
    </ol>
  </div>
</section>

${s.packages.length ? `
<section class="wrap section">
  <h2 class="h2 center">Promotion có ${esc(s.en)}</h2>
  <div class="grid-combos">${s.packages.map(comboCard).join('')}
  </div>
</section>` : ''}

${others.length ? `
<section class="wrap section${s.packages.length ? ' pt-0' : ''}">
  <h2 class="h2 center">Cùng nhóm ${esc(g.title)}</h2>
  <div class="rows">${others.map(svcRow).join('')}
  </div>
</section>` : ''}
${ctaBand()}`;
  return page({
    path: `/lieu-trinh/${s.slug}`, title: `${s.en} — ${s.vn}`, body, buildId,
    description: `${s.en} (${s.vn}) — liệu trình nhóm ${g.title} tại Moana Beauty, Hà Nội. Tư vấn theo tình trạng da trước mỗi buổi chăm sóc.`,
  });
}

// ---------- /promotion ----------
const vnd = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;
const promoActive = () => !!MONTH_PROMOS?.items?.length && !(MONTH_PROMOS.until && MONTH_PROMOS.until < new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10));
const monthPromoCard = (p, showPrice = true) => `
    <article class="mpromo">
      <div class="mpromo-img">${img(p.image, p.alt || p.name, { sizes: '(min-width: 900px) 50vw, 100vw' })}</div>
      <div class="mpromo-body">
        <p class="label">${p.sessions} buổi</p>
        <h3 class="mpromo-title">${esc(p.name)}</h3>
        ${p.tagline ? `<p class="mpromo-tag">${esc(p.tagline)}</p>` : ''}
        <ul class="combo-items big">${p.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        ${p.note ? `<p class="muted small">${esc(p.note)}</p>` : ''}
        ${showPrice ? `<div class="mpromo-price">
          ${p.listPrice ? `<s class="muted">${vnd(p.listPrice)}</s>` : ''}
          <strong>${vnd(p.price)}</strong>
          ${p.listPrice ? `<span class="mpromo-save">Tiết kiệm ${vnd(p.listPrice - p.price)}</span>` : ''}
        </div>` : '<div class="mpromo-price"></div>'}
        <div class="btn-row">${zaloButtons('btn btn-outline btn-sm')}</div>
      </div>
    </article>`;
function monthPromos() {
  const m = MONTH_PROMOS;
  if (!promoActive()) return '';
  const bridal = m.items.filter((p) => p.group === 'bridal');
  const rest = m.items.filter((p) => p.group !== 'bridal');
  return `
  <p class="muted mpromo-until">Áp dụng đến ${fmtDate(m.until)} · số suất có hạn</p>
  ${bridal.length && m.bridal ? `
  <div class="bridal">
    <div class="bridal-img">${img(m.bridal.image, 'Glow Cô Dâu tại Moana Beauty', { sizes: '(min-width: 900px) 40vw, 100vw' })}</div>
    <div class="bridal-text">
      <p class="eyebrow">${esc(m.bridal.eyebrow)}</p>
      <h3 class="bridal-title">${esc(m.bridal.title)}</h3>
      <p>${esc(m.bridal.intro)}</p>
      ${m.bridal.page ? `<p class="mt-s"><a class="link" href="${m.bridal.page}">Chăm sóc da cô dâu trước cưới: lộ trình & giải đáp</a></p>` : ''}
    </div>
  </div>
  <div class="grid-mpromos">${bridal.map((p) => monthPromoCard(p)).join('')}
  </div>` : ''}
  ${rest.length ? `<h3 class="mpromo-group">Chăm da sáng mịn, căng bóng</h3>
  <div class="grid-mpromos">${rest.map((p) => monthPromoCard(p)).join('')}
  </div>` : ''}`;
}
const promoDates = (p) => {
  if (p.start_date && p.end_date) return `Từ ${fmtDate(p.start_date)} đến ${fmtDate(p.end_date)}`;
  if (p.end_date) return `Áp dụng đến ${fmtDate(p.end_date)}`;
  if (p.start_date) return `Áp dụng từ ${fmtDate(p.start_date)}`;
  return '';
};

function renderCombosIndex(ctx, buildId) {
  const promos = ctx.promotions;
  const body = `${banner('Promotion', SHOW_COMBOS
    ? 'Ưu đãi theo tháng và các gói chăm sóc nhiều buổi của Moana. Moana tư vấn để bạn chọn lựa chọn phù hợp với làn da và lịch của mình.'
    : 'Ưu đãi của Moana theo từng đợt. Moana tư vấn để bạn chọn lựa chọn phù hợp với làn da và lịch của mình.')}
${ctx.pkgGroups.length ? `<nav class="chips wrap" aria-label="Chọn nhóm">
  <a href="#uu-dai">Ưu đãi tháng này</a>
  ${ctx.pkgGroups.map((g) => `<a href="#${g.slug}">${esc(webText(g.title))}</a>`).join('\n  ')}
</nav>` : ''}

<section class="wrap group group-first" id="uu-dai">
  <h2 class="h2">${esc(monthPromos() ? MONTH_PROMOS.title : 'Ưu đãi tháng này')}</h2>
  ${monthPromos()}
  ${promos.length ? `
  <div class="grid-promos">
    ${promos.map((p) => `
    <article class="promo">
      <p class="label">Ưu đãi</p>
      <h3 class="card-title">${esc(webText(p.name))}</h3>
      ${promoDates(p) ? `<p class="muted small">${esc(promoDates(p))}</p>` : ''}
      ${p.description ? paragraphs(webText(p.description)) : ''}
      ${p.terms ? `<details class="terms"><summary>Điều kiện áp dụng</summary>${paragraphs(webText(p.terms))}</details>` : ''}
      <div class="btn-row">${zaloButtons('btn btn-outline btn-sm')}</div>
    </article>`).join('')}
  </div>` : monthPromos() ? '' : `
  <div class="promo promo-empty">
    <p>Moana cập nhật ưu đãi theo tháng và các dịp đặc biệt trong năm. Nhắn Zalo để nhận thông tin ưu đãi mới nhất từ cơ sở gần bạn.</p>
    <div class="btn-row">${zaloButtons('btn btn-outline btn-sm')}</div>
  </div>`}
</section>

${ctx.pkgGroups.map((g) => `
<section class="wrap group" id="${g.slug}">
  <h2 class="h2">${esc(webText(g.title))}</h2>
  <div class="grid-combos">${g.items.map(comboCard).join('')}
  </div>
</section>`).join('')}
${SHOW_COMBOS ? `<div class="wrap center section-s">
  <a class="btn btn-outline" href="/bang-gia#promotion">Xem giá các gói</a>
</div>` : ''}
${SHOW_COMBOS ? ctaBand('Chưa biết chọn gói nào?', 'Nhắn Moana để được tư vấn theo tình trạng da và tần suất bạn có thể đến spa.') : ctaBand()}`;
  return page({
    path: '/promotion', title: SHOW_COMBOS ? 'Promotion — Ưu đãi & gói chăm sóc' : (promoActive() ? `${MONTH_PROMOS.title}: Glow Cô Dâu, Bloom Skin, Skin Booster` : 'Promotion — Ưu đãi'), body, buildId,
    description: !SHOW_COMBOS ? (promoActive() ? `${MONTH_PROMOS.title} tại Moana Beauty Hà Nội: ${MONTH_PROMOS.items.map((p) => p.name).join(', ')}. Áp dụng đến ${fmtDate(MONTH_PROMOS.until)}.` : 'Promotion tại Moana Beauty: ưu đãi chăm sóc da theo từng đợt tại 67 Lưu Quang Vũ (Cầu Giấy) và 109 Nguyễn Sơn (Long Biên), Hà Nội.') : 'Promotion tại Moana Beauty: ưu đãi theo tháng và các gói chăm sóc da nhiều buổi — chăm sóc da cơ bản, mụn – lỗ chân lông, sáng da, Biologique Recherche, tóc – da đầu, triệt lông.',
  });
}

// ---------- /promotion/<slug> ----------
function renderCombo(p, ctx, buildId) {
  const same = ctx.packages.filter((x) => x !== p && x.category === p.category);
  const body = `${crumbs([{ href: '/promotion', label: 'Promotion' }, { label: p.name }])}
<section class="wrap detail">
  <div class="detail-img">${img(p.image, p.name, { eager: true, sizes: '(min-width: 900px) 50vw, 100vw' })}</div>
  <div class="detail-text">
    <p class="label">${esc(webText(p.category || 'Promotion'))}</p>
    <h1 class="detail-title">${esc(p.name)}</h1>
    ${p.desc ? `<p class="detail-sub">${esc(p.desc)}</p>` : ''}
    <h2 class="h3">Gói gồm</h2>
    <ul class="combo-items big">${p.items.map((i) => `<li>${itemLine(i)}</li>`).join('')}</ul>
    ${validity(p) ? `<p class="muted">${esc(validity(p))}</p>` : ''}
    <div class="btn-row mt-s">
      <a class="btn btn-solid" href="${SITE.bookingUrl}">Đặt lịch</a>
      ${zaloButtons()}
    </div>
    ${SHOW_COMBOS ? `<p class="mt-s"><a class="link" href="/bang-gia#${p.slug}">Xem giá tại Bảng giá</a></p>` : ''}
  </div>
</section>

${p.services.length ? `
<section class="wrap section">
  <h2 class="h2 center">Liệu trình trong gói</h2>
  <div class="rows">${p.services.map(svcRow).join('')}
  </div>
</section>` : ''}

${same.length ? `
<section class="wrap section${p.services.length ? ' pt-0' : ''}">
  <h2 class="h2 center">Promotion cùng nhóm</h2>
  <div class="grid-combos">${same.slice(0, 6).map(comboCard).join('')}
  </div>
</section>` : ''}
${ctaBand()}`;
  return page({
    path: `/promotion/${p.slug}`, title: `${p.name} — Promotion`, body, buildId,
    description: `${p.name} — Promotion tại Moana Beauty${p.desc ? `: ${p.desc}` : ''}. Gồm: ${p.items.map((i) => `${i.quantity ? `${i.quantity} ` : ''}${i.label}`).join(', ')}.`.slice(0, 300),
  });
}

// ---------- /bang-gia ----------
function renderPrices(ctx, buildId) {
  const body = `${banner('Bảng giá', SHOW_COMBOS
    ? 'Giá niêm yết các liệu trình và gói Promotion tại Moana Beauty, áp dụng cho cả hai cơ sở.'
    : 'Giá niêm yết các liệu trình tại Moana Beauty, áp dụng cho cả hai cơ sở.')}
${SHOW_COMBOS ? `<nav class="chips wrap" aria-label="Chọn bảng giá">
  <a href="#lieu-trinh">Liệu trình</a>
  <a href="#promotion">Promotion</a>
</nav>` : ''}

<section class="wrap group group-first" id="lieu-trinh">
  <h2 class="h2">Liệu trình</h2>
  <p class="muted note">Giá thành viên dành cho khách hàng thành viên của Moana. Nhắn Zalo để được tư vấn về chương trình thành viên.</p>
  ${ctx.groups.map((g) => `
  <div class="price-group">
    <h3 class="price-h">${esc(g.title)}</h3>
    <div class="price-table" role="table" aria-label="Giá ${esc(g.title)}">
      <div class="price-row price-head" role="row">
        <span role="columnheader">Liệu trình</span>
        <span role="columnheader">Thời lượng</span>
        <span role="columnheader">Giá niêm yết</span>
        <span role="columnheader">Giá thành viên</span>
      </div>
      ${g.items.map((s) => `
      <div class="price-row" role="row" id="${s.slug}">
        <span role="cell" class="price-name"><a href="/lieu-trinh/${s.slug}">${esc(s.en)}</a><small>${esc(s.vn)}</small></span>
        <span role="cell" class="price-dur" data-label="Thời lượng">${esc(duration(s))}</span>
        <span role="cell" class="price-val" data-label="Giá niêm yết">${money(s.price)}</span>
        <span role="cell" class="price-val" data-label="Giá thành viên">${s.member_price ? money(s.member_price) : '—'}</span>
      </div>`).join('')}
    </div>
  </div>`).join('')}
  ${SHOW_COMBOS ? '' : `<p class="muted note">Giá có thể thay đổi theo từng thời điểm. Vui lòng nhắn Zalo hoặc gọi hotline để Moana xác nhận giá và ưu đãi hiện hành trước khi đặt lịch.</p>`}
</section>
${SHOW_COMBOS ? `
<section class="wrap group" id="promotion">
  <h2 class="h2">Promotion</h2>
  ${ctx.pkgGroups.map((g) => `
  <div class="price-group">
    <h3 class="price-h">${esc(webText(g.title))}</h3>
    <div class="price-table combo-table" role="table" aria-label="Giá Promotion ${esc(g.title)}">
      <div class="price-row price-head" role="row">
        <span role="columnheader">Gói</span>
        <span role="columnheader">Bao gồm</span>
        <span role="columnheader">Giá</span>
      </div>
      ${g.items.map((p) => `
      <div class="price-row" role="row" id="${p.slug}">
        <span role="cell" class="price-name"><a href="/promotion/${p.slug}">${esc(p.name)}</a>${p.desc ? `<small>${esc(p.desc)}</small>` : ''}</span>
        <span role="cell" class="price-inc">${p.items.map((i) => `<span>${itemLine(i)}</span>`).join('')}${validity(p) ? `<small>${esc(validity(p))}</small>` : ''}</span>
        <span role="cell" class="price-val" data-label="Giá">${money(p.price)}</span>
      </div>`).join('')}
    </div>
  </div>`).join('')}
  <p class="muted note">Giá có thể thay đổi theo từng thời điểm. Vui lòng nhắn Zalo hoặc gọi hotline để Moana xác nhận giá và ưu đãi hiện hành trước khi đặt lịch.</p>
</section>` : ''}
${ctaBand()}`;
  return page({
    path: '/bang-gia', title: 'Bảng giá', body, buildId,
    description: SHOW_COMBOS ? 'Bảng giá liệu trình và Promotion tại Moana Beauty — spa chăm sóc da tại 67 Lưu Quang Vũ (Cầu Giấy) và 109 Nguyễn Sơn (Long Biên), Hà Nội.' : 'Bảng giá liệu trình chăm sóc da tại Moana Beauty — spa chăm sóc da tại 67 Lưu Quang Vũ (Cầu Giấy) và 109 Nguyễn Sơn (Long Biên), Hà Nội.',
  });
}


// ---------- /cham-soc-da-co-dau (trang SEO/GEO cho cô dâu – chú rể) ----------
// Trang luôn giữ để Google/AI tích luỹ thứ hạng; giá chỉ hiện khi ưu đãi tháng còn hạn.
function renderBridal(buildId) {
  const m = MONTH_PROMOS, b = m.bridal;
  const pkgs = m.items.filter((p) => p.group === 'bridal');
  const live = promoActive();
  const l1 = pkgs[0], l2 = pkgs[1];
  const addr = BRANCHES.map((x) => `${x.address} (hotline/Zalo ${x.phoneLabel})`).join('; ');
  const priceLine = live ? ` Ưu đãi đến ${fmtDate(m.until)}: ${pkgs.map((p) => `${p.name} ${vnd(p.price)} (giá gốc ${vnd(p.listPrice)})`).join(', ')}; số suất có hạn.` : '';
  const faq = [
    ['Nên bắt đầu chăm sóc da trước cưới bao lâu?',
      `Nên bắt đầu sớm để da có thời gian cải thiện dần qua từng buổi. ${l2.name} (${l2.sessions} buổi) được thiết kế để khởi động khoảng 1 tháng trước ngày cưới; ${l1.name} (${l1.sessions} buổi) để chăm da trong suốt quá trình chuẩn bị cưới. Chuyên viên Moana xếp lịch từng buổi theo ngày chụp ảnh cưới và ngày cưới của bạn.`],
    ['Gói Glow Cô Dâu tại Moana gồm những gì?',
      `${l1.name}: ${l1.items.join(', ')} (${l1.sessions} buổi). ${l2.name}: ${l2.items.join(', ')} (${l2.sessions} buổi).${priceLine}`],
    ['Chú rể có chăm sóc da trước cưới tại Moana được không?',
      'Có. Moana chăm sóc da mặt cho cả nam và nữ. Chú rể nhắn Zalo Moana để được tư vấn lộ trình phù hợp với làn da và lịch cưới.'],
    ['Gói Glow Cô Dâu có lấy nhân mụn không?',
      'Có. Mọi buổi trong gói Glow Cô Dâu đều bắt đầu bằng bước lấy nhân mụn không đau bằng kỹ thuật Acne Tweezer của Moana, làm sạch nhân mụn và hạn chế tổn thương da, sau đó mới đến các bước treatment. Nhờ vậy da sạch và thông thoáng để hấp thụ dưỡng chất tốt hơn.'],
    ['Da mụn hoặc da nhạy cảm có làm được không?',
      'Được. Trước mỗi buổi, chuyên viên Moana soi da và tư vấn theo tình trạng da để điều chỉnh các bước cho phù hợp.'],
    ['Moana Beauty ở đâu?',
      `Moana Beauty có hai cơ sở tại Hà Nội: ${addr}. ${SITE.hours}.`],
  ];
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'Service',
      name: 'Chăm sóc da cô dâu trước cưới – Glow Cô Dâu',
      serviceType: 'Chăm sóc da mặt trước cưới',
      areaServed: { '@type': 'City', name: 'Hà Nội' },
      provider: { '@type': 'BeautySalon', name: SITE.name, url: SITE.url, telephone: BRANCHES[0].phone },
      description: b.intro,
      url: `${SITE.url}${b.page}`,
      image: pkgs.map((p) => `${SITE.url}/images/${p.image}.webp`),
      hasOfferCatalog: {
        '@type': 'OfferCatalog', name: 'Glow Cô Dâu',
        itemListElement: pkgs.map((p) => ({
          '@type': 'Offer', name: p.name, description: `${p.tagline}: ${p.items.join(', ')}`,
          ...(live ? { price: p.price, priceCurrency: 'VND', validThrough: m.until, availability: 'https://schema.org/LimitedAvailability' } : {}),
        })),
      },
    },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  const body = `${crumbs([{ href: '/promotion', label: 'Promotion' }, { label: 'Chăm sóc da cô dâu' }])}
<section class="wrap bridal bridal-hero">
  <div class="bridal-img">${img(b.image, 'Bàn tay cô dâu đeo nhẫn cưới — chăm sóc da cô dâu trước cưới tại Moana Beauty Hà Nội', { eager: true, sizes: '(min-width: 900px) 40vw, 100vw' })}</div>
  <div class="bridal-text">
    <p class="eyebrow">${esc(b.eyebrow)} · Hà Nội</p>
    <h1 class="bridal-title">Chăm sóc da cô dâu trước cưới</h1>
    <p>Gói <strong>Glow Cô Dâu</strong> tại Moana Beauty là lộ trình chăm sóc da mặt dành cho cô dâu (và chú rể) đang chuẩn bị cưới ở Hà Nội: lấy nhân mụn không đau (Acne Tweezer), làm sạch sâu, làm sáng và cấp ẩm để da căng bóng, rạng rỡ trong buổi chụp ảnh cưới và ngày cưới.</p>
    <p>Chuyên viên Moana tư vấn và xếp lịch theo ngày cưới của bạn, tại 67 Lưu Quang Vũ (Cầu Giấy) và 109 Nguyễn Sơn (Long Biên).</p>
    ${live ? `<p class="muted small">Ưu đãi áp dụng đến ${fmtDate(m.until)} · số suất có hạn</p>` : ''}
    <div class="btn-row mt-s">
      <a class="btn btn-solid" href="${SITE.bookingUrl}">Đặt lịch</a>
      ${zaloButtons()}
    </div>
  </div>
</section>

<section class="wrap section pt-0">
  <h2 class="h2">Hai lộ trình Glow Cô Dâu</h2>
  <div class="grid-mpromos">${pkgs.map((p) => monthPromoCard(p, live)).join('')}
  </div>
</section>

<section class="wrap section pt-0 article-like">
  <h2 class="h2">Chọn gói nào cho ngày cưới của bạn?</h2>
  <div class="rows-text">
    <p><strong>${esc(l2.name)} — ${l2.sessions} buổi:</strong> phù hợp khi bạn còn khoảng 1 tháng trước ngày cưới. Lộ trình bắt đầu bằng Detox Skin (thải độc, làm sạch sâu lỗ chân lông) để da sạch và thông thoáng, sau đó tăng cường làm sáng và cấp ẩm.</p>
    <p><strong>${esc(l1.name)} — ${l1.sessions} buổi:</strong> chăm da trong suốt quá trình chuẩn bị cưới, giữ da sáng đều và căng bóng cho các buổi chụp ảnh và ngày cưới.</p>
    <p>Hai gói gồm các bước Photoskin Toning, Brightening Peel và Glow MTS (phi kim cấp ẩm căng bóng). <strong>Mọi buổi đều bắt đầu bằng bước lấy nhân mụn không đau Acne Tweezer</strong> trước khi làm treatment, để da sạch và thông thoáng. Trước mỗi buổi, chuyên viên soi da và điều chỉnh để phù hợp với làn da của bạn.</p>
  </div>
</section>

<section class="wrap section pt-0 faq">
  <h2 class="h2">Câu hỏi thường gặp về chăm sóc da trước cưới</h2>
  ${faq.map(([q, a]) => `<details class="faq-item"><summary><h3>${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join('\n  ')}
</section>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
${ctaBand('Sắp cưới? Nhắn Moana để có lộ trình riêng', 'Cho Moana biết ngày cưới và tình trạng da, chuyên viên sẽ tư vấn gói và lịch hẹn phù hợp.')}`;
  return page({
    path: b.page, buildId, body,
    title: 'Chăm sóc da cô dâu trước cưới Hà Nội – Glow Cô Dâu',
    description: `Gói Glow Cô Dâu tại Moana Beauty Hà Nội: chăm sóc da mặt cho cô dâu, chú rể trước cưới, ${l1.sessions}–${l2.sessions} buổi với Photoskin Toning, Brightening Peel, Glow MTS.${live ? ` Ưu đãi từ ${vnd(Math.min(...pkgs.map((p) => p.price)))} đến ${fmtDate(m.until)}.` : ''}`,
  });
}

export function catalogPages(data, buildId) {
  const ctx = prepare(data);
  const out = [
    { path: '/lieu-trinh', html: renderServicesIndex(ctx, buildId) },
    ...ctx.services.map((s) => ({ path: `/lieu-trinh/${s.slug}`, html: renderService(s, ctx, buildId) })),
    { path: '/promotion', html: renderCombosIndex(ctx, buildId) },
    ...ctx.packages.map((p) => ({ path: `/promotion/${p.slug}`, html: renderCombo(p, ctx, buildId) })),
    { path: '/bang-gia', html: renderPrices(ctx, buildId) },
    ...(MONTH_PROMOS?.bridal?.page ? [{ path: MONTH_PROMOS.bridal.page, html: renderBridal(buildId) }] : []),
  ];
  return { pages: out, ctx };
}
