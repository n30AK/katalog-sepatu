// ── 🔎 Agen Pengenal Merk ────────────────────────────────────────────────────
// Mengenali merk sepatu dari: (1) OCR teks/logo pada gambar (Tesseract.js
// dimuat on-demand dari CDN), (2) kata kunci nama/deskripsi produk,
// (3) heuristik palet warna gambar sebagai cadangan.

const SIGNALS = [
  { slug: "nike", name: "Nike", keywords: ["nike", "swoosh", "just do it", "air force", "dunk low", "dunk", "air max", "blazer"] },
  { slug: "adidas", name: "Adidas", keywords: ["adidas", "samba", "three stripes", "originals", "spezial", "gazelle"] },
  { slug: "new-balance", name: "New Balance", keywords: ["new balance", "new-balance", "nb 530", "530", "990", "fresh foam"] },
  { slug: "converse", name: "Converse", keywords: ["converse", "chuck taylor", "chuck 70", "all star"] },
  { slug: "vans", name: "Vans", keywords: ["vans", "old skool", "off the wall", "authentic", "skate old"] },
  { slug: "puma", name: "Puma", keywords: ["puma", "rs-x", "rsx", "running system"] },
  { slug: "asics", name: "Asics", keywords: ["asics", "kayano", "gel-kayano", "gel kayano"] },
  { slug: "reebok", name: "Reebok", keywords: ["reebok", "club c", "club-c"] },
  { slug: "compass", name: "Compass", keywords: ["compass", "gazelle low", "black gum", "retrograde"] },
  { slug: "ventela", name: "Ventela", keywords: ["ventela", "public low"] },
];

/** Cocokkan teks (hasil OCR / nama produk) dengan kamus sinyal tiap merk. */
export function matchBrandFromText(text = "") {
  const t = " " + String(text).toLowerCase() + " ";
  const scored = SIGNALS.map((b) => {
    const matched = [];
    let score = 0;
    for (const kw of b.keywords) {
      if (t.includes(kw)) { matched.push(kw); score += kw.includes(" ") ? 3 : 2; }
    }
    // "compass" disebut eksplisit menimpa ambiguitas "gazelle" (Adidas)
    if (b.slug === "compass" && t.includes("compass")) score += 3;
    if (b.slug === "adidas" && t.includes("compass")) score = Math.max(0, score - 3);
    return { ...b, score, matched };
  }).filter((b) => b.score > 0).sort((a, b2) => b2.score - a.score);

  if (!scored.length) return [];
  const top = scored[0].score;
  const topConf = top >= 6 ? 95 : top >= 4 ? 85 : top >= 3 ? 75 : top >= 2 ? 65 : 50;
  return scored.map((b, i) => ({
    slug: b.slug, name: b.name, matched: b.matched,
    confidence: i === 0 ? topConf : Math.max(30, Math.round(topConf * (b.score / top) * 0.9)),
  }));
}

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

/** Tebakan merk dari palet warna (keyakinan rendah — untuk cadangan). */
export function suggestBrandsFromColors(palette = [], nameHint = "") {
  const t = String(nameHint).toLowerCase();
  const hsl = palette.map(hexToHsl);
  const has = (pred) => hsl.some(pred);
  const out = [];
  const add = (slug, name, confidence, why) => { if (!out.some((o) => o.slug === slug)) out.push({ slug, name, confidence, matched: [why] }); };
  if (has((c) => c.s > 0.55 && (c.h < 15 || c.h > 345) && c.l > 0.25 && c.l < 0.65)) { add("converse", "Converse", 55, "palet merah"); add("puma", "Puma", 45, "palet merah"); }
  if (has((c) => c.l < 0.16) && has((c) => c.l > 0.85)) { add("nike", "Nike", 50, "hitam–putih"); add("vans", "Vans", 48, "hitam–putih"); add("adidas", "Adidas", 44, "hitam–putih"); }
  if (has((c) => c.s < 0.18 && c.l > 0.55 && c.l < 0.85)) add("new-balance", "New Balance", 55, "abu/perak");
  if (t.includes("gazelle") && has((c) => c.h > 20 && c.h < 45 && c.s > 0.3)) add("compass", "Compass", 52, "gum cokelat");
  if (hsl.filter((c) => c.s > 0.5).length >= 3) add("puma", "Puma", 50, "multiwarna");
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

/** Palet dominan gambar (canvas, gambar lokal/dataURL/URL CORS). */
export function paletteFromImage(src) {
  return new Promise((resolve) => {
    if (!src || !/^(data:|https?:)/.test(src)) return resolve([]);
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = 80; c.height = 80;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(img, 0, 0, 80, 80);
          const d = g.getImageData(0, 0, 80, 80).data;
          const buckets = new Map();
          for (let i = 0; i < d.length; i += 16) {
            const key = `${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`;
            const cur = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
            cur.r += d[i]; cur.g += d[i + 1]; cur.b += d[i + 2]; cur.n++;
            buckets.set(key, cur);
          }
          resolve([...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 5)
            .map((v) => "#" + [v.r / v.n, v.g / v.n, v.b / v.n].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")));
        } catch { resolve([]); }
      };
      img.onerror = () => resolve([]);
      img.src = src;
    } catch { resolve([]); }
  });
}

let tessPromise = null;
function loadTesseract() {
  if (typeof window === "undefined") return Promise.reject(new Error("browser only"));
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tessPromise) {
    tessPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js";
      const timer = setTimeout(() => { tessPromise = null; reject(new Error("CDN OCR timeout")); }, 12000);
      sc.onload = () => { clearTimeout(timer); resolve(window.Tesseract); };
      sc.onerror = () => { clearTimeout(timer); tessPromise = null; reject(new Error("CDN OCR gagal dimuat")); };
      document.head.appendChild(sc);
    });
  }
  return tessPromise;
}

/** OCR teks/logo gambar dengan Tesseract.js (bahasa Inggris). */
export async function ocrImageText(src) {
  try {
    const T = await loadTesseract();
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ data: { text: "" } }), 9000));
    const { data } = await Promise.race([T.recognize(src, "eng"), timeout]);
    return data?.text || "";
  } catch { return ""; }
}

/**
 * Kenali merk: OCR gambar (opsional) → kata kunci → palet warna.
 * Mengembalikan { candidates:[{slug,name,confidence,matched}], ocrText, method, palette }
 */
export async function recognizeBrand({ imageUrl = "", nameHint = "", palette = [], useOcr = true } = {}) {
  let ocrText = "";
  const usable = imageUrl && (imageUrl.startsWith("data:") || imageUrl.startsWith("http"));
  if (useOcr && usable) ocrText = await ocrImageText(imageUrl);

  const fromOcr = matchBrandFromText(ocrText);
  if (fromOcr.length && fromOcr[0].confidence >= 60) {
    return { candidates: fromOcr, ocrText, method: "dari logo/tulisan pada foto", palette };
  }

  let pal = palette;
  if (!pal.length && usable) pal = await paletteFromImage(imageUrl);

  const combined = matchBrandFromText(`${ocrText} ${nameHint}`);
  if (combined.length) {
    return { candidates: combined, ocrText, method: ocrText ? "dari tulisan pada foto + nama produk" : "dari nama produk", palette: pal };
  }

  const heur = suggestBrandsFromColors(pal, nameHint);
  return { candidates: heur, ocrText, method: heur.length ? "dari warna pada foto (periksa manual)" : "belum terdeteksi", palette: pal };
}
