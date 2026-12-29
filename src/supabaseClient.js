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
