import { formatIDR } from "./data.js";

/**
 * 📣 Agen Caption — membuat caption promosi siap bagikan dari hasil kerja
 * agen-agen lain (merk, style, warna, kategori, material, harga, video).
 * Menghasilkan varian: Instagram, WhatsApp/Katalog, Judul Marketplace,
 * deskripsi bersih untuk kolom produk, dan hashtag.
 */

const camel = (s = "") =>
  String(s).replace(/[^a-zA-Z0-9 ]/g, "").split(/\s+/).filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join("");

function firstSentence(text = "", max = 150) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const cut = clean.split(/(?<=[.!?])\s+/)[0];
  return cut.length > max ? cut.slice(0, max - 1).trimEnd() + "…" : cut;
}

export function captionHashtags(product = {}, style = null) {
  const tags = new Set([
    "SEPATUKITA", "Sneakers", "SepatuOriginal", "SneakersIndonesia",
    "SepatuPria", "SepatuWanita", "OOTD",
  ]);
  if (product.brand) tags.add(camel(product.brand));
  if (product.category) tags.add(camel(product.category) === "LokalIndonesia" ? "LocalPride" : camel(product.category));
  if (product.colorway) String(product.colorway).split(/[\s/]+/).slice(0, 2).forEach((w) => w.length > 2 && tags.add(camel(w)));
  if (style?.label) String(style.label).split("/")[0].trim().split(/\s+/).forEach((w) => w.length > 2 && tags.add(camel(w)));
  (String(product.name || "").match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || [])
    .slice(0, 3)
    .forEach((w) => tags.add(camel(w)));
  return [...tags].slice(0, 14).map((t) => "#" + t);
}

/**
 * Bangun semua varian caption untuk satu produk.
 * product: { name, brand, category, colorway, material, price, original_price, description, video_url, sizes }
 * style:   objek style dari styleAgent (label, emoji) — opsional
 */
export function generateCaptions(product = {}, style = null) {
  const brand = product.brand || "";
  const name = product.name || "Sneakers terbaru";
  const fullName = `${brand} ${name}`.trim();
  const cw = product.colorway || "";
  const mat = product.material || "material pilihan yang awet";
  const cat = product.category || "Lifestyle";
  const hook = firstSentence(product.description) ||
    `${fullName} — pilihan ${cat.toLowerCase()} dengan ${mat}${cw ? `, colorway ${cw}` : ""}, nyaman dipakai sepanjang hari.`;
  const price = Number(product.price) || 0;
  const orig = Number(product.original_price) || 0;
  const sizes = (product.sizes && product.sizes.length ? product.sizes : [38, 39, 40, 41, 42, 43, 44, 45]);
  const sizeRange = `EU ${Math.min(...sizes)}–${Math.max(...sizes)}`;
  const styleLine = style ? `${style.emoji || "👟"} Style: ${style.label}` : "";
  const videoLine = product.video_url ? `\n🎬 Video review: ${product.video_url}` : "";
  const hashtags = captionHashtags(product, style);
  const tagLine = hashtags.join(" ");

  const description = `${fullName}${cw ? ` (${cw})` : ""} — ${hook}${mat ? ` Dibuat dari ${mat}.` : ""} Tersedia ukuran ${sizeRange}.`.replace(/\s+/g, " ").trim();

  const instagram = [
    `${style?.emoji || "👟"} ${fullName.toUpperCase()}${cw ? ` — ${cw}` : ""}`,
    "",
    hook,
    styleLine && `${styleLine} · ${cat}`,
    price ? `💰 ${formatIDR(price)}${orig > price ? ` (dari ${formatIDR(orig)})` : ""}` : "",
    `📏 Ukuran tersedia: ${sizeRange}`,
    "",
    `🛒 Pesan sekarang lewat aplikasi SEPATUKITA — link di bio!`,
    tagLine,
  ].filter((l) => l !== "").join("\n");

  const whatsapp = [
    `👟 *${fullName}*${cw ? ` (${cw})` : ""}`,
    hook,
    price ? `💰 Harga: *${formatIDR(price)}*${orig > price ? ` (coret ${formatIDR(orig)})` : ""}` : "",
    `📏 Ukuran: ${sizeRange}`,
    styleLine && `${styleLine} · Kategori ${cat}`,
  ].filter(Boolean).join("\n") + videoLine + `\n\nMau pesan? Balas pesan ini ya — kami bantu cek stok & ukurannya!`;

  const marketplaceParts = [
    brand, name, cw, "Sepatu", cat === "Lokal Indonesia" ? "Lokal" : cat,
    "Sneakers Original", "Pria Wanita",
    style ? style.label.split("/")[0].trim() : "",
  ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const marketplace = marketplaceParts.slice(0, 150);

  return { instagram, whatsapp, marketplace, description, hashtags };
}
