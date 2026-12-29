import { BRANDS, formatIDR, normalizeVideoUrl, videoSource } from "./data.js";

/**
 * 📣 Agen Caption — membuat caption promosi siap bagikan dari hasil kerja
 * agen-agen lain (merk, style, warna, kategori, material, harga, video).
 * Menghasilkan varian: Instagram, WhatsApp/Katalog, Judul Marketplace,
 * deskripsi bersih untuk kolom produk, dan hashtag.
 *
 * Aturan kebersihan teks:
 * - merk tidak pernah dobel ("Nike Nike ...") — awalan merk pada nama dibuang
 * - style & kategori tidak dobel ("Style: Lifestyle · Lifestyle")
 * - deskripsi tidak mengulang judulnya sendiri
 * - judul marketplace tanpa frasa berulang
 * - merk dibaca dari brand / brand_name / brand_slug produk
 */

const camel = (s = "") =>
  String(s).replace(/[^a-zA-Z0-9 ]/g, "").split(/\s+/).filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join("");

const cleanBrandName = (name = "") =>
  String(name).replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, "").replace(/\s+/g, " ").trim();

function resolveBrand(product = {}) {
  const direct = cleanBrandName(product.brand || product.brand_name || "");
  if (direct) return direct;
  const slug = String(product.brand_slug || "").trim();
  if (!slug) return "";
  const found = BRANDS.find((b) => b.slug === slug);
  if (found) return cleanBrandName(found.name);
  return slug.split("-").filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** Buang awalan merk dari nama (mis. "Nike Nike Dunk" → "Nike Dunk" via brand+nama bersih). */
function stripBrandPrefix(name = "", brand = "") {
  const n = String(name || "").trim();
  if (!brand || !n) return n;
  const esc = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = n.replace(new RegExp("^" + esc + "\\s+", "i"), "").trim();
  return stripped || n;
}

function firstSentence(text = "", max = 170) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const cut = clean.split(/(?<=[.!?])\s+/)[0];
  return cut.length > max ? cut.slice(0, max - 1).trimEnd() + "…" : cut;
}

function stripLeadingName(sentence = "", fullName = "") {
  let s = String(sentence || "").trim();
  if (fullName && s.toLowerCase().startsWith(fullName.toLowerCase())) {
    s = s.slice(fullName.length).replace(/^[\s—–:,-]+/, "").trim();
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const GENERIC_WORDS = new Set([
  "dan", "dengan", "untuk", "dari", "yang", "ini", "itu", "the", "a", "an", "di", "ke", "pada",
]);

export function captionHashtags(product = {}, style = null) {
  const tags = new Set([
    "SEPATUKITA", "Sneakers", "SepatuOriginal", "SneakersIndonesia",
    "SepatuPria", "SepatuWanita", "OOTD",
  ]);
  const brand = resolveBrand(product);
  if (brand) tags.add(camel(brand));
  if (product.category) tags.add(camel(product.category) === "LokalIndonesia" ? "LocalPride" : camel(product.category));
  if (product.colorway) String(product.colorway).split(/[\s/]+/).slice(0, 2).forEach((w) => w.length > 2 && tags.add(camel(w)));
  if (style?.label) String(style.label).split("/")[0].trim().split(/\s+/).forEach((w) => w.length > 2 && tags.add(camel(w)));
  const cleanName = stripBrandPrefix(product.name || "", brand);
  (String(cleanName).match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || [])
    .filter((w) => !GENERIC_WORDS.has(w.toLowerCase()))
    .slice(0, 3)
    .forEach((w) => tags.add(camel(w)));
  return [...tags].filter(Boolean).slice(0, 14).map((t) => "#" + t);
}

/** Link video yang aman dicantumkan di caption (tanpa data-URL/blob raksasa). */
function captionVideoLine(product = {}) {
  const raw = String(product.video_url || "").trim();
  if (!raw) return "";
  if (/^(data:|blob:)/i.test(raw)) return "\n🎬 Video review tersedia di halaman produk ini.";
  const src = videoSource(raw);
  if (!src.externalUrl || src.kind === "none") return "";
  const url = normalizeVideoUrl(src.externalUrl, src.kind === "file" ? "" : src.kind) || src.externalUrl;
  return `\n🎬 Video review (${src.label}): ${url}`;
}

/**
 * Bangun semua varian caption untuk satu produk.
 * product: { name, brand|brand_name|brand_slug, category, colorway, material,
 *            price, original_price, description, video_url, sizes }
 * style:   objek style dari styleAgent (label, emoji) — opsional
 */
export function generateCaptions(product = {}, style = null) {
  const brand = resolveBrand(product);
  const rawName = String(product.name || "").trim() || "Sneakers Terbaru";
  const cleanName = stripBrandPrefix(rawName, brand);
  const fullName = cleanBrandName([brand, cleanName].filter(Boolean).join(" ")).trim() || rawName;
  const cw = String(product.colorway || "").trim();
  const realMaterial = String(product.material || "").trim();
  const mat = realMaterial || "material pilihan yang awet";
  const cat = String(product.category || "").trim() || "Lifestyle";

  const styleShort = style?.label ? String(style.label).split("/")[0].trim() : "";
  const sameStyleCat = styleShort && styleShort.toLowerCase() === cat.toLowerCase();
  const styleLine = style
    ? `${style.emoji || "👟"} Style: ${styleShort}${sameStyleCat ? "" : ` · ${cat}`}`
    : `Kategori ${cat}`;

  const descSentence = stripLeadingName(firstSentence(product.description), fullName);
  const fallbackHook = `Pilihan ${cat.toLowerCase()} dengan ${mat}${cw ? `, colorway ${cw}` : ""}, nyaman dipakai sepanjang hari.`;
  const hook = descSentence || fallbackHook;
  const matSentence = realMaterial && !hook.toLowerCase().includes(realMaterial.toLowerCase())
    ? ` Dibuat dari ${realMaterial}.`
    : "";

  const price = Number(product.price) || 0;
  const orig = Number(product.original_price) || 0;
  const sizeNums = (Array.isArray(product.sizes) ? product.sizes : [])
    .map((s) => Number(String(s).replace(/[^0-9.]/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);
  const sizes = sizeNums.length ? sizeNums : [38, 39, 40, 41, 42, 43, 44, 45];
  const sizeRange = `EU ${Math.round(Math.min(...sizes))}–${Math.round(Math.max(...sizes))}`;
  const videoLine = captionVideoLine(product);
  const hashtags = captionHashtags(product, style);
  const tagLine = hashtags.join(" ");

  const description = `${fullName}${cw ? ` (${cw})` : ""} — ${hook}${matSentence} Tersedia ukuran ${sizeRange}.`
    .replace(/\s+/g, " ").trim();

  const instagram = [
    `${style?.emoji || "👟"} ${fullName.toUpperCase()}${cw ? ` — ${cw}` : ""}`,
    "",
    hook,
    styleLine,
    price ? `💰 ${formatIDR(price)}${orig > price ? ` (dari ${formatIDR(orig)})` : ""}` : "",
    `📏 Ukuran tersedia: ${sizeRange}`,
    "",
    "🛒 Pesan sekarang lewat aplikasi SEPATUKITA — link di bio!",
    tagLine,
  ].filter((l) => l !== "").join("\n");

  const whatsappParts = [
    `👟 *${fullName}*${cw ? ` (${cw})` : ""}`,
    hook,
    price ? `💰 Harga: *${formatIDR(price)}*${orig > price ? ` (coret ${formatIDR(orig)})` : ""}` : "",
    `📏 Ukuran: ${sizeRange}`,
    styleLine,
  ].filter(Boolean);
  const whatsapp = whatsappParts.join("\n") + videoLine + "\n\nMau pesan? Balas pesan ini ya — kami bantu cek stok & ukurannya!";

  const seen = new Set();
  const uniqPush = (arr, v) => {
    const t = String(v || "").trim();
    if (!t) return;
    const k = t.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    arr.push(t);
  };
  const mp = [];
  uniqPush(mp, fullName);
  if (cw && !fullName.toLowerCase().includes(cw.toLowerCase())) uniqPush(mp, cw);
  uniqPush(mp, "Sepatu");
  uniqPush(mp, cat === "Lokal Indonesia" ? "Lokal" : cat);
  uniqPush(mp, "Sneakers Original");
  uniqPush(mp, "Pria Wanita");
  if (styleShort && styleShort.toLowerCase() !== cat.toLowerCase()) uniqPush(mp, styleShort);
  const marketplace = mp.join(" ").replace(/\s+/g, " ").trim().slice(0, 150);

  return { instagram, whatsapp, marketplace, description, hashtags };
}
