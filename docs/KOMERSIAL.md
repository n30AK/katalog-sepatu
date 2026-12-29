# 💼 SEPATUKITA — Checklist Siap Pakai (APK Pribadi / Tanpa Play Store)

Keputusan pemilik: **tidak masuk Play Store** — aplikasi Android di-install langsung sebagai **APK pribadi (sideload)**. Dokumen ini audit terakhir sebelum dipakai.

## Skor: ±85% — siap dipakai dengan 3 langkah pemilik di bawah

| Aspek | Status | Keterangan |
|---|---|---|
| Katalog (foto, harga, merk, video 14/14) | ✅ Siap | Terverifikasi `tests/smoke.mjs` (47 tes lolos) |
| Pencarian teks + 🎤 suara, filter, etalase | ✅ Siap | Web (Web Speech API) & Android (dialog suara sistem) |
| Keranjang + checkout → tabel `orders` | ✅ Siap* | *setelah schema dijalankan; sebelum itu tersimpan lokal |
| Pengaturan toko & kontak | ✅ Siap | Tab Kelola → **Pengaturan Toko**: nomor WA, contact person, email, jam operasional, nama/alamat usaha, ongkir, instruksi pembayaran — tanpa edit kode |
| Drive foto & video | ✅ Siap | Upload ke Supabase Storage (Drive aplikasi) dari tab Kelola + dukung link Google Drive/Dropbox/URL publik; berkas bisa dikelola (pakai/salin/hapus) |
| Invoice thermal/A4 + PDF | ✅ Siap | Thermal 58/80mm & A4, unduh PDF asli atau cetak langsung, dari Kelola Pesanan |
| Laporan Excel | ✅ Siap | Unduh .xlsx (penjualan, detail item, ringkasan) dari Kelola Pesanan |
| Kelola pesanan | ✅ Siap | Tab Kelola → **Kelola Pesanan**: ubah status (baru/dikonfirmasi/dikirim/selesai/batal) + chat pembeli |
| Halaman legal (privasi/syarat/retur) | ✅ Siap* | *template — isi sesuai usaha Anda |
| Backend Supabase | ⏳ 1 langkah Anda | Jalankan `supabase/schema.sql` sekali + isi `.env` / `android/local.properties`. Konektor sesi tidak punya akses ke project Anda |
| Pembayaran | ⚠️ Manual (by design) | Instruksi transfer/QRIS diatur di Pengaturan Toko dan tampil setelah checkout; konfirmasi manual via WhatsApp. Belum perlu payment gateway selama skala kecil |
| Ongkir | ✅ Manual configurable | Flat + gratis ongkir dari Pengaturan Toko (bukan otomatis per kecamatan) |
| Hak pakai foto produk | ⚠️ Perlu perhatian | Foto awal dari katalog merk/marketplace — ganti dengan foto Anda sendiri untuk keamanan hak cipta |
| APK Android pribadi | ✅ **Sudah ter-build & teruji compile** | GitHub Actions run sukses — artefak `SEPATUKITA-APK` (±12 MB) siap unduh; tidak perlu Play Store / akun developer |
| Pengujian | ✅ Berjalan | `node tests/smoke.mjs` (47 tes) + build web + parse SQL + GitHub Actions compile APK |

## Cara mendapatkan APK pribadi (pilih salah satu)

1. **GitHub Actions (tanpa install apa pun)** — repo ini punya workflow *Build SEPATUKITA APK*. Buka tab **Actions** di GitHub → run terakhir yang sukses → unduh artefak **`SEPATUKITA-APK`** (zip) → ekstrak → `app-debug.apk` → kirim ke HP → ketuk untuk install (izinkan "install dari sumber tidak dikenal"). APK debug langsung bisa dipasang.
2. **Script 1-klik (punya Android Studio/JDK)** — Windows: dobel-klik `android/build-apk.bat`. Linux/Mac: `./android/build-apk.sh`. Hasil: `SEPATUKITA.apk` di folder utama repo.
3. **Android Studio manual** — buka folder `android/` → **Run ▶** ke HP, atau *Build → Build APK(s)*.

> Catatan: APK debug ditandatangani kunci debug — cukup untuk pemakaian pribadi satu toko. Jangan bagikan kunci tersebut ke publik.

## 3 langkah pemilik untuk go-live pribadi

1. **Supabase**: SQL Editor project Anda → jalankan `supabase/schema.sql` → salin URL + anon key ke `.env` (web) dan `android/local.properties` (Android).
2. **Pengaturan Toko** (tab Kelola di aplikasi): isi nomor WhatsApp asli, nama/alamat usaha, ongkir, dan instruksi pembayaran Anda.
3. **Foto & harga**: ganti foto produk dengan milik Anda (upload via AI Studio → otomatis ke Etalase), periksa harga/stok.

## Operasional harian
- Pesanan masuk → tab **Kelola → Kelola Pesanan**: ubah status & chat pembeli.
- Produk baru → tab **Kelola**: upload/generate foto → **Jalankan Semua Agen** → **Simpan & Pasang di Etalase**.
- Keamanan: policy anon-insert pada `products` adalah mode demo — untuk produksi, nonaktifkan di Supabase dan kelola produk lewat login admin.

## Pengujian yang sudah dijalankan otomatis
- `node tests/smoke.mjs` — 47 pemeriksaan data/video/foto/SQL/Android **(semua lolos)**.
- Parse grammar `supabase/schema.sql` (pglast) — 71 statement valid.
- `npm run build` — build produksi web lolos.
- GitHub Actions — **APK Android berhasil di-compile & ter-upload sebagai artefak** (run sukses di tab Actions repo; 2 error compile awal ditemukan via annotations CI lalu diperbaiki). Belum diuji jalan di perangkat fisik — lakukan uji install pertama di HP Anda.
