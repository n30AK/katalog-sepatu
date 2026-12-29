// ── 🎨 Agen Pengenal Style ───────────────────────────────────────────────────
// Mengenali gaya/style sebuah sepatu dari nama, deskripsi, kategori, material
// & colorway produk (ditambah palet warna bila tersedia), lalu mengelompokkan
// produk berdasarkan style-nya. Murni lokal & deterministik — bisa dites.

export const STYLES = [
  { slug: "lifestyle", label: "Lifestyle / Harian", emoji: "👟", desc: "Nyaman dipakai sehari-hari & mudah dipadukan dengan outfit apa pun", keywords: ["lifestyle", "harian", "sehari-hari", "versatile", "effortless", "kasual", "daily", "cocok dengan outfit"] },
  { slug: "streetwear", label: "Streetwear / Urban", emoji: "🔥", desc: "Gaya jalanan yang berani dan menjadi statement", keywords: ["streetwear", "urban", "street", "jalanan", "hip hop", "statement", "bold", "berani", "cargo", "ikon jalanan"] },
  { slug: "running", label: "Running / Sport", emoji: "🏃", desc: "Performa untuk lari & olahraga", keywords: ["running", "lari", "marathon", "performance", "performa", "olahraga", "stabilitas", "breathable", "gel"] },
  { slug: "skate", label: "Skate / Board", emoji: "🛹", desc: "Dibuat untuk skateboard & budaya papan", keywords: ["skate", "skateboard", "papan", "waffle", "duracap", "board"] },
  { slug: "klasik", label: "Klasik / Retro", emoji: "🏛️", desc: "Siluet legendaris yang tak lekang oleh waktu", keywords: ["klasik", "retro", "vintage", "legendaris", "heritage", "timeless", "1970", "1985", "1950", "ikonik", "abadi"] },
  { slug: "smart", label: "Smart / Semi-Formal", emoji: "👔", desc: "Bersih, rapi, dan elegan untuk semi-formal", keywords: ["formal", "semi-formal", "minimalis", "clean", "kulit premium", "old money", "tennis", "court", "rapi", "elegan"] },
  { slug: "chunky", label: "Chunky / Statement", emoji: "💥", desc: "Sol tebal dengan karakter berani", keywords: ["chunky", "tebal", "oversized", "rs-x", "rsx", "bantalan tebal"] },
  { slug: "lokal", label: "Lokal Indonesia", emoji: "🇮🇩", desc: "Karya anak negeri, favorit lokal", keywords: ["lokal", "indonesia", "anak negeri", "compass", "ventela", "buatan indonesia", "local pride"] },
];

const CATEGORY_BOOST = {
  lifestyle: ["lifestyle"],
  running: ["running"],
  skate: ["skate"],
  klasik: ["klasik"],
  "lokal indonesia": ["lokal"],
  smart: ["smart"],
  streetwear: ["streetwear"],
  chunky: ["chunky"],
};

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s, l };
}

/**
 * Klasifikasikan style produk. Mengembalikan daftar style terurut skor:
 * [{ slug, label, emoji, score, confidence, matched }]
 */
export function classifyStyle(product = {}, palette = []) {
  const text = [product.name, product.brand, product.category, product.colorway, product.material, product.description]
    .filter(Boolean).join(" ").toLowerCase();
  const catBoosts = CATEGORY_BOOST[String(product.category || "").toLowerCase()] || [];

  const scored = STYLES.map((st) => {
    const matched = [];
    let score = 0;
    for (const kw of st.keywords) {
      if (text.includes(kw)) { matched.push(kw); score += kw.includes(" ") ? 3 : 2; }
    }
    if (catBoosts.includes(st.slug)) { score += 3; matched.push("kategori: " + product.category); }
    return { ...st, score, matched };
  });

  const hsl = (palette || []).map(hexToHsl);
  const bump = (slug, why) => {
    const s = scored.find((x) => x.slug === slug);
    if (s) { s.score += 1; s.matched.push(why); }
  };
  if (hsl.filter((c) => c.l > 0.85).length >= 2) { bump("smart", "palet putih bersih"); bump("lifestyle", "palet putih bersih"); }
  if (hsl.some((c) => c.s > 0.55 && (c.h < 20 || c.h > 330))) { bump("streetwear", "palet merah menyala"); bump("chunky", "palet merah menyala"); }
  if (hsl.filter((c) => c.s > 0.5).length >= 3) { bump("chunky", "palet multiwarna"); bump("streetwear", "palet multiwarna"); }
  if (hsl.some((c) => c.h > 18 && c.h < 48 && c.s > 0.3 && c.l > 0.18 && c.l < 0.62)) { bump("lokal", "aksen gum"); bump("klasik", "aksen gum"); }

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => ({
      slug: s.slug, label: s.label, emoji: s.emoji, score: s.score, matched: s.matched,
      confidence: Math.min(96, 45 + s.score * 7),
    }));
}

/** Slug style utama produk (pakai field tersimpan bila valid, jika tidak klasifikasi ulang). */
export function styleOf(product = {}) {
  if (product.style && STYLES.some((s) => s.slug === product.style)) return product.style;
  return classifyStyle(product)[0]?.slug || "lifestyle";
}

export function styleLabel(slug) {
  return STYLES.find((s) => s.slug === slug) || STYLES[0];
}

/** Kelompokkan produk berdasarkan style utamanya (urut mengikuti daftar STYLES). */
export function groupByStyle(products = []) {
  return STYLES
    .map((st) => ({ style: st, items: products.filter((p) => styleOf(p) === st.slug) }))
    .filter((g) => g.items.length);
}
