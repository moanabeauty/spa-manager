// Thông tin cố định của Moana Beauty — sửa ở đây là đổi trên toàn website.
// Tạm ẩn toàn bộ combo/gói trên web (chốt 24/11/2026): trang Promotion chỉ còn "Ưu đãi tháng này"
// (chủ spa đăng từng đợt trong app, bật "hiện online"); Bảng giá không có thông tin combo; ẩn trang chi tiết gói.
// Muốn hiện lại combo: đổi thành true VÀ xoá redirect "/promotion/:slug" -> "/promotion" trong vercel.json.
export const SHOW_COMBOS = false;

export const SITE = {
  name: 'Moana Beauty',
  url: 'https://moanabeauty.vn',
  description:
    'Spa chăm sóc da mặt Hà Nội: lấy nhân mụn không đau, kiểm soát mụn nội tiết, mụn dậy thì, mụn do thay đổi thời tiết; đầy đủ liệu trình Biologique Recherche (Pháp).',
  // Mô tả dài hơn cho dữ liệu cơ sở (BeautySalon) mà Google đọc
  longDescription:
    'Moana Beauty là spa chuyên chăm sóc da mặt ở Hà Nội: lấy nhân mụn không đau bằng kỹ thuật Acne Tweezer kết hợp đa phương pháp; kiểm soát mụn nội tiết, kiểm soát mụn dậy thì, kiểm soát mụn do thay đổi thời tiết theo lộ trình riêng cho từng làn da, hạn chế tái phát; spa với đầy đủ liệu trình Biologique Recherche (Pháp). Hai cơ sở tại Cầu Giấy và Long Biên.',
  // Tiêu đề trang chủ hiện trên Google (nên dưới ~60 ký tự)
  homeTitle: 'Spa da mặt Hà Nội – Lấy nhân mụn không đau | Moana Beauty',
  founded: 2019,
  hours: 'Mở cửa 9:00 – 18:00 tất cả các ngày, trừ ngày lễ Tết',
  email: 'info@moanabeauty.vn',
  // Đặt lịch ngay trên website (form gửi về website/api/dat-lich.js → app spa-manager). Không cần đăng nhập.
  bookingUrl: '/dat-lich',
  gaId: 'G-VSFLDPBPZK',
  instagram: 'https://www.instagram.com/moana.beauty.vn',
  tiktok: 'https://www.tiktok.com/@moanabeautyspa',
};

export const BRANCHES = [
  {
    key: 'trung-hoa',
    appId: '0a6ad8d6-810c-40ef-ac57-b2d0063014fa', // id chi nhánh trong app spa-manager
    name: 'CS Trung Hoà',
    address: '67 Lưu Quang Vũ, Trung Hoà, Cầu Giấy, Hà Nội',
    street: '67 Lưu Quang Vũ',
    district: 'Cầu Giấy',
    phone: '0835288888',
    phoneLabel: '0835 288 888',
    zalo: 'https://zalo.me/0835288888',
    map: 'https://maps.app.goo.gl/ani8W7DJdvisX7Cn9',
    facebook: 'https://www.facebook.com/share/18iqNZ87nc/',
  },
  {
    key: 'long-bien',
    appId: '38eca2af-6281-4759-8f69-07d57ab5e396',
    name: 'CS Long Biên',
    address: '109 Nguyễn Sơn, Bồ Đề, Long Biên, Hà Nội',
    street: '109 Nguyễn Sơn',
    district: 'Long Biên',
    phone: '0829989999',
    phoneLabel: '0829 989 999',
    zalo: 'https://zalo.me/0829989999',
    map: 'https://maps.app.goo.gl/3f2uAeTMMZrijDP79',
    facebook: 'https://www.facebook.com/share/1AFEhZ5NkR/',
  },
];

export const NAV_LEFT = [
  { href: '/lieu-trinh', label: 'Liệu trình' },
  { href: '/promotion', label: 'Promotion' },
  { href: '/bang-gia', label: 'Bảng giá' },
  { href: '/san-pham', label: 'Sản phẩm' },
];
export const NAV_RIGHT = [
  { href: '/ve-moana', label: 'Về Moana' },
  { href: '/beauty-vlog', label: 'Beauty Vlog' },
  { href: '/lien-he', label: 'Liên hệ' },
];

export const BRANDS = [
  'Biologique Recherche', 'DMK', 'Ericson Laboratoire', 'Comfort Zone', 'Simildiet',
  'Mesoestetic', 'Dermaquest', 'iS Clinical', 'Sesderma', 'Mediderma', 'Vivant',
];

// Nhóm liệu trình trên trang chủ: khớp theo tên nhóm trong app (service_categories).
// Nhóm chỉ hiện khi có ít nhất 1 liệu trình Public.
export const GROUPS = [
  { slug: 'cham-soc-da-co-ban', intro: 'Các liệu trình nền tảng giúp làm sạch, cấp ẩm và làm dịu da — phù hợp để duy trì làn da khoẻ theo định kỳ.', match: 'Essential Treatment', title: 'Chăm sóc da cơ bản', tags: 'Làm sạch sâu / Cấp ẩm / Làm dịu', image: 'nhom-co-ban' },
  { slug: 'biologique-recherche', intro: 'Liệu trình cùng sản phẩm Biologique Recherche (Pháp), được Moana lựa chọn theo tình trạng da của bạn ở từng buổi.', match: 'Biologique Recherche', title: 'Biologique Recherche', tags: 'Cấp ẩm / Phục hồi / Nâng cơ', image: 'nhom-biologique' },
  { slug: 'peel', intro: 'Peel căng bóng với hai lựa chọn có bong và không bong — Moana tư vấn theo tình trạng da và lịch sinh hoạt của bạn.', match: 'Chemical Peel', title: 'Peel căng bóng', tags: 'Căng bóng / Đều màu da', image: 'nhom-peel' },
  { slug: 'phi-kim', intro: 'Các liệu trình phi kim hướng tới từng nhu cầu riêng: cấp ẩm, sáng da, lỗ chân lông hay phục hồi da yếu.', match: 'MTS', title: 'Phi kim MTS', tags: 'Lỗ chân lông / Đều màu / Căng bóng', image: 'nhom-phi-kim' },
  { slug: 'vung-mat', intro: 'Chăm sóc riêng cho vùng da mỏng quanh mắt, kết hợp thư giãn.', match: 'Eyezone', title: 'Chăm sóc vùng mắt', tags: 'Thư giãn / Săn chắc / Trẻ hoá', image: 'nhom-vung-mat' },
  { slug: 'body', intro: 'Chăm sóc da body theo nhu cầu: sáng da, mụn lưng, phục hồi sau nắng.', match: 'Body', title: 'Chăm sóc body', tags: 'Sáng da / Mụn lưng / Sau nắng', image: 'nhom-body' },
  { slug: 'toc-da-dau', intro: 'Gội đầu thư giãn và chăm sóc da đầu cùng sản phẩm Oway.', match: 'Hair & Scalp', title: 'Tóc & da đầu', tags: 'Gội đầu / Detox da đầu / Tóc rụng', image: 'nhom-toc' },
  { slug: 'triet-long', intro: 'Triệt lông theo từng vùng, từ mặt đến toàn thân.', match: 'Triệt lông', title: 'Triệt lông', tags: 'Mặt / Nách / Tay chân / Toàn thân', image: 'nhom-triet-long' },
];

// Liệu trình nổi bật trên trang chủ: khớp theo tên tiếng Anh (name_en) trong app.
export const FEATURED = [
  { nameEn: 'DETOX SKIN', group: 'Chăm sóc da cơ bản', slug: 'cham-soc-da-co-ban' },
  { nameEn: 'SOIN LISSANT', group: 'Biologique Recherche', slug: 'biologique-recherche' },
  { nameEn: 'GLOW PEELING', group: 'Peel', slug: 'peel' },
  { nameEn: 'GLOW MTS', group: 'Phi kim MTS', slug: 'phi-kim' },
];

// 4 sản phẩm BR giới thiệu trên trang chủ (theo mã SP). Thiếu mã nào thì lấy sản phẩm khác cùng danh sách web.
export const HOME_PRODUCTS = ['LOP5150', 'MAVIV100', 'FLVIPO230', 'CRGM50'];

// Tên hiển thị riêng trên website cho vài liệu trình (theo guideline: hạn chế HIFU, không hứa kết quả).
// Khoá = tên tiếng Anh (name_en) trong app. Khi đã đổi tên trong app thì có thể xoá dòng tương ứng ở đây.
export const WEB_NAMES = {
  'EYE LIFT': 'Săn chắc vùng mắt',
  'EYE FIRM': 'Trẻ hoá vùng mắt (RF)',
};

// Nhóm sản phẩm trên trang Sản phẩm (khớp cột category trong app), theo thứ tự hiển thị.
export const PRODUCT_CATS = [
  { key: 'SỮA RỬA MẶT', label: 'Sữa rửa mặt', area: 'Mặt' },
  { key: 'TẨY TRANG', label: 'Tẩy trang', area: 'Mặt' },
  { key: 'LOTION', label: 'Lotion', area: 'Mặt' },
  { key: 'TONER', label: 'Toner', area: 'Mặt' },
  { key: 'SERUM', label: 'Serum', area: 'Mặt' },
  { key: 'KEM DƯỠNG', label: 'Kem dưỡng', area: 'Mặt' },
  { key: 'KEM MẮT', label: 'Kem mắt', area: 'Mặt' },
  { key: 'MẶT NẠ', label: 'Mặt nạ', area: 'Mặt' },
  { key: 'KEM CHỐNG NẮNG', label: 'Kem chống nắng', area: 'Mặt' },
  { key: 'DƯỠNG MÔI', label: 'Dưỡng môi', area: 'Mặt' },
  { key: 'CHĂM SÓC CƠ THỂ', label: 'Cơ thể', area: 'Cơ thể' },
  { key: 'CHĂM SÓC TÓC', label: 'Tóc', area: 'Tóc' },
];

// Ảnh riêng cho từng liệu trình (khoá = tên tiếng Anh name_en trong app). Ảnh đầu là ảnh chính ở trang chi tiết,
// các ảnh sau hiện thành dải ảnh bên dưới. Liệu trình không có ở đây dùng ảnh của nhóm.
export const SERVICE_IMAGES = {
  'DETOX SKIN': ['nhom-co-ban', 'lt-detox-1', 'lt-detox-2'],
  'ION BRIGHT': ['lt-ion-bright'],
  'PRO CALM': ['lt-procalm-enzyme'],
  'ENZYME POWER': ['lt-procalm-enzyme'],
};

// Ảnh minh hoạ cho các gói Promotion theo nhóm gói (khớp đầu tên nhóm trong app).
export const COMBO_IMAGES = [
  { match: 'Chăm sóc da cơ bản', image: 'nhom-co-ban' },
  { match: 'Mụn', image: 'nhom-phi-kim' },
  { match: 'Sáng da', image: 'nhom-peel' },
  { match: 'Tóc', image: 'nhom-toc' },
  { match: 'Triệt lông', image: 'nhom-triet-long' },
  { match: 'Biologique', image: 'nhom-biologique' },
];

// ---------- Ưu đãi tháng (trang Promotion, mục "Ưu đãi tháng này") ----------
// Chủ spa gửi chương trình theo tháng (Google Sheet DEC26 › "ƯU ĐÃI & NGÂN SÁCH"). Sửa/thay ở đây mỗi tháng.
// Ưu đãi tự ẩn sau ngày `until`. Ảnh: public/images/<image>.webp. Giá chỉ hiện trong thẻ ưu đãi.
export const MONTH_PROMOS = {
  title: 'Ưu đãi tháng 12',
  until: '2026-12-31',
  bridal: {
    eyebrow: 'Mùa cưới 2026 – 2027',
    title: 'Glow Cô Dâu',
    intro: 'Làn da rạng rỡ trong ngày trọng đại cần được chuẩn bị từ sớm. Hai lộ trình Glow Cô Dâu giúp da sạch, sáng và căng bóng dần qua từng buổi — chuyên viên Moana tư vấn lịch hẹn theo ngày cưới của bạn.',
    image: 'glow-co-dau-1',
    // Trang riêng cho tìm kiếm "chăm sóc da cô dâu trước cưới" (luôn giữ; hết ưu đãi thì ẩn giá)
    page: '/cham-soc-da-co-dau',
  },
  items: [
    {
      group: 'bridal', name: 'Glow Cô Dâu Level 1', image: 'glow-co-dau-2', alt: 'Cô dâu chú rể khiêu vũ — chăm sóc da cô dâu Glow Cô Dâu Level 1 tại Moana Beauty',
      tagline: 'Chăm da trong quá trình cưới',
      items: ['2 Photoskin Toning', '2 Brightening Peel', '2 Glow MTS'],
      sessions: 6, listPrice: 11400000, price: 6000000,
      note: 'Mỗi buổi đều có bước lấy nhân mụn Acne Tweezer trước khi làm treatment.',
    },
    {
      group: 'bridal', name: 'Glow Cô Dâu Level 2', image: 'glow-co-dau-3', alt: 'Làn da cô dâu rạng rỡ ngày cưới — Glow Cô Dâu Level 2 tại Moana Beauty',
      tagline: 'Khởi động trước ngày cưới 1 tháng',
      items: ['3 Detox Skin', '3 Photoskin Toning', '2 Brightening Peel', '2 Glow MTS'],
      sessions: 10, listPrice: 16600000, price: 9900000,
      note: 'Mỗi buổi đều có bước lấy nhân mụn Acne Tweezer trước khi làm treatment.',
    },
    {
      group: 'skin', name: 'Gói Bloom Skin', image: 'bloom-skin', alt: 'Làn da sáng mịn, căng bóng — Gói Bloom Skin tại Moana Beauty',
      tagline: 'Da sáng mịn, căng bóng cho mùa tiệc cuối năm',
      items: ['2 Photoskin', '2 Peel', '2 Phi kim MTS'],
      sessions: 6, listPrice: 11400000, price: 6000000,
    },
    {
      group: 'skin', name: 'Gói Skin Booster', image: 'skin-booster', alt: 'Làn da cấp ẩm căng mọng — Gói Skin Booster tại Moana Beauty',
      tagline: 'Cấp ẩm sâu, da căng bóng từ bên trong',
      items: ['3 Skin Booster căng bóng', '1 Detox Skin'],
      sessions: 4, listPrice: 12650000, price: 9820000,
      note: 'Mỗi buổi Skin Booster cách nhau khoảng 3 tuần.',
    },
  ],
};
