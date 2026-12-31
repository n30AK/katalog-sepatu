// Pengujian smoke otomatis SEPATUKITA — jalankan: node tests/smoke.mjs
import { PRODUCTS, BRANDS, youtubeId, discountPct, normalizeVideoUrl, tiktokId, videoSource } from "../src/data.js";
import { matchBrandFromText, suggestBrandsFromColors } from "../src/brandAgent.js";
import { buildCompareQuery, internalPriceBenchmark, marketplaceLinks, MARKETPLACES } from "../src/priceAgent.js";
import { STYLES, classifyStyle, groupByStyle, styleOf, styleLabel } from "../src/styleAgent.js";
import { captionHashtags, generateCaptions } from "../src/captionAgent.js";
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
    const f = "public/" + g.replace(/^\.?\//, "");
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
ok(kt.includes("WebView"), "APK: WebView menampilkan situs yang sama");
ok(kt.includes("n30ak.github.io/katalog-sepatu"), "APK: memuat situs SEPATUKITA live");
ok(kt.includes("onShowFileChooser"), "APK: upload foto/video dari WebView berfungsi");
ok(kt.includes("EXTRA_ALLOW_MULTIPLE") && kt.includes("ACTION_OPEN_DOCUMENT") && kt.includes("data.clipData"), "APK: Upload Massal bisa memilih banyak foto sekaligus");
ok(kt.includes("useWideViewPort"), "APK: tampilan adaptif mengikuti lebar layar");
ok(kt.includes("loadWithOverviewMode = false") && kt.includes("textZoom = 100") && kt.includes("setInitialScale(0)"), "APK adaptif: viewport device-width persis, tanpa zoom overview desktop");
ok(kt.includes("onConfigurationChanged"), "APK adaptif: rotasi/resize memicu hitung ulang viewport tanpa reload");
ok(fs.readFileSync("android/app/src/main/AndroidManifest.xml", "utf8").includes('configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboardHidden|uiMode"'), "APK adaptif: aktivitas tidak dibuat ulang saat rotasi/split-screen/layar lipat");
ok(fs.readFileSync("android/app/build.gradle.kts", "utf8").includes("versionCode = 26"), "APK: versionCode 26 (1.1.24)");
ok(kt.includes("allowContentAccess = true"), "APK: pemilih berkas galeri untuk upload diizinkan");
ok(kt.includes("shouldOverrideUrlLoading"), "APK: tautan WA/video/telepon dibuka di aplikasi tujuan");
ok(kt.includes("SpeechRecognizer"), "APK: pencarian suara native lewat jembatan WebView");
ok(fs.readFileSync("android/app/src/main/AndroidManifest.xml", "utf8").includes("RECORD_AUDIO"), "APK: izin mikrofon pencarian suara");
ok(!kt.includes("TODO(") && !kt.includes("belum selesai"), "Android: tidak ada TODO tertinggal");
ok(fs.existsSync(".github/workflows/build-apk.yml"), "GitHub Actions build APK ada");


console.log("== Drive, Invoice & Excel ==");
ok(fs.existsSync("src/invoicePdf.js"), "generator PDF invoice ada");
ok(fs.existsSync("src/reportExcel.js"), "generator Excel ada");
const client = fs.readFileSync("src/supabaseClient.js", "utf8");
ok(client.includes("relImg"), "muat produk: path gambar seed dinormalisasi relatif untuk Pages");
ok(fs.existsSync("docs/PASANG-DATABASE.md"), "dokumen: panduan pasang database tersedia");
ok(client.includes("uploadMediaToDrive"), "upload ke Drive (Storage) ada");
ok(client.includes("listDriveFiles"), "daftar berkas Drive ada");
ok(client.includes("deleteDriveFile"), "hapus berkas Drive ada");
ok(sql.includes("product_images_anon_write"), "policy storage anon-write ada");
const app = fs.readFileSync("src/App.jsx", "utf8");
const book = fs.readFileSync("src/MagazineBook.jsx", "utf8");
const css = fs.readFileSync("src/index.css", "utf8");
const readAll = ["src/App.jsx","src/index.css","src/brandAgent.js","src/styleAgent.js","src/captionAgent.js","src/priceAgent.js","src/data.js","src/supabaseClient.js","src/invoicePdf.js","src/reportExcel.js","README.md","docs/KOMERSIAL.md","supabase/schema.sql","android/app/src/main/java/com/sepatukita/katalog/MainActivity.kt"].map((f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } }).join("\n");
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

console.log("== Agen Pembanding Harga ==");
{
  const af1 = PRODUCTS[0];
  const q = buildCompareQuery(af1, BRANDS);
  ok(q.toLowerCase().includes("nike") && q.toLowerCase().includes("air force"), "kata kunci pembanding dari produk: " + q);
  const bench = internalPriceBenchmark(PRODUCTS, af1);
  ok(bench.count >= 1 && bench.median > 0, `benchmark internal katalog: ${bench.count} serupa, median ${bench.median}`);
  const links = marketplaceLinks(q);
  ok(MARKETPLACES.length >= 8 && links.length === MARKETPLACES.length, `${links.length} sumber marketplace`);
  ok(links.find(m => m.name === "Tokopedia").url.includes("tokopedia.com/search"), "link Tokopedia valid");
  ok(links.find(m => m.name === "Shopee").url.includes("shopee.co.id/search"), "link Shopee valid");
  ok(links.every(m => /^https:\/\//.test(m.url)), "semua link sumber HTTPS");
}
ok(!app.includes("Bandingkan Harga di Marketplace") && !app.includes("Caption Siap Bagikan") && !app.includes("Info lengkap, caption & pembanding harga"), "detail produk TANPA caption siap bagikan & pembanding harga");
ok(!book.includes("Buka Halaman Produk") && !book.includes("mag-open-btn"), "tombol Buka Halaman Produk dihapus dari majalah");
ok(book.includes("mag-prod-title\" onClick="), "judul produk majalah bisa diklik membuka detail");
ok(app.includes("Agen Pembanding Harga"), "kartu agen pembanding ada di AI Studio");
ok(!app.includes("Cicilan 0%") && !app.includes('className="installment"'), "detail TANPA baris cicilan/ongkir");


console.log("== Agen Pengenal Style & Caption ==");
ok(app.includes("Agen Pengenal Style") && app.includes("classifyStyle("), "App.jsx memakai Agen Pengenal Style");
ok(app.includes("Agen Caption") && app.includes("generateCaptions("), "App.jsx memakai Agen Caption");
ok(app.includes("autoFillFromImage") && app.includes("handleImageFile"), "App.jsx auto-fill form setelah upload foto");
ok(app.includes("groupByStyle") && app.includes("shelf-group"), "etalase dikelompokkan per style");
const bannedCity = ["Mojo", "kerto, Jawa", " Timur"].join("");
ok(!app.includes(bannedCity) && app.includes("Katalog sepatu digital untuk semua gaya"), "hero diperbarui & footer bersih");
ok(!readAll.includes(bannedCity), "seluruh repo bersih dari nama kota terlarang");
ok(app.includes("bannedRegion"), "pembersih config lama ikut menghapus nama provinsi");
ok(/add column if not exists style/.test(sql), "kolom style tersimpan di skema");
{
  ok(classifyStyle({ name: "Sepatu Lari Pagi", category: "Running" })[0].slug === "running", "style: kata lari -> running");
  ok(classifyStyle({ name: "Hoodie Streetwear Promo" })[0].slug === "streetwear", "style: kata streetwear -> streetwear");
  ok(classifyStyle({ name: "Sepatu Skate Anak", category: "Skate" })[0].slug === "skate", "style: kata skate -> skate");
  ok(classifyStyle({ name: "Sneakers Chunky Platform" })[0].slug === "chunky", "style: kata chunky -> chunky");
  ok(classifyStyle({ name: "Sneakers Kasual Harian", category: "Lifestyle" })[0].slug === "lifestyle", "style: kategori Lifestyle -> lifestyle");
  ok(classifyStyle({ name: "Sepatu Kanvas", category: "Lokal Indonesia" })[0].slug === "lokal", "style: kategori Lokal Indonesia -> lokal");
  ok(classifyStyle({ name: "Sepatu Kulit Kemeja", category: "Klasik" })[0].slug === "klasik", "style: kategori Klasik -> klasik");
  ok(classifyStyle({ name: "Sepatu Kulit Kerja", category: "Smart" })[0].slug === "smart", "style: kategori Smart -> smart");
  ok(styleOf({ style: "skate", name: "Produk X" }) === "skate", "style: styleOf memakai nilai tersimpan");
  ok(styleOf({ name: "Sepatu Lari", category: "Running" }) === "running", "style: styleOf mengklasifikasi ulang bila kosong");
  ok(styleLabel("skate").label === "Skate / Board", "style: styleLabel mengembalikan label");
  const groups = groupByStyle([{ name: "Sepatu Lari", category: "Running" }, { name: "Sneakers Kasual", category: "Lifestyle" }, { name: "Sepatu Lari 2", category: "Running" }]);
  ok(groups.some((g) => g.style.slug === "running" && g.items.length === 2), "style: groupByStyle mengelompokkan");
  ok(STYLES.length === 8, "STYLES berisi 8 style");
  const v = generateCaptions({ name: "Nike Air Force 1 '07", brand: "Nike", price: 1899000, video_url: "https://youtu.be/dQw4w9WgXcQ" });
  ok(v.instagram.length > 40 && v.whatsapp.length > 40 && v.marketplace.length > 10 && v.description.length > 40, "caption: semua varian terisi");
  ok(v.instagram.includes("1.899.000"), "caption: harga terformat Rupiah");
  ok(captionHashtags({ name: "Nike Dunk", brand: "Nike" }).length >= 3, "caption: minimal 3 hashtag");
  ok(/youtu/.test(v.whatsapp) || /youtu/.test(v.instagram), "caption: video tertera");
  const dup = generateCaptions({ name: "Nike Dunk Low", brand: "Nike", price: 0, category: "Lifestyle" }, styleLabel("lifestyle"));
  ok(!dup.whatsapp.includes("Nike Nike") && !dup.description.includes("Nike Nike"), "caption: merk tidak dobel");
  ok(!dup.instagram.includes("Style: Lifestyle · Lifestyle"), "caption: style/kategori tidak dobel");
  const compassCaps = generateCaptions({ name: "Gazelle Low", brand_name: "Compass", price: 399000, category: "Lokal Indonesia" });
  ok(compassCaps.whatsapp.includes("Compass Gazelle"), "caption: brand_name ikut terbaca");
}


console.log("== Teks bersih & Upload Massal ==");
ok(book.includes("ada sepasang yang sedang menunggumu"), "hero baru tanpa daftar fitur teknis");
ok(!app.includes("foto jernih, harga dalam Rupiah"), "frasa produksi lama hilang dari hero");
ok(!app.includes("tersimpan aman di Supabase"), "footer tanpa istilah penyimpanan teknis");
ok(!app.includes("(OCR logo/teks)"), "istilah OCR hilang dari permukaan");
ok(app.includes("harga tengah"), "label harga tengah dipakai");
ok(app.includes("Upload Massal") && app.includes("processBulkFiles"), "Upload Massal ada di aplikasi");
ok(app.includes("saveBulkAll") && app.includes("Simpan Semua ke Majalah"), "simpan massal ke etalase ada");
ok(app.includes("Mengenali foto") && app.includes("bulk-grid"), "panel hasil massal berkelompok ada");
ok(app.includes('accept="image/*" multiple'), "Upload Massal: input mengizinkan banyak berkas");
ok(app.includes("placeholders") && app.includes('e.target.value = ""'), "Upload Massal: semua kartu tampil di muka & input bisa dipakai berulang");


console.log("== Path relatif GitHub Pages ==");
{
  const vc = fs.readFileSync("vite.config.js", "utf8");
  const ix = fs.readFileSync("index.html", "utf8");
  const mf = JSON.parse(fs.readFileSync("public/manifest.webmanifest", "utf8"));
  ok(/base:\s*"\.\//.test(vc), "vite base relatif './'");
  ok(ix.includes('href="manifest.webmanifest"') && !ix.includes('href="/manifest'), "manifest dirujuk relatif");
  ok(mf.start_url === "." && mf.scope === ".", "manifest start_url/scope relatif");
  ok(fs.existsSync(".github/workflows/deploy-pages.yml"), "workflow deploy Pages ada");
  ok(PRODUCTS.every((p) => !p.image_url.startsWith("/")), "foto produk tidak berpath absolut");
}


console.log("== Generator sadar foto upload ==");
ok(app.includes("frameUploadedImage"), "bingkai foto upload dirapikan tanpa mengubah produk");
ok(app.includes("studioFromUpload"), "generator membuat latar studio baru dari foto upload");
ok(app.includes("geminiEditImage"), "mesin AI Gemini img2img ada");
ok(app.includes("generativelanguage.googleapis.com"), "endpoint Gemini terhubung");
ok(app.includes("Kunci AI Gemini"), "kolom kunci Gemini di Pengaturan Toko ada");
ok(app.includes("responseModalities"), "web meminta balasan gambar secara eksplisit");
ok(app.includes("runGeminiKeyTest"), "tombol Tes Kunci Gemini di web ada");
ok(app.includes("gemini-nano-banana-3") && app.includes("gemini-3.5-flash-lite"), "rantai model Nano Banana & teks baru di web");
ok(app.includes("buildImagePrompt"), "Agen Prompt dipakai generator web");
ok(app.includes("Buatkan Prompt dari Produk"), "pratinjau prompt bisa dibuat dari produk");
ok(app.includes("Latar Studio Baru dari Foto"), "label Latar Studio Baru dari Foto ada");
ok(!app.includes("tryImg2Img"), "AI img2img dibuang — produk tidak diubah AI");
ok(app.includes("imageUrl = item.preview"), "Upload Massal menyimpan foto untuk mode lokal");
ok(app.includes("saveLocalRow"), "Upload Massal punya jalur simpan lokal");
ok(!app.includes("deteksi palet warna</small>"), "istilah palet hilang dari kartu agen");


console.log("== Video dari Drive & dapur tersembunyi ==");
ok(!app.includes("File Supabase:") && !app.includes("Cara kerja data"), "panel schema.sql disembunyikan dari aplikasi");
ok(!app.includes("youtube.com/results?search_query="), "video tidak lagi diarahkan ke pencarian YouTube");
ok(app.includes("Drive Aplikasi — Foto & Video Produk"), "video produk bersumber dari Drive Aplikasi");


console.log("== AI Studio Android (Gemini di APK) ==");
{
  const kt = fs.readFileSync("android/app/src/main/java/com/sepatukita/katalog/MainActivity.kt", "utf8");
  ok(kt.includes("BuildConfig.GEMINI_API_KEY"), "kunci Gemini bawaan dari build APK");
  ok(kt.includes("sk-config"), "kunci disuntikkan ke penyimpanan web sekali");
  ok(fs.readFileSync("android/app/build.gradle.kts", "utf8").includes("GEMINI_API_KEY"), "gradle membaca kunci Gemini dari env/local.properties");
  ok(fs.readFileSync(".github/workflows/build-apk.yml", "utf8").includes("secrets.GEMINI_API_KEY"), "workflow menyuntikkan secret GEMINI_API_KEY");
  ok(!kt.includes("supabase/schema.sql"), "teks dapur schema hilang dari APK");
}


console.log("== Agen Prompt ==");
{
  const { buildImagePrompt } = await import("../src/promptAgent.js");
  const base = { brand: "Nike", name: "Air Force 1", colorway: "Triple White", category: "Lifestyle" };
  const p1 = buildImagePrompt(base, { style: "Marketplace White", seed: 3 });
  const p2 = buildImagePrompt(base, { style: "Studio Catalog", seed: 3 });
  ok(p1.includes("Nike") && p1.includes("Air Force 1"), "prompt menyebut identitas produk");
  ok(p1.includes("PRESERVE THE PRODUCT EXACTLY"), "prompt memuat aturan pertahankan produk");
  ok(p1.includes("MATCH THE REFERENCE"), "prompt mengunci sudut kamera foto asli");
  ok(/DO NOT:/.test(p1), "prompt memuat daftar larangan");
  ok(p1 !== p2, "prompt berbeda per gaya gambar");
}

const kt2 = fs.readFileSync("android/app/src/main/java/com/sepatukita/katalog/MainActivity.kt", "utf8");

console.log("== Tingkat perubahan & pemeriksa latar ==");
ok(app.includes("backgroundSignature"), "web memeriksa apakah latar berubah");
ok(app.includes("genStrength"), "tingkat perubahan ada di web");
ok(kt2.includes("injectBuiltInGeminiKey"), "APK menyuntikkan kunci Gemini bawaan");
ok(kt2.includes("loadWithOverviewMode"), "APK adaptif mengikuti lebar layar gadget");
{
  const { buildImagePrompt } = await import("../src/promptAgent.js");
  const pc = buildImagePrompt({ name: "Samba" }, { style: "Studio Catalog", strength: "cinematic" });
  const ps = buildImagePrompt({ name: "Samba" }, { style: "Studio Catalog", strength: "subtle" });
  ok(pc.includes("COMPLETELY REPLACE"), "tingkat sinematik memerintahkan ganti latar total");
  ok(!ps.includes("COMPLETELY REPLACE"), "tingkat latar rapi tidak memaksa ganti total");
}


console.log("== Perbaikan akar masalah generator ==");
ok(app.includes("status !== 404 && e.status !== 403"), "web: rantai model lanjut saat model pertama ditolak (403)");
ok(app.includes("belum tersimpan"), "web: kunci yang baru diketik langsung dipakai");
ok(app.includes("tetap mempertahankan latar asli"), "web: beralih otomatis bila AI tak mengubah latar");
ok(kt2.includes("sk-gemini-injected"), "APK: suntik kunci hanya sekali (tanpa loop reload)");


console.log("== Sumber video review & tab AI Studio ==");
{
  const yt = videoSource("https://youtu.be/dQw4w9WgXcQ?si=x");
  ok(yt.kind === "youtube" && yt.isEmbed && yt.externalUrl.includes("youtube.com/watch?v=dQw4w9WgXcQ"), "video: YouTube youtu.be terdeteksi & bisa diputar");
  const tt = videoSource("https://www.tiktok.com/@toko/video/7301234567890123456");
  ok(tt.kind === "tiktok" && tt.embedUrl.includes("tiktok.com/embed/v2/7301234567890123456") && tiktokId(tt.externalUrl) === "7301234567890123456", "video: TikTok penuh bisa di-embed");
  const ttShort = videoSource("https://vm.tiktok.com/ZMabc123/");
  ok(ttShort.kind === "tiktok" && !ttShort.isEmbed && ttShort.externalUrl.includes("vm.tiktok"), "video: TikTok pendek dibuka di sumber aslinya");
  const ownFile = videoSource("https://contoh.supabase.co/storage/v1/object/public/product-images/videos/review.mp4");
  ok(ownFile.kind === "file" && ownFile.isDirect, "video: berkas MP4 sendiri diputar langsung");
  ok(videoSource("https://vimeo.com/123456789").kind === "vimeo", "video: Vimeo terdeteksi");
  ok(normalizeVideoUrl("dQw4w9WgXcQ", "youtube").includes("watch?v="), "video: ID YouTube polos dinormalisasi");
  ok(normalizeVideoUrl("https://www.youtube.com/results?search_query=nike") === "", "video: link pencarian tetap ditolak");
  ok(app.includes("Pilih Berkas Video") && app.includes("Sumber terdeteksi"), "form: pilihan sumber video + unggahan berkas sendiri ada");
  ok(app.includes("studioSection") && app.includes("Foto Produk") && app.includes("Bantu Otomatis") && app.includes("Data & Simpan"), "AI Studio: menu dikelompokkan dalam tab langkah");
  ok(app.includes("copyText"), "salin teks memakai helper tahan WebView");
}


console.log("== Majalah produk & input sederhana ==");
{
  ok(book.includes("mag-coverpage") && book.includes("mag-prodpage") && book.includes("mag-spread"), "majalah: sampul + halaman produk + bentangan dua halaman ada");
  ok(book.includes("mag-spread-single") && !book.includes("mag-desk-empty") && !css.includes("mag-desk-empty"), "sampul depan: tak ada halaman kosong SEPATUKITA di sebelah kiri");
  ok(book.includes("coverIdx") && book.includes("setInterval") && css.includes("magFadeIn"), "sampul: produk unggulan berganti mengikuti isi majalah");
  ok(app.includes("magazine-head-search") && !app.includes('<div className="magazine-search">'), "majalah fullscreen: pencarian menyatu di header, tak ada baris cari terpisah");
  ok(css.includes(".mag-controls { position:absolute") && css.includes("100svh"), "majalah fullscreen: kontrol melayang, buku memakai tinggi layar");
  ok(css.includes(".mag-prod-imgwrap img { width: 100%; height: 100%; object-fit: contain;"), "halaman produk: foto tampil utuh tidak terpotong");
  ok(app.includes("app-home"), "majalah fullscreen: footer disembunyikan di beranda");
  ok(!app.includes("bottomnav"), "majalah: navigasi bawah yang membingungkan dihapus");
  ok(app.includes("Tambah Sepatu ke Majalah") && app.includes("simple-form"), "input: formulir tiga langkah untuk anak SD ada");
  ok(app.includes("Tampilkan di Majalah!"), "input: tombol simpan satu langkah ada");
  ok(app.includes("Pengaturan Lanjutan (AI Studio, Pesanan, Toko)"), "input: fitur lanjutan tersembunyi di balik satu tombol");
  ok(!app.includes("⬇ Pasang"), "majalah: tombol Pasang disembunyikan dari halaman majalah");
  ok(app.includes("bulk-showcase") && app.includes("Buka Upload Massal"), "input: Upload Massal tampil di halaman Tambah Produk");
  ok(app.includes("uploadMediaToDrive(srcFile)") && app.includes("saveLocalFallback"), "input: foto formulir sederhana diunggah/dicadangkan agar produk tampil di majalah");
  ok(app.includes("agentsOn") && app.includes("Bantu otomatis dengan Multi-Agen AI"), "agen: saklar multi-agen ada (default nyala)");
  ok(app.includes("simpleSubmitRef"), "input: selesai tambah langsung dibuka majalahnya");
  ok(client.includes(".range(") && !client.includes(".limit(200)"), "muat produk: katalog ribuan dimuat berhalaman, bukan dibatasi 200");
  ok(client.includes("PRODUCT_COLUMNS"), "simpan: kolom produk dibersihkan sesuai skema sebelum insert");
  ok(fs.readFileSync("public/sw.js", "utf8").includes("unregister"), "cache: service worker lama dimatikan permanen");
  ok(!fs.readFileSync("index.html", "utf8").includes("serviceWorker.register"), "cache: tidak ada registrasi SW baru");
  ok(app.includes("productsPromise") && app.includes("4000"), "muat awal: majalah tampil maks 4 detik, database di latar belakang");
  ok(app.includes('setQuery("")'), "majalah: pencarian lama direset setiap kembali dari tambah produk");
  ok(client.includes("insertProductMany") && client.includes("tanpa join"), "muat/simpan massal: tahan gagal tanpa join + insert per batch");
  ok(app.includes("dataUrlToFile") && app.includes("legacyWebView") && app.includes("deviceMemory") && app.includes("? 2 : 6"), "massal: pekerja paralel dibatasi di HP lawas/RAM kecil, foto terkompresi");
  ok(css.includes("grid-template-rows: minmax(0, 1fr)") && css.includes(".mag-toc-greet { font-size: 2.9cqw;"), "majalah proporsional: tinggi bentangan terkunci, font daftar isi muat tanpa terpotong");
  ok(book.includes("TOC_PER_PAGE") && book.includes("tocChunks") && !book.includes("slice(0, 120)"), "daftar isi: dipecah per halaman (12/halaman, semua produk, font cqw murni) — tak memanjang, ribuan aman");
  ok(fs.readFileSync(".github/workflows/deploy-pages.yml", "utf8").includes("VITE_SUPABASE_ANON_KEY"), "deploy: build Pages menerima kunci Supabase dari variabel repo");
  ok(app.includes("flushPendingLocals") && app.includes("pendingLocals"), "massal lokal: tulis penyimpanan sekali di akhir, bukan per produk");
  ok(app.includes("items.slice(0, 300)"), "massal: kartu massal dibatasi per kelompok agar browser ringan");
  ok(app.includes("mirrorToLocalCustoms"), "simpan: produk sukses dicerminkan agar tampil setelah refresh");
  ok(client.includes("deleteProduct") && sql.includes("products_anon_delete"), "hapus produk: database bisa menghapus produk tambahan");
  ok(app.includes("seedSlugs"), "produk tambahan: terhitung dari database & perangkat (bukan hanya local-)");
  ok(app.split("\n").some((l) => l.includes("from \"./supabaseClient.js\"") && l.includes("fetchProducts")), "impor: fetchProducts terdaftar di App (tidak ReferenceError)");
  ok(app.includes("header-add-btn") && app.includes("Tambah Produk"), "input: tombol Tambah Produk jelas terlihat di header majalah");
  ok(app.includes('setTab("cari")'), "navigasi: tombol Cari membuka halaman hasil pencarian");
  ok(app.includes('setTab("favorit")'), "navigasi: tombol Favorit di header membuka daftar favorit");
  ok(app.includes("setDark((d) => !d)"), "pengaturan: saklar mode gelap dapat dijangkau di Pengaturan Toko");
  ok(book.includes("Tambah Produk ke Majalah"), "input: tombol tambah produk juga ada di sampul belakang majalah");
  ok(book.includes("isWideLayout") && book.includes("w > 760") && book.includes("orientationchange"), "majalah adaptif: bentangan lebar hanya landscape/layar sangat lebar, tablet potret satu halaman, rotasi dideteksi");
  ok(css.includes("safe-area-inset-top") && css.includes("safe-area-inset-bottom") && css.includes("min-height: 100svh") && css.includes("overflow-x: clip"), "adaptif: safe-area notch & tinggi svh & anti-luber horizontal");
  ok(css.includes("calc(100vh - 150px)") && css.includes("@supports (aspect-ratio: 1 / 1)") && css.includes("height: min(calc((100vw - 40px) / 1.54)"), "WebView lawas (J7 Pro/Android 9): tinggi majalah dari vh eksplisit, aspect-ratio hanya bila didukung");
  ok(css.includes(".mag-legacy") && css.includes("--cqwu") && css.split(".mag-legacy").length > 30, "WebView lawas: ukuran cqw diganti --cqwu terukur JS");
  ok(book.includes("supportsCqw") && book.includes("measureLegacyUnit") && book.includes("mag-legacy"), "deteksi lawas: kelas mag-legacy + pengukuran lebar halaman");
  ok(book.includes("h <= 520") && book.includes("scheduleLegacyMeasure") && book.includes("ResizeObserver"), "landscape pendek: bentangan lebar + --cqwu diukur ulang setelah rotasi (frame berikutnya & ResizeObserver)");
  ok(css.includes("@media (max-height: 500px)"), "landscape pendek: header majalah dipadatkan demi ruang halaman");
  ok(app.includes("heic") && app.includes("maxDim"), "massal: foto HEIC dijelaskan alasannya, kompresi dibatasi di HP lawas");
  ok(app.includes("onPreview") && app.includes("capturedPreview") && app.includes("45000"), "massal: thumbnail tampil segera setelah kompresi, pengenalan timeout tidak membuang foto");
  ok(css.includes("aspect-ratio: 1.85 / 1"), "landscape pendek: bentangan lebih penuh mengikuti ruang layar");
  ok(kt.includes("tidak mengembalikan foto"), "APK massal: pemilih kosong dilaporkan ke pengguna, bukan diam");
  ok(kt.includes("Intent(Intent.ACTION_OPEN_DOCUMENT)") && kt.includes("FLAG_GRANT_READ_URI_PERMISSION"), "APK massal: pemilih dokumen multi baru + izin baca URI, dengan fallback bawaan WebView");
  ok(book.includes("Daftar Isi") && book.includes("mag-toc-row"), "majalah: daftar isi bisa diklik untuk lompat halaman");
  ok(book.includes("mag-sheet-wide") && book.includes("onTouchStart") && css.includes("magFlipNext") && css.includes("rotateY"), "majalah: halaman bisa dibalik (animasi 3D + geser jempol)");
  ok(book.includes("mag-backcover") && book.includes("mag-coverpage"), "majalah: ada sampul depan & sampul belakang");
  ok(book.includes("captionOf") && book.includes("Tonton Video Produk"), "majalah: keterangan produk (manual/caption AI) + tombol video di tiap halaman");
}

console.log(`\nHasil: ${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);
