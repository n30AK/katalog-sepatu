// Pengujian smoke otomatis SEPATUKITA — jalankan: node tests/smoke.mjs
import { PRODUCTS, BRANDS, youtubeId, discountPct } from "../src/data.js";
import { matchBrandFromText, suggestBrandsFromColors } from "../src/brandAgent.js";
import fs from "fs";

let pass = 0, fail = 0;
const ok = (cond, label) => { if (cond) { pass++; console.log("  ✓", label); } else { fail++; console.log("  ✗ GAGAL:", label); } };

console.log("== Data katalog ==");
ok(PRODUCTS.length === 14, `14 produk (ada ${PRODUCTS.length})`);
ok(BRANDS.length === 10, `10 merk (ada ${BRANDS.length})`);
ok(new Set(PRODUCTS.map(p => p.slug)).size === PRODUCTS.length, "slug produk unik");
ok(PRODUCTS.every(p => p.video_url && p.video_url.includes("youtube.com/watch?v=")), "semua produk punya link video watch?v=");
ok(PRODUCTS.every(p => youtubeId(p.video_url)), "semua video bisa di-embed (ID valid)");
ok(PRODUCTS.every(p => p.price > 0), "semua harga > 0");
ok(PRODUCTS.every(p => p.sizes && p.sizes.length >= 5), "semua produk punya pilihan ukuran");
ok(PRODUCTS.every(p => BRANDS.some(b => b.slug === p.brand_slug)), "merk semua terdaftar di BRANDS");
ok(PRODUCTS.every(p => !p.image_url.startsWith("data:")), "foto bawaan bukan data-URI raksasa");

console.log("== Berkas foto ada ==");
for (const p of PRODUCTS) {
  for (const g of p.gallery || []) {
    const f = "public" + g;
    ok(fs.existsSync(f), `${p.slug}: ${g}`);
  }
}

console.log("== Supabase schema ==");
const sql = fs.readFileSync("supabase/schema.sql", "utf8");
ok(sql.includes("create table if not exists public.products"), "tabel products");
ok(sql.includes("create table if not exists public.brands"), "tabel brands");
ok(sql.includes("create table if not exists public.orders"), "tabel orders");
ok(sql.includes("enable row level security"), "RLS aktif");
ok((sql.match(/insert into public\.products/g) || []).length === 14, "seed 14 produk di SQL");
ok((sql.match(/youtube\.com\/watch/g) || []).length >= 14, "14 link video di SQL");
ok(fs.readFileSync("public/schema.sql", "utf8") === sql, "public/schema.sql identik dengan supabase/schema.sql");

console.log("== Android ==");
const aj = JSON.parse(fs.readFileSync("android/app/src/main/assets/products.json", "utf8"));
ok(aj.products.length === 14, "assets Android: 14 produk");
ok(aj.products.every(p => p.video_url.includes("youtube.com/watch?v=")), "assets Android: semua punya video");
ok(fs.existsSync("android/gradle/wrapper/gradle-wrapper.jar"), "gradle-wrapper.jar ada");
ok(fs.existsSync("android/gradlew") && fs.existsSync("android/gradlew.bat"), "script gradlew ada");
const kt = fs.readFileSync("android/app/src/main/java/com/sepatukita/katalog/MainActivity.kt", "utf8");
ok(kt.includes("startVoiceSearch"), "Android: pencarian suara ada");
ok(kt.includes("etalasePreview"), "Android: seksi etalase ada");
ok(!kt.includes("TODO(") && !kt.includes("belum selesai"), "Android: tidak ada TODO tertinggal");
ok(fs.existsSync(".github/workflows/build-apk.yml"), "GitHub Actions build APK ada");


console.log("== Drive, Invoice & Excel ==");
ok(fs.existsSync("src/invoicePdf.js"), "generator PDF invoice ada");
ok(fs.existsSync("src/reportExcel.js"), "generator Excel ada");
const client = fs.readFileSync("src/supabaseClient.js", "utf8");
ok(client.includes("uploadMediaToDrive"), "upload ke Drive (Storage) ada");
ok(client.includes("listDriveFiles"), "daftar berkas Drive ada");
ok(client.includes("deleteDriveFile"), "hapus berkas Drive ada");
ok(sql.includes("product_images_anon_write"), "policy storage anon-write ada");
const app = fs.readFileSync("src/App.jsx", "utf8");
ok(app.includes("InvoicePaper"), "komponen invoice (thermal/A4) ada");
ok(app.includes("Unduh Laporan Excel"), "tombol laporan Excel ada");
ok(app.includes("Drive Aplikasi"), "panel Drive Aplikasi ada");
ok(app.includes("contactPerson"), "menu contact person ada");
ok(app.includes("drivePreviewUrl") && app.includes("isDirectVideo"), "detail mendukung video Drive & mp4");

console.log("== Agen Pengenal Merk & fitur kemudahan ==");
ok(matchBrandFromText("NIKE AIR FORCE 1 swoosh")[0]?.slug === "nike", "OCR/teks Nike dikenali");
ok(matchBrandFromText("adidas samba og")[0]?.slug === "adidas", "teks Adidas Samba dikenali");
ok(matchBrandFromText("sepatu compass gazelle low black gum")[0]?.slug === "compass", "Compass Gazelle tidak tertukar Adidas");
ok(matchBrandFromText("ventela public low")[0]?.slug === "ventela", "teks Ventela dikenali");
ok(suggestBrandsFromColors(["#c8102e", "#eeeeee"])[0]?.slug === "converse", "palet merah menyarankan Converse");
ok(app.includes("Agen Pengenal Merk"), "kartu Agen Pengenal Merk ada di aplikasi");
ok(app.includes("Panduan Ukuran"), "panduan ukuran ada");
ok(app.includes("QR Produk"), "QR produk ada");
ok(app.includes("#/produk/"), "deep link per produk ada");
ok(app.includes("sk-dark"), "mode gelap ada");

console.log(`\nHasil: ${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);
