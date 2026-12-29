import { createClient } from "@supabase/supabase-js";
import { PRODUCTS, BRANDS } from "./data.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const isSupabaseConfigured = Boolean(url && anon && !anon.includes("ISI_"));

export const supabase = isSupabaseConfigured ? createClient(url, anon) : null;

/**
 * Ambil katalog dari Supabase. Jika belum dikonfigurasi / tabel belum ada,
 * otomatis memakai data bawaan (src/data.js) — aplikasi tetap jalan penuh.
 */
export async function fetchProducts() {
  if (!supabase) return { products: PRODUCTS, source: "bawaan" };
  try {
    const { data, error } = await supabase
      .from("products")
      .select("*, brands:brand_id(name,slug)")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    if (!data || data.length === 0) return { products: PRODUCTS, source: "bawaan" };
    const mapped = data.map((r) => ({
      ...r,
      brand: r.brands?.name ?? r.brand_name ?? "Lainnya",
      brand_slug: r.brands?.slug ?? r.brand_slug ?? "",
      gallery: r.gallery?.length ? r.gallery : [r.image_url],
      sizes: r.sizes?.length ? r.sizes : [38, 39, 40, 41, 42, 43, 44, 45],
    }));
    return { products: mapped, source: "supabase" };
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

/** Simpan produk baru dari form admin mini. Mengembalikan {ok, error} */
export async function insertProduct(row) {
  if (!supabase) return { ok: false, error: "Supabase belum dikonfigurasi" };
  const { error } = await supabase.from("products").insert([row]);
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
    const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(50);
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
