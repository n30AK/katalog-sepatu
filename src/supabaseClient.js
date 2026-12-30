import { createClient } from "@supabase/supabase-js";
import { PRODUCTS, BRANDS } from "./data.js";

const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const url = import.meta.env.VITE_SUPABASE_URL || lsGet("sk-supabase-url");
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY || lsGet("sk-supabase-anon");
export const isSupabaseConfigured = Boolean(url && anon && !anon.includes("ISI_"));

export const supabase = isSupabaseConfigured ? createClient(url, anon) : null;

/**
 * Ambil katalog dari Supabase. Jika belum dikonfigurasi / tabel belum ada,
 * otomatis memakai data bawaan (src/data.js) — aplikasi tetap jalan penuh.
 */
export async function fetchProducts() {
  if (!supabase) return { products: PRODUCTS, source: "bawaan" };
  const PAGE = 1000;
  const fetchPage = async (from, select) => {
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout muat produk")), 15000));
    const req = supabase.from("products").select(select)
      .eq("is_active", true).order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    return Promise.race([req, timeout]);
  };
  try {
    let all = [];
    let usedJoin = true;
    for (const select of ["*, brands:brand_id(name,slug)", "*"]) {
      all = [];
      try {
        let prevFirst = null;
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await fetchPage(from, select);
          if (error) throw error;
          const rows = data || [];
          if (rows.length && prevFirst != null && rows[0].id === prevFirst) break; // pengaman anti halaman berulang
          if (rows.length) prevFirst = rows[0].id;
          all = all.concat(rows);
          if (rows.length < PAGE || from > 20000) break;
        }
        usedJoin = select !== "*";
        break;
      } catch (e) {
        if (select === "*") throw e;
        console.warn("[SEPATUKITA] relasi brands gagal, muat produk tanpa join:", e.message);
      }
    }
    if (all.length === 0) return { products: PRODUCTS, source: "bawaan" };
    // Path seed "/images/..." absolut → relatif, agar benar di subpath GitHub Pages.
    const relImg = (u) => (typeof u === "string" && u.startsWith("/images/") ? u.slice(1) : u);
    const mapped = all.map((r) => ({
      ...r,
      brand: r.brands?.name ?? r.brand_name ?? "Lainnya",
      brand_slug: r.brands?.slug ?? r.brand_slug ?? "",
      image_url: relImg(r.image_url) || "",
      gallery: (r.gallery?.length ? r.gallery : [r.image_url]).map(relImg).filter(Boolean),
      sizes: r.sizes?.length ? r.sizes : [38, 39, 40, 41, 42, 43, 44, 45],
    }));
    return { products: mapped, source: usedJoin ? "supabase" : "supabase-tanpa-join" };
  } catch (e) {
    console.warn("[SEPATUKITA] Supabase belum siap, pakai data bawaan:", e.message);
    return { products: PRODUCTS, source: "bawaan" };
  }
}

export async function fetchBrands() {
  if (!supabase) return BRANDS;
  try {
    const { data, error } = await supabase.from("brands").select("*").order("name");
    if (error || !data?.length) return BRANDS;
    return data;
  } catch {
    return BRANDS;
  }
}

/** Kolom products yang sah sesuai schema.sql — kolom lain dibuang agar insert tidak ditolak. */
const PRODUCT_COLUMNS = ["brand_id", "brand_name", "name", "slug", "category", "price", "original_price", "rating", "sold", "badge", "is_featured", "is_new", "is_active", "image_url", "gallery", "description", "material", "colorway", "style", "video_url", "video_title", "sizes"];

function sanitizeProductRow(row) {
  const clean = {};
  for (const col of PRODUCT_COLUMNS) if (row[col] !== undefined) clean[col] = row[col];
  if (clean.brand_id != null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(clean.brand_id))) clean.brand_id = null;
  if (clean.price != null) clean.price = Number(clean.price) || 0;
  if (clean.original_price != null) clean.original_price = Number(clean.original_price) || null;
  if (!clean.image_url && Array.isArray(clean.gallery) && clean.gallery.length) clean.image_url = clean.gallery[0];
  return clean;
}

/** Simpan produk baru dari form admin mini. Mengembalikan {ok, error} */
export async function insertProduct(row) {
  if (!supabase) return { ok: false, error: "Supabase belum dikonfigurasi" };
  const { error } = await supabase.from("products").insert([sanitizeProductRow(row)]);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Simpan BANYAK produk sekaligus (chunk 100 baris per permintaan). Mengembalikan {ok, count, failed:[indeks], error} */
export async function insertProductMany(rows) {
  if (!supabase) return { ok: false, count: 0, failed: rows.map((_, i) => i), error: "Supabase belum dikonfigurasi" };
  const cleanRows = rows.map(sanitizeProductRow);
  const failed = [];
  let count = 0;
  let firstError = "";
  for (let i = 0; i < cleanRows.length; i += 100) {
    const chunk = cleanRows.slice(i, i + 100);
    const { error } = await supabase.from("products").insert(chunk);
    if (!error) { count += chunk.length; continue; }
    if (!firstError) firstError = error.message;
    // Satu baris buruk dalam chunk tidak boleh menggagalkan semuanya — coba per baris.
    for (let j = 0; j < chunk.length; j++) {
      const r = await supabase.from("products").insert([chunk[j]]);
      if (r.error) failed.push(i + j); else count++;
    }
  }
  return { ok: failed.length === 0, count, failed, error: firstError };
}

/** Hapus produk dari database (tombol Hapus di daftar Produk Tambahan). */
export async function deleteProduct(id) {
  if (!supabase) return { ok: false, error: "Supabase belum dikonfigurasi" };
  const { error } = await supabase.from("products").delete().eq("id", id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Simpan pesanan checkout ke tabel `orders`. */
export async function insertOrder(row) {
  if (!supabase) return { ok: false, error: "Supabase belum dikonfigurasi" };
  const { error } = await supabase.from("orders").insert([row]);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Ambil daftar pesanan (untuk panel kelola admin). */
export async function fetchOrders() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(1000);
    if (error) throw error;
    return data || [];
  } catch (e) { console.warn("[SEPATUKITA] fetchOrders gagal:", e.message); return null; }
}

export async function updateOrderStatus(id, status) {
  if (!supabase) return { ok: false, error: "Supabase belum dikonfigurasi" };
  const { error } = await supabase.from("orders").update({ status }).eq("id", id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * ☁️ "Drive aplikasi" — unggah foto/video ke Supabase Storage bucket
 * `product-images`, lalu kembalikan URL publiknya.
 */
export async function uploadMediaToDrive(file, kindHint = "") {
  if (!supabase) return { ok: false, error: "Supabase belum dikonfigurasi" };
  try {
    const isVideo = file.type?.startsWith("video") || kindHint === "video";
    const ext = (file.name.split(".").pop() || (isVideo ? "mp4" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const safe = file.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "produk";
    const path = `${isVideo ? "videos" : "images"}/${Date.now()}-${safe}.${ext}`;
    const { error } = await supabase.storage.from("product-images").upload(path, file, { cacheControl: "3600", contentType: file.type || undefined });
    if (error) return { ok: false, error: error.message };
    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    return { ok: true, url: data.publicUrl, path };
  } catch (e) { return { ok: false, error: e.message }; }
}

/** Daftar berkas di Drive aplikasi (images/ + videos/). */
export async function listDriveFiles() {
  if (!supabase) return null;
  try {
    const out = [];
    for (const prefix of ["images", "videos"]) {
      const { data, error } = await supabase.storage.from("product-images").list(prefix, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
      if (error) continue;
      for (const f of data || []) {
        if (!f.name || f.name === ".emptyFolderPlaceholder") continue;
        const path = `${prefix}/${f.name}`;
        out.push({ name: f.name, path, kind: prefix === "videos" ? "video" : "foto", url: supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl });
      }
    }
    return out;
  } catch (e) { console.warn("[SEPATUKITA] listDriveFiles:", e.message); return null; }
}

export async function deleteDriveFile(path) {
  if (!supabase) return { ok: false, error: "Supabase belum dikonfigurasi" };
  const { error } = await supabase.storage.from("product-images").remove([path]);
  return error ? { ok: false, error: error.message } : { ok: true };
}
