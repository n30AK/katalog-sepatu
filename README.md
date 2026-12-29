# 👟 SEPATUKITA — Majalah Katalog Sepatu Digital

> 📄 **Mencari `supabase/schema.sql`?** File itu ada di repo ini pada folder [`supabase/schema.sql`](supabase/schema.sql) (branch `arena/ab6044a0-katalog-sepatu` — bukan di `main` sebelum PR digabung). File ini adalah bagian dapur (setup basis data oleh pemilik toko) dan sengaja tidak ditampilkan di dalam aplikasi.

Aplikasi katalog produk sepatu bergaya **majalah**: foto produk, **harga (Rp)**, **link video per produk**, pengelompokan **merk**, **pencarian produk**, dan halaman detail produk dengan video review yang bisa langsung ditonton/di-klik.

Proyek ini dikerjakan otomatis di repo **n30AK/katalog-sepatu** dan disiapkan untuk backend **Supabase** project [`psqoiotvsjdcrehqnnox`](https://supabase.com/dashboard/project/psqoiotvsjdcrehqnnox).

## 📱 Dua aplikasi dalam satu repo

| | Aplikasi Web / PWA (`/`) | Aplikasi Android Native (`/android`) |
|---|---|---|
| Teknologi | React + Vite + Supabase JS | Kotlin + Jetpack Compose + Material 3 |
| Cara pakai | `npm install` → `npm run dev` | Buka folder `android/` di Android Studio |
| Install di HP | **Install sebagai aplikasi (PWA)** dari browser Chrome Android — tanpa Play Store | Build APK dari Android Studio: **Build → Build APK(s)** |
| Data | Supabase (fallback data bawaan identik) | Supabase via REST API (fallback `assets/products.json`) |
| Ukuran | — | minSdk 24 (Android 7+) · target Android 15 |

> Aplikasi web langsung bisa **di-install di Android** sebagai PWA (ikon muncul sendiri, jalan offline, ada tombol "Install Aplikasi"). Aplikasi native Kotlin di `android/` memberikan pengalaman APK sungguhan.

## ✨ Fitur

- **Beranda majalah** — masthead koran, ticker promo berjalan, sampul edisi (produk pilihan), statistik katalog.
- **Pencarian produk + 🎤 pencarian suara** — realtime (multi-kata), **perintah suara** (Web Speech API di web/Chrome dengan bahasa id-ID, dialog suara sistem di Android), riwayat pencarian, pencarian populer, filter hasil.
- **Grup merk** — Nike, Adidas, New Balance, Converse, Vans, Puma, Asics, Reebok, **Compass 🇮🇩**, **Ventela 🇮🇩** + galeri merk yang bisa diklik untuk memfilter.
- **Filter & urutan** — kategori (Lifestyle, Running, Skate, Klasik, Lokal Indonesia), rentang harga, urut: pilihan editor / terbaru / terlaris / rating / harga.
- **Kartu produk** — foto, badge (TERLARIS / BARU / -30% / LOKAL FAVORIT), rating bintang, jumlah terjual, harga coret, chip "▶ Video".
- **Detail produk** — galeri foto (thumbnail), spesifikasi, **pilihan ukuran EU 38–45 + 📏 Panduan Ukuran (EU↔cm/US)**, tombol favorit ♥, bagikan (share/copy link), **📱 QR Code produk** (pindai untuk membuka produk ini; link langsung `#/produk/<slug>` juga bisa dibagikan/ditempel di etalase toko).
- **🌙 Mode gelap** — tombol bulan di masthead, tersimpan otomatis.
- **💰 Pembanding harga & cicilan** — di detail produk: tombol sumber marketplace resmi, median harga katalog serupa, ilustrasi cicilan 0% (3/6/12×), dan info ongkir dari Pengaturan Toko.
- **🎬 Video per produk** — sumber video review bisa dipilih per produk: **YouTube, TikTok, Vimeo, Google Drive, berkas video sendiri (MP4/WebM/MOV), atau tautan lain**. Di halaman detail, video yang bisa di-embed diputar langsung di tempat (poster ▶ → pemutar, autoplay untuk YouTube/Vimeo); link pendek TikTok/media sosial dan berkas tertentu dibuka di sumber aslinya dengan tombol yang jelas. Di form produk tersedia pilihan sumber + unggah berkas video sendiri.
- **Pesan via WhatsApp** — tombol hijau yang merangkai pesan pesanan otomatis (produk + ukuran + harga). Ganti nomor di `src/App.jsx` (`WA_NUMBER`) dan `android/.../MainActivity.kt`.
- **Favorit & Terakhir Dilihat** — tersimpan lokal (localStorage / SharedPreferences).
- **🏪 Etalase Produk** — etalase khusus (tab "Etalase" + seksi di beranda) dengan rak pajang bergaya toko. **Produk yang baru di-upload otomatis dipajang paling depan di etalase** (pita "⬆ UPLOAD BARU" + sorotan produk terbaru), tanpa pengaturan tambahan.
- **🤖 AI Studio — Multi-Agen AI** (tab "Kelola + AI Studio", dikelompokkan dalam tab langkah **📸 Foto Produk · 🤖 Bantu Otomatis · ✨ Gambar Etalase · ✍️ Teks & Caption · 💾 Data & Simpan** agar tidak ramai): **Agen Gambar** (generator gambar AI + analisis palet warna foto upload), **Agen Copywriter** (3 varian deskripsi), **Agen Video** (validasi/buat link video otomatis), **Agen Katalog** (kategori, badge, slug, kata kunci), **🔎 Agen Pengenal Merk** — mengenali merk sepatu dari foto yang di-upload/generate (OCR teks/logo pada gambar via Tesseract, kata kunci nama produk, cadangan palet warna) lengkap dengan tingkat kepercayaan; merk terpilih otomatis mengisi form. Dan **💰 Agen Pembanding Harga** — sekali klik membuka pencarian harga produk yang sama di Tokopedia, Shopee, TikTok Shop, Blibli, Bukalapak, Lazada, Zalora & Google Shopping, plus perbandingan median harga katalog sendiri (tersedia juga untuk klien di halaman detail produk). **🎨 Agen Pengenal Style** — mengenali gaya produk (Lifestyle, Streetwear, Running, Skate, Klasik, Smart, Chunky, Lokal) dan langsung mengelompokkan etalase & katalog per style, dengan filter style di beranda/etalase/pencarian. **📣 Agen Caption** — Caption Generator multi-agen membuat caption Instagram, WhatsApp & judul marketplace siap salin dari merk, style, warna, harga dan video produk (juga tampil di halaman detail produk). **📦 Upload Massal** — pilih banyak foto produk sekaligus (di APK pemilih berkas dipaksa multi-pilih): tiap foto dikenali merk, model, tipe & gayanya lalu dikelompokkan per style; periksa kartu tiap produk, lengkapi harga, sekali klik semua tampil di Etalase. Alur lengkap: upload foto → semua agen menganalisis & mengenali produk → kolom form *Tambah Produk Baru* terisi otomatis sesuai informasi produk (merk, nama model, kategori, warna, style, deskripsi) → sekali simpan langsung dipajang di Etalase. Generator gambar juga mendukung **kunci Gemini AI Studio (gratis, diisi di Pengaturan Toko)** untuk membuat gambar etalase baru sungguhan dari foto upload dengan produk tetap sama; tanpa kunci dipakai latar studio otomatis dari foto itu sendiri. **Agen Prompt** menyusun prompt gambar terstruktur per produk (identitas, warna, material, resep adegan per gaya, kunci sudut kamera, daftar larangan) — di web promptnya tampil di panel generator dan bisa diedit/diacak sebelum Generate. Aplikasi **Android** adalah shell WebView dari situs yang sama persis (https://n30ak.github.io/katalog-sepatu/) sehingga tampilannya identik dengan web, selalu versi terbaru, dan adaptif di semua ukuran layar; tombol Tes Kunci Gemini ada di Pengaturan Toko. Kunci Gemini dapat disuntikkan otomatis ke APK saat build melalui secret repository `GEMINI_API_KEY` (Settings → Secrets and variables → Actions) agar penerima APK tidak perlu memasukkan kunci apa pun — tanpa kunci pun aplikasi tetap berfungsi penuh memakai latar studio otomatis. Semua agen bisa dijalankan satu-satu atau sekaligus dengan tombol "🚀 Jalankan Semua Agen", lengkap dengan log aktivitas agen.
- **✨ Generator Gambar & Upload Foto** — generate foto produk sepatu dengan AI (gratis via Pollinations, pilih gaya Studio/Street/Marketplace), atau **upload foto produk terbaru** (seret & letakkan): foto dikompres otomatis, palet warnanya dideteksi untuk mengisi colorway, lalu sekali **Simpan & Pasang di Etalase** produk langsung mejeng di etalase.
- **☁️ Drive Aplikasi (foto & video produk)** — panel di tab Kelola: **upload foto/video langsung ke Supabase Storage** (bucket `product-images`, URL publiknya otomatis terpakai di produk), daftar berkas, salin URL, pakai ke produk, hapus. Bisa juga **tempel link Google Drive / Dropbox / URL publik apa pun** — otomatis dinormalisasi (foto tampil langsung, video Drive berputar di detail produk, file .mp4 diputar dengan pemutar bawaan).
- **🧾 Invoice generator** — dari Kelola Pesanan: pilih kertas **Thermal 58mm / Thermal 80mm / A4 (printer tinta/laser)**, preview persis aslinya, **unduh PDF asli** atau **cetak langsung** (dialog cetak memilih printer thermal/tinta).
- **📊 Laporan penjualan Excel** — tombol "Unduh Laporan Excel (.xlsx)": sheet Laporan Penjualan, Detail Item, dan Ringkasan (per status & per bulan) dari semua pesanan.
- **⚙️ Pengaturan Toko & Kontak** — menu pengaturan sendiri di tab Kelola: **nomor WhatsApp**, contact person, email, jam operasional, nama/alamat usaha, ongkir & ambang gratis ongkir, instruksi pembayaran — tampil otomatis di footer, halaman legal, checkout, dan invoice.
- **Kelola Katalog (admin mini, tanpa coding)** — tab "Kelola" di aplikasi web: tambah produk dengan mengisi nama, merk, kategori, harga, **URL foto**, **link video**, deskripsi. Tersimpan ke Supabase bila terhubung, atau lokal bila belum.
- **Sumber data live** — aplikasi otomatis beralih ke Supabase begitu `.env`/konfigurasi diisi; ubah foto/harga/video di dashboard Supabase → aplikasi langsung berubah, tanpa update aplikasi.

## 🗄️ Supabase — aktifkan dalam 3 langkah

Konektor Supabase yang terhubung ke sesi ini tidak memiliki akses ke project `psqoiotvsjdcrehqnnox` (hanya project lain yang sedang *paused*), jadi schema disiapkan lengkap di repo dan tinggal dijalankan **sekali** di project Anda:

1. Buka [project Supabase Anda](https://supabase.com/dashboard/project/psqoiotvsjdcrehqnnox) → **SQL Editor** → New query.
2. Tempel seluruh isi **`supabase/schema.sql`** → **Run**. Ini membuat:
   - tabel `brands` & `products` (+ `favorites` untuk fitur akun nanti),
   - Row Level Security (publik bisa membaca katalog aktif; insert anon untuk form tambah-produk; tulis penuh untuk user ter-login/admin),
   - bucket Storage publik **`product-images`** untuk foto produk,
   - fungsi `search_products(q)`, index trigram untuk pencarian cepat,
   - **seed 10 merk + 14 produk** (identik dengan data bawaan aplikasi, termasuk link video-nya).
3. **Project Settings → API**: salin *Project URL* dan *anon key* ke:
   - Web/PWA: salin `.env.example` → `.env`, isi `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`, lalu restart `npm run dev`.
   - Android: salin `android/local.properties.example` → `android/local.properties`, isi `SUPABASE_URL` & `SUPABASE_ANON_KEY`, lalu build ulang.

Setelah itu, **pill "● Supabase Live"** muncul di masthead aplikasi. Mengelola produk cukup dari **Table Editor** Supabase (atau Storage untuk foto) — atau dari tab **Kelola** di aplikasi.

## ▶️ Menjalankan aplikasi web

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # hasil produksi di folder dist/
```

## 🤖 Menjalankan aplikasi Android

1. **Tanpa install apa-apa (disarankan):** buka tab **Actions** di GitHub repo ini → workflow *Build SEPATUKITA APK* → unduh artefak **`SEPATUKITA-APK`** → ekstrak → `app-debug.apk` siap di-install langsung di HP (APK pribadi/sideload, tanpa Play Store).
2. **Script 1-klik:** Windows `android\build-apk.bat`, Linux/Mac `./android/build-apk.sh` — menghasilkan `SEPATUKITA.apk` di folder utama repo (butuh JDK 17 + Android SDK).
3. **Android Studio:** buka folder `android/` → **Run ▶** ke emulator/perangkat, atau **Build → Build APK(s)**. Wrapper Gradle (`gradlew` + jar) sudah disertakan — tidak perlu generate ulang.
   (Opsional) Isi `android/local.properties` dengan kredensial Supabase (lihat langkah Supabase di atas) — tanpa itu aplikasi memakai data bawaan + foto dari assets, tetap jalan penuh secara offline.

Versi library: AGP 8.7.3 · Kotlin 2.0.21 · Compose BOM 2024.10.01 · Coil 2.7.0 · compileSdk/targetSdk 35.

## 💼 Siap pakai sebagai APK pribadi (tanpa Play Store)
Lihat audit lengkap di [`docs/KOMERSIAL.md`](docs/KOMERSIAL.md). Ringkasnya: katalog, pencarian suara, etalase, keranjang+checkout ke Supabase, halaman legal, pengaturan toko (nomor WA/ongkir/pembayaran), dan kelola pesanan sudah tersedia. APK pribadi bisa diunduh dari **GitHub Actions → artefak SEPATUKITA-APK** atau dibuat dengan `android/build-apk.bat`. Pengujian otomatis: `node tests/smoke.mjs`.

## 🗂️ Struktur repo

```
├── index.html, vite.config.js, package.json
├── public/
│   ├── images/            foto produk (14 sepatu + editorial)
│   ├── icon.svg           ikon aplikasi (PWA)
│   ├── manifest.webmanifest
│   └── sw.js              service worker (offline/PWA)
├── src/
│   ├── main.jsx
│   ├── App.jsx            aplikasi web lengkap (beranda, cari, detail+video, favorit, admin)
│   ├── data.js            data bawaan 10 merk + 14 produk (identik dengan seed SQL)
│   ├── supabaseClient.js  koneksi Supabase + fallback otomatis
│   └── index.css          tema majalah editorial
├── supabase/
│   ├── schema.sql         ★ jalankan sekali di SQL Editor (tabel, RLS, storage, seed)
│   └── seed.json          salinan data seed (referensi)
└── android/               proyek aplikasi Android native Kotlin Compose
    ├── app/src/main/assets/products.json + images/   data & foto bawaan (offline)
    └── app/src/main/java/com/sepatukita/katalog/MainActivity.kt
```

## 👟 Katalog awal (14 produk)

Nike Air Force 1 '07 · Nike Dunk Low 'Panda' · Adidas Samba OG · Adidas Gazelle Indoor · New Balance 530 · Converse Chuck 70 Hi · Vans Skate Old Skool · Puma RS-X · Asics Gel-Kayano 32 · Reebok Club C 85 Vintage · **Compass Gazelle Low Black Gum** · **Compass Gazelle Low Cream** · **Ventela Public Low** · Puma RS-X Colour Block — masing-masing dengan foto, harga Rp, rating/terjual, ukuran EU 38–45, dan link video review YouTube.

## 🔧 Kustomisasi cepat

- Nomor WhatsApp toko: `WA_NUMBER` di `src/App.jsx` & `MainActivity.kt`.
- Warna tema: variabel CSS di `src/index.css` (`--accent`, `--paper`, `--ink`) dan warna `Paper/Ink/Accent` di `MainActivity.kt`.
- Tambah produk tanpa coding: tab **Kelola** di aplikasi web, atau Table Editor Supabase (kolom `video_url` = link video apa pun; bila berupa `watch?v=…` akan otomatis ter-embed di detail produk).

---
*SEPATUKITA Indonesia — katalog sepatu digital untuk semua gaya & semua merk 🇮🇩*


## 📦 Download APK (install langsung di Android)

APK terbaru selalu tersedia di: **[SEPATUKITA.apk](https://github.com/n30AK/katalog-sepatu/releases/download/apk-terbaru/SEPATUKITA.apk)** — setiap build sukses otomatis memperbarui berkas di link itu.
Cara install: unduh berkasnya → buka → ketuk **Install** (izinkan "install dari sumber tidak dikenal"/browser bila diminta) → selesai, aplikasi SEPATUKITA langsung bisa dibuka.
