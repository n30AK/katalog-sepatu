// ─── SEPATUKITA · Data katalog bawaan ───────────────────────────────────────
// Data ini identik dengan seed di supabase/schema.sql.
// Aplikasi otomatis beralih ke Supabase bila VITE_SUPABASE_URL +
// VITE_SUPABASE_ANON_KEY diisi & tabel `products` sudah dibuat.

export const BRANDS = [
  { slug: "nike", name: "Nike", tagline: "Just Do It — ikon global sejak 1972", color: "#111111" },
  { slug: "adidas", name: "Adidas", tagline: "The Brand with the Three Stripes", color: "#0b4f8a" },
  { slug: "new-balance", name: "New Balance", tagline: "Fearlessly Independent Since 1906", color: "#c8102e" },
  { slug: "converse", name: "Converse", tagline: "Shoes Are Boring. Wear Sneakers.", color: "#b3001b" },
  { slug: "vans", name: "Vans", tagline: "Off The Wall — lahir dari skate California", color: "#111111" },
  { slug: "puma", name: "Puma", tagline: "Forever Faster", color: "#e07a1f" },
  { slug: "asics", name: "Asics", tagline: "Anima Sana In Corpore Sano", color: "#002b5c" },
  { slug: "reebok", name: "Reebok", tagline: "Klasik tennis court sejak era 80-an", color: "#d22630" },
  { slug: "compass", name: "Compass 🇮🇩", tagline: "Brand lokal Indonesia, semangat anak negeri", color: "#007a3d" },
  { slug: "ventela", name: "Ventela 🇮🇩", tagline: "Buatan Indonesia, kualitas sneakers global", color: "#e4002b" },
];

export const DEFAULT_SIZES = [38, 39, 40, 41, 42, 43, 44, 45];

const yt = (id, title) => ({ video_url: `https://www.youtube.com/watch?v=${id}`, video_title: title });
const ytSearch = (q, title) => ({
  video_url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  video_title: title,
});

const BASE = import.meta.env?.BASE_URL || "./";
const IMG = BASE.endsWith("/") ? BASE + "images/" : BASE + "/images/";

export const PRODUCTS = [
  {
    id: 1, slug: "nike-air-force-1-07-triple-white", brand_slug: "nike", brand: "Nike",
    name: "Air Force 1 '07 Triple White", category: "Lifestyle",
    price: 1799000, original_price: 1899000,
    rating: 4.9, sold: 12540, badge: "TERLARIS", is_featured: true, is_new: false,
    image_url: `${IMG}nike-air-force-1.jpg`,
    gallery: [`${IMG}nike-air-force-1.jpg`, `${IMG}nike-air-force-1-alt.webp`],
    description: "Legenda basket yang berubah jadi ikon jalanan. Kulit premium serba putih, midsole Air yang empuk, dan siluet bersih yang cocok dengan outfit apa pun — dari celana pendek sampai setelan rapi.",
    material: "Kulit premium · Rubber outsole", colorway: "Triple White",
    sizes: DEFAULT_SIZES,
    ...yt("h9RYobQ4mdk", "Review & On Feet: Nike Air Force 1 White"),
  },
  {
    id: 2, slug: "nike-dunk-low-retro-panda", brand_slug: "nike", brand: "Nike",
    name: "Dunk Low Retro 'Panda'", category: "Lifestyle",
    price: 1699000, original_price: 1999000,
    rating: 4.8, sold: 9820, badge: "TERLARIS", is_featured: false, is_new: false,
    image_url: `${IMG}nike-dunk-low-panda.jpg`,
    gallery: [`${IMG}nike-dunk-low-panda.jpg`, `${IMG}nike-dunk-low-panda-alt.jpg`],
    description: "Awalnya sepatu basket kampus tahun 1985, kini jadi sneaker paling diburu di dunia. Skema hitam-putih 'Panda' yang timeless, bantalan foam empuk, dan daya tarik yang tak pernah padam.",
    material: "Kulit · Rubber outsole", colorway: "Black / White (Panda)",
    sizes: DEFAULT_SIZES,
    ...yt("1bOEo1jhSmQ", "Nike Dunk Low Panda: Review & On-Feet"),
  },
  {
    id: 3, slug: "adidas-samba-og-black", brand_slug: "adidas", brand: "Adidas",
    name: "Samba OG Black", category: "Lifestyle",
    price: 1599000, original_price: 1899000,
    rating: 4.9, sold: 11230, badge: "EDITOR'S PICK", is_featured: true, is_new: true,
    image_url: `${IMG}adidas-samba-og.jpg`,
    gallery: [`${IMG}adidas-samba-og.jpg`, `${IMG}adidas-samba-og-alt.jpg`],
    description: "Sejak 1950 untuk latihan sepak bola di lapangan bersalju, Samba kini jadi sepatu terlaris Adidas. Kulit lembut, overlay suede, dan sole karet tipis khasnya membuat look retro terasa sangat mahal.",
    material: "Kulit + suede overlay · Gum rubber sole", colorway: "Core Black / Gum",
    sizes: DEFAULT_SIZES,
    ...yt("FNVMN2MQlLc", "Adidas Samba OG 'Black' — On Feet Look"),
  },
  {
    id: 4, slug: "adidas-gazelle-indoor-red", brand_slug: "adidas", brand: "Adidas",
    name: "Gazelle Indoor Red", category: "Lifestyle",
    price: 1899000, original_price: 2199000,
    rating: 4.7, sold: 4310, badge: "BARU", is_featured: false, is_new: true,
    image_url: `${IMG}adidas-gazelle.jpg`,
    gallery: [`${IMG}adidas-gazelle.jpg`, `${IMG}adidas-gazelle-alt.jpg`],
    description: "Siluet indoor training legendaris dengan upper suede pigskin yang mewah. Warna merah menyala yang jadi statement — pasangan sempurna untuk denim dan outfit monokrom.",
    material: "Suede pigskin · Rubber cupsole", colorway: "Scarlet / Cloud White",
    sizes: DEFAULT_SIZES,
    ...yt("lj-hvrqMlHc", "Adidas Gazelle Indoor — Review & On Feet"),
  },
  {
    id: 5, slug: "new-balance-530-white-silver", brand_slug: "new-balance", brand: "New Balance",
    name: "530 White Silver", category: "Lifestyle",
    price: 1499000, original_price: 1799000,
    rating: 4.8, sold: 8765, badge: "TERLARIS", is_featured: true, is_new: false,
    image_url: `${IMG}new-balance-530.jpg`,
    gallery: [`${IMG}new-balance-530.jpg`, `${IMG}new-balance-530-alt.jpg`],
    description: "Runner retro era 2000-an yang kembali jadi primadona. Mesh breathable berpadu aksen silver metalik dan teknologi ABZORB untuk bantalan yang tetap nyaman dipakai seharian.",
    material: "Mesh + synthetic leather · ABZORB midsole", colorway: "White / Silver",
    sizes: DEFAULT_SIZES,
    ...yt("AK3QRuvZLIo", "New Balance 530 Review — Nyaman & Breathable"),
  },
  {
    id: 6, slug: "converse-chuck-70-hi-red", brand_slug: "converse", brand: "Converse",
    name: "Chuck 70 Hi Enamel Red", category: "Klasik",
    price: 1299000, original_price: 1499000,
    rating: 4.7, sold: 6540, badge: "", is_featured: false, is_new: false,
    image_url: `${IMG}converse-chuck-70.jpg`,
    gallery: [`${IMG}converse-chuck-70.jpg`, `${IMG}converse-chuck-70-alt.jpg`],
    description: "Chuck Taylor versi premium: kanvas lebih tebal 12oz, jahitan ekstra, dan bantalan kaki yang lebih empuk dari versi standar. Merah menyala yang ikonik sejak dekade 70-an.",
    material: "Canvas 12oz premium · Rubber foxing", colorway: "Enamel Red",
    sizes: DEFAULT_SIZES,
    ...yt("8ptZpsx4XRI", "Converse Chuck 70 Review + On Feet"),
  },
  {
    id: 7, slug: "vans-old-skool-black-white", brand_slug: "vans", brand: "Vans",
    name: "Skate Old Skool Black/White", category: "Skate",
    price: 1299000, original_price: 1499000,
    rating: 4.8, sold: 7910, badge: "TERLARIS", is_featured: false, is_new: false,
    image_url: `${IMG}vans-old-skool.jpg`,
    gallery: [`${IMG}vans-old-skool.jpg`, `${IMG}vans-old-skool-alt.jpg`],
    description: "Sejak 1977 jadi tulang punggung skateboard. Garis samping ikonik, konstruksi DURACAP anti-jebol, dan waffle grip yang membuat sepatu ini awet sekaligus stylish untuk harian.",
    material: "Suede + canvas · Waffle rubber grip", colorway: "Black / True White",
    sizes: DEFAULT_SIZES,
    ...yt("4Qqt5LLvX2E", "Vans Skate Old Skool — Skate Shoe Review"),
  },
  {
    id: 8, slug: "puma-rs-x-reinvention", brand_slug: "puma", brand: "Puma",
    name: "RS-X Reinvention", category: "Lifestyle",
    price: 2099000, original_price: 2599000,
    rating: 4.6, sold: 2980, badge: "-19%", is_featured: false, is_new: false,
    image_url: `${IMG}puma-rsx.jpg`,
    gallery: [`${IMG}puma-rsx.jpg`],
    description: "Chunky sneakers yang menghidupkan kembali Running System legendaris Puma. Kombinasi mesh warna-warni, bantalan RSX super empuk, dan karakter berani untuk kamu yang tak mau tampil biasa.",
    material: "Mesh + leather mix · RSX cushioning", colorway: "Multicolor",
    sizes: DEFAULT_SIZES,
    ...yt("rxHzsEjzWqs", "PUMA RS-X Reinvention — Review + On Feet"),
  },
  {
    id: 9, slug: "asics-gel-kayano-32", brand_slug: "asics", brand: "Asics",
    name: "GEL-Kayano 32 Black/White", category: "Running",
    price: 2499000, original_price: 2999000,
    rating: 4.9, sold: 3120, badge: "EDITOR'S PICK", is_featured: false, is_new: true,
    image_url: `${IMG}asics-gel-kayano.jpg`,
    gallery: [`${IMG}asics-gel-kayano.jpg`],
    description: "Sepatu lari stabilitas terbaik Asics. GEL di tumit & forefoot, teknologi 4D Guidance System, dan mesh engineered yang membuat lari jauh terasa lebih ringan dan aman untuk lutut.",
    material: "Engineered mesh · GEL cushioning", colorway: "Black / White",
    sizes: DEFAULT_SIZES,
    ...yt("d3cxr1hbLhA", "Asics GEL-Kayano 32 Review — In-Depth"),
  },
  {
    id: 10, slug: "reebok-club-c-85-vintage", brand_slug: "reebok", brand: "Reebok",
    name: "Club C 85 Vintage", category: "Klasik",
    price: 1199000, original_price: 1499000,
    rating: 4.7, sold: 5210, badge: "", is_featured: false, is_new: false,
    image_url: `${IMG}reebok-club-c-85.jpg`,
    gallery: [`${IMG}reebok-club-c-85.jpg`],
    description: "Sneaker tennis court tahun 1985 yang abadi. Kulit putih bersih dengan sole gum vintage — pilihan cerdas untuk gaya clean minimalis ala old money yang sedang tren.",
    material: "Full leather · Gum rubber outsole", colorway: "White / Light Grey / Gum",
    sizes: DEFAULT_SIZES,
    ...yt("Qn5PsauO9-A", "Reebok Club C 85 Vintage — Review, Sizing & Outfit"),
  },
  {
    id: 11, slug: "compass-gazelle-low-black-gum", brand_slug: "compass", brand: "Compass",
    name: "Gazelle Low Black Gum", category: "Lokal Indonesia",
    price: 399000, original_price: 450000,
    rating: 4.9, sold: 15420, badge: "LOKAL FAVORIT 🇮🇩", is_featured: true, is_new: false,
    image_url: `${IMG}compass-gazelle.jpg`,
    gallery: [`${IMG}compass-gazelle.jpg`, `${IMG}compass-gazelle-cream.jpg`],
    description: "Kebanggaan Indonesia! Compass Gazelle Low Black Gum — kanvas hitam dengan toe bumper gum yang ikonik. Ringan, awet, dan jadi bukti brand lokal bisa bersaing dengan global. Wajib punya!",
    material: "Canvas · Gum rubber toe bumper", colorway: "Black / Gum",
    sizes: DEFAULT_SIZES,
    ...yt("6fIMyWDHoMk", "Review Sepatu Compass Gazelle Low Black Gum"),
  },
  {
    id: 12, slug: "compass-gazelle-low-cream", brand_slug: "compass", brand: "Compass",
    name: "Gazelle Low Cream", category: "Lokal Indonesia",
    price: 399000, original_price: 450000,
    rating: 4.8, sold: 8930, badge: "BARU", is_featured: false, is_new: true,
    image_url: `${IMG}compass-gazelle-cream.jpg`,
    gallery: [`${IMG}compass-gazelle-cream.jpg`, `${IMG}compass-gazelle.jpg`],
    description: "Varian cream yang lembut dan versatile. Mudah dipadukan dengan outfit earth-tone maupun denim biru. Kenyamanan khas Compass dengan harga yang sangat bersahabat.",
    material: "Canvas · Rubber outsole", colorway: "Cream",
    sizes: DEFAULT_SIZES,
    ...yt("GEtpF8uWkws", "Review Sepatu Compass Gazelle Low"),
  },
  {
    id: 13, slug: "ventela-public-low-natural", brand_slug: "ventela", brand: "Ventela",
    name: "Public Low Natural", category: "Lokal Indonesia",
    price: 349000, original_price: 399000,
    rating: 4.8, sold: 11760, badge: "LOKAL FAVORIT 🇮🇩", is_featured: false, is_new: false,
    image_url: `${IMG}ventela-public.jpg`,
    gallery: [`${IMG}ventela-public.jpg`],
    description: "Ventela Public Low warna natural — kanvas kokoh buatan Indonesia dengan sol empuk UltraLite foam. Gaya clean yang cocok untuk kampus, nongkrong, sampai semi-formal.",
    material: "Canvas duck · UltraLite foam insole", colorway: "Natural / Cream",
    sizes: DEFAULT_SIZES,
    ...yt("knMBdwSE1fc", "Ventela Public Low — On Feet Review (Bahasa Indonesia)"),
  },
  {
    id: 14, slug: "puma-rsx-alt", brand_slug: "puma", brand: "Puma",
    name: "RS-X Colour Block", category: "Lifestyle",
    price: 1899000, original_price: 2299000,
    rating: 4.5, sold: 1875, badge: "-17%", is_featured: false, is_new: true,
    image_url: `${IMG}puma-rsx.jpg`,
    gallery: [`${IMG}puma-rsx.jpg`],
    description: "Edisi colour block dengan permainan warna berani khas era 90-an. Bantalan tebal RSX yang nyaman dan karakter chunky yang membuat outfit sederhana langsung naik kelas.",
    material: "Mesh + synthetic · RSX cushioning", colorway: "White / Multicolor",
    sizes: DEFAULT_SIZES,
    ...yt("bxFUslSb9A0", "Puma RS-X — Unboxing & On Foot Review"),
  },
];

export const CATEGORIES = ["Semua", "Lifestyle", "Running", "Skate", "Klasik", "Lokal Indonesia"];
export const POPULAR_SEARCHES = ["Nike Dunk", "Samba", "Compass", "New Balance 530", "Chuck 70", "Vans", "sepatu lokal"];

export const formatIDR = (n) =>
  "Rp" + Number(n || 0).toLocaleString("id-ID");

export const discountPct = (p) =>
  p.original_price > p.price ? Math.round((1 - p.price / p.original_price) * 100) : 0;

/** Ambil video id YouTube dari semua bentuk link (watch, shorts, live, embed, youtu.be, ID polos). */
export function youtubeId(url = "") {
  const u = String(url || "").trim();
  if (!u) return null;
  const m =
    u.match(/[?&]v=([\w-]{6,})/) ||
    u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)\/)([\w-]{6,})/) ||
    u.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}

/** ID video TikTok dari link penuh / embed (link pendek vm/vt tidak mengandung ID). */
export function tiktokId(url = "") {
  const u = String(url || "").trim();
  if (!u) return null;
  const m =
    u.match(/tiktok\.com\/(?:embed\/v2\/|@[^/]+\/video\/|[^?#]*?\/video\/)(\d{8,})/i) ||
    u.match(/^(\d{8,})$/);
  return m ? m[1] : null;
}

/** ID video Vimeo dari link halaman / player. */
export function vimeoId(url = "") {
  const u = String(url || "").trim();
  if (!u) return null;
  const m =
    u.match(/player\.vimeo\.com\/video\/(\d{5,})/i) ||
    u.match(/vimeo\.com\/(?:channels\/[^/]+\/)?(\d{5,})/i) ||
    u.match(/^\d{5,}$/);
  return m ? m[1] : null;
}

/** ID file Google Drive dari berbagai bentuk link share. */
export function driveId(url = "") {
  const u = String(url);
  if (!u.includes("drive.google.com")) return null;
  const m = u.match(/\/file\/d\/([\w-]+)/) || u.match(/[?&]id=([\w-]+)/);
  return m ? m[1] : null;
}
/** ID Drive longgar: termasuk ID polos hasil tempelan lama. */
function driveIdLoose(url = "") {
  const u = String(url || "").trim();
  return driveId(u) || (/^[\w-]{20,}$/.test(u) ? u : null);
}
/** Ubah link Drive apa pun menjadi URL gambar langsung. */
export function normalizeDriveImage(url = "") {
  const id = driveId(url);
  return id ? `https://drive.google.com/uc?export=view&id=${id}` : url;
}
/** URL embed pratinjau video Google Drive. */
export function drivePreviewUrl(url = "") {
  const id = driveId(url);
  return id ? `https://drive.google.com/file/d/${id}/preview` : url;
}
/** True bila URL menunjuk berkas video langsung (.mp4/.webm/.mov/.m4v, blob:, data:). */
export function isDirectVideo(url = "") {
  const u = String(url || "").trim();
  return /^(blob:|data:video\b)/i.test(u) || /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(u);
}

function urlHost(raw = "") {
  try { return new URL(String(raw)).hostname.toLowerCase(); } catch { return ""; }
}

/**
 * Normalisasi link video dari pengguna menjadi URL kanonis yang bisa disimpan.
 * kindHint boleh: "youtube" | "tiktok" | "vimeo" | "drive" | "file" | "".
 * Link pencarian YouTube ditolak (mengembalikan "").
 */
export function normalizeVideoUrl(url = "", kindHint = "") {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (raw.includes("youtube.com/results")) return "";
  const kind = String(kindHint || "").toLowerCase();
  const yid = youtubeId(raw);
  if (yid && (kind === "youtube" || /youtu/i.test(raw) || /^[\w-]{11}$/.test(raw))) {
    return `https://www.youtube.com/watch?v=${yid}`;
  }
  const ttid = tiktokId(raw);
  if (ttid && (kind === "tiktok" || /tiktok/i.test(raw))) {
    return raw.startsWith("http") ? raw.split("#")[0] : `https://www.tiktok.com/video/${ttid}`;
  }
  const vid = vimeoId(raw);
  if (vid && (kind === "vimeo" || /vimeo/i.test(raw))) return `https://vimeo.com/${vid}`;
  const did = driveIdLoose(raw);
  if (did && (kind === "drive" || driveId(raw) || /^[\w-]{20,}$/.test(raw))) {
    return `https://drive.google.com/file/d/${did}/view`;
  }
  if (urlHost(raw).includes("dropbox.com")) {
    return raw.includes("dl=") ? raw.replace(/([?&])dl=0/, "$1dl=1") : raw + (raw.includes("?") ? "&" : "?") + "dl=1";
  }
  return raw;
}

/**
 * Klasifikasikan sumber video produk agar Detail bisa memutar/melemparnya
 * dengan benar: YouTube, TikTok, Vimeo, Google Drive, berkas sendiri
 * (langsung/.mp4), media sosial lain (tautan buka), atau tautan umum.
 * → { kind, label, id, embedUrl, externalUrl, posterUrl, isEmbed, isDirect }
 */
export function videoSource(url = "") {
  const raw = String(url || "").trim();
  const none = { kind: "none", label: "Belum ada video", id: "", embedUrl: "", externalUrl: "", posterUrl: "", isEmbed: false, isDirect: false };
  if (!raw) return none;
  if (raw.includes("youtube.com/results")) return { ...none, label: "Video belum diatur" };

  const yid = youtubeId(raw);
  if (yid && (/youtube|youtu\.be/i.test(raw) || /^[\w-]{11}$/.test(raw))) {
    return {
      kind: "youtube", label: "YouTube", id: yid,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yid}?autoplay=1&rel=0&playsinline=1`,
      posterUrl: `https://img.youtube.com/vi/${yid}/hqdefault.jpg`,
      externalUrl: `https://www.youtube.com/watch?v=${yid}`,
      isEmbed: true, isDirect: false,
    };
  }

  const ttid = tiktokId(raw);
  const host = urlHost(raw);
  if (/tiktok/i.test(raw) || host.includes("tiktok")) {
    if (ttid) {
      return {
        kind: "tiktok", label: "TikTok", id: ttid,
        embedUrl: `https://www.tiktok.com/embed/v2/${ttid}/`,
        posterUrl: "",
        externalUrl: raw.startsWith("http") ? raw.split("#")[0] : `https://www.tiktok.com/video/${ttid}`,
        isEmbed: true, isDirect: false,
      };
    }
    return { kind: "tiktok", label: "TikTok", id: "", embedUrl: "", posterUrl: "", externalUrl: raw, isEmbed: false, isDirect: false };
  }

  const vid = vimeoId(raw);
  if (vid && (/vimeo/i.test(raw) || /^\d{5,}$/.test(raw))) {
    return {
      kind: "vimeo", label: "Vimeo", id: vid,
      embedUrl: `https://player.vimeo.com/video/${vid}?autoplay=1`,
      posterUrl: "",
      externalUrl: `https://vimeo.com/${vid}`,
      isEmbed: true, isDirect: false,
    };
  }

  const did = driveIdLoose(raw);
  if (did && (driveId(raw) || /^[\w-]{20,}$/.test(raw))) {
    return {
      kind: "drive", label: "Google Drive", id: did,
      embedUrl: `https://drive.google.com/file/d/${did}/preview`,
      posterUrl: "",
      externalUrl: `https://drive.google.com/file/d/${did}/view`,
      isEmbed: true, isDirect: false,
    };
  }

  if (isDirectVideo(raw)) {
    return {
      kind: "file", label: "Video Saya", id: "",
      embedUrl: "", posterUrl: "",
      externalUrl: raw,
      isEmbed: false, isDirect: true,
    };
  }

  const socialLabel =
    host.includes("instagram") ? "Instagram" :
    host.includes("facebook") || host.includes("fb.watch") ? "Facebook" :
    host.includes("dailymotion") ? "Dailymotion" : "";
  if (socialLabel) {
    return { kind: "social", label: socialLabel, id: "", embedUrl: "", posterUrl: "", externalUrl: raw, isEmbed: false, isDirect: false };
  }

  if (/^https?:\/\//i.test(raw)) {
    return { kind: "link", label: "Video Tautan", id: "", embedUrl: "", posterUrl: "", externalUrl: raw, isEmbed: false, isDirect: false };
  }
  return none;
}
