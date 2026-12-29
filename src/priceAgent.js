// ── 💰 Agen Pembanding Harga ─────────────────────────────────────────────────
// Menyusun kata kunci pencarian dari produk, membuka pencarian harga yang
// sama di banyak sumber (marketplace/mall/olshop/resmi), dan membandingkan
// dengan harga produk serupa di katalog kita sendiri.
//
// Catatan: harga di sumber eksternal berubah-ubah dan halaman marketplace
// tidak bisa diambil otomatis (dibatasi penalti bot) — karena itu agen
// membuka pencarian resminya di tab baru. Itulah cara tercepat & akurat
// bagi pengguna untuk melihat harga pembanding terkini.

const enc = (q) => encodeURIComponent(q);

export const MARKETPLACES = [
  { name: "Tokopedia", emoji: "🟢", desc: "Mall & seller lokal", make: (q) => `https://www.tokopedia.com/search?st=product&q=${enc(q)}` },
  { name: "Shopee", emoji: "🟠", desc: "Mall & gratis ongkir", make: (q) => `https://shopee.co.id/search?keyword=${enc(q)}` },
  { name: "TikTok Shop", emoji: "🎵", desc: "Shop & affiliate", make: (q) => `https://www.google.com/search?q=${enc(`site:shop.tiktok.com ${q}`)}` },
  { name: "Blibli", emoji: "🔵", desc: "Blibli Mall resmi", make: (q) => `https://www.blibli.com/search?q=${enc(q)}` },
  { name: "Bukalapak", emoji: "🔴", desc: "Olshop Indonesia", make: (q) => `https://www.bukalapak.com/products?search%5Bkeywords%5D=${enc(q)}` },
  { name: "Lazada", emoji: "🟣", desc: "LazMall resmi", make: (q) => `https://www.lazada.co.id/catalog/?q=${enc(q)}` },
  { name: "Zalora", emoji: "🟤", desc: "Fashion mall", make: (q) => `https://www.zalora.co.id/catalog/?q=${enc(q)}` },
  { name: "Google Shopping", emoji: "🛍️", desc: "Semua toko sekaligus", make: (q) => `https://www.google.com/search?tbm=shop&q=${enc(q)}` },
  { name: "Google (semua web)", emoji: "🌐", desc: "Toko resmi & lainnya", make: (q) => `https://www.google.com/search?q=${enc(q + " harga beli")}` },
];

/** Kata kunci pencarian dari produk (merk + nama + colorway). */
export function buildCompareQuery(product = {}, brands = []) {
  const brandName =
    product.brand ||
    brands.find((b) => b.slug === product.brand_slug)?.name ||
    "";
  const parts = [brandName, product.name || "", product.colorway || ""]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return parts || "sepatu sneakers";
}

/** Daftar sumber pembanding lengkap dengan URL siap-klik. */
export function marketplaceLinks(query) {
  return MARKETPLACES.map((m) => ({ name: m.name, emoji: m.emoji, desc: m.desc, url: m.make(query) }));
}

const STOP = new Set(["sepatu", "sneakers", "shoes", "the", "low", "hi", "edition", "original", "official"]);
const tokens = (s = "") =>
  String(s).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));

/**
 * Bandingkan harga produk dengan produk serupa di katalog sendiri.
 * Mengembalikan { count, min, median, max, avg, position, diffPct, similar }
 * position: "di bawah median" | "sekitar median" | "di atas median" | null
 */
export function internalPriceBenchmark(products = [], product = {}) {
  const myTokens = new Set(tokens(`${product.name || ""} ${product.colorway || ""}`));
  const myBrand = String(product.brand || "").toLowerCase();
  const similar = products
    .filter((p) => String(p.id) !== String(product.id))
    .map((p) => {
      let score = 0;
      if (myBrand && String(p.brand || "").toLowerCase() === myBrand) score += 2;
      const overlap = tokens(`${p.name || ""} ${p.colorway || ""}`).filter((t) => myTokens.has(t)).length;
      score += overlap;
      if (p.category && product.category && p.category === product.category) score += 1;
      return { p, score };
    })
    .filter((x) => x.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.p);

  if (!similar.length) return { count: 0, min: 0, median: 0, max: 0, avg: 0, position: null, diffPct: 0, similar: [] };
  const prices = similar.map((p) => Number(p.price) || 0).filter(Boolean).sort((a, b) => a - b);
  const median = prices.length % 2
    ? prices[Math.floor(prices.length / 2)]
    : Math.round((prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2);
  const avg = Math.round(prices.reduce((n, x) => n + x, 0) / prices.length);
  const myPrice = Number(product.price) || 0;
  const diffPct = median && myPrice ? Math.round((1 - myPrice / median) * 100) : 0;
  const position = !myPrice ? null : diffPct >= 8 ? "di bawah median katalog" : diffPct <= -8 ? "di atas median katalog" : "sekitar median katalog";
  return { count: similar.length, min: prices[0], median, max: prices[prices.length - 1], avg, position, diffPct, similar };
}
