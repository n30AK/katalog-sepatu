# 💼 SEPATUKITA — Checklist Kesiapan Komersial (Go-Live)

Dokumen audit: apa yang **sudah siap**, apa yang **harus Anda kerjakan** (butuh akun/data bisnis), dan tahap urutan go-live.

## Skor saat ini: ±75% — "Siap jualan manual via WhatsApp, belum full-commerce otomatis"

| Aspek | Status | Keterangan |
|---|---|---|
| Katalog (foto, harga, merk, video) | ✅ Siap | 14 produk bawaan; edit bebas di Supabase / tab Kelola |
| Pencarian (teks + 🎤 suara), filter, etalase | ✅ Siap | Beranda, Cari, Etalase, Favorit |
| Keranjang + checkout | ✅ Siap* | Order tersimpan ke tabel `orders` Supabase (setelah schema dijalankan) + dikirim ke admin via WhatsApp |
| Halaman legal (privasi/syarat/retur) | ⚠️ Template | Isi nama & alamat resmi usaha Anda |
| Backend Supabase | ⏳ 1 langkah Anda | Jalankan `supabase/schema.sql` + isi `.env` (anon key) — konektor sesi ini tidak punya akses ke project Anda |
| Nomor WhatsApp toko | ⏳ Ganti placeholder | `6281234567890` → nomor asli Anda (`WA_NUMBER` di `src/App.jsx` & `MainActivity.kt`) |
| Pembayaran online (QRIS/VA/e-wallet) | ❌ Belum | Saat ini konfirmasi manual via chat. Tambah Midtrans/Xendit bila ingin checkout bayar langsung di aplikasi |
| Ongkir otomatis | ❌ Belum | Flat Rp15rb, gratis ≥ Rp500rb. Integrasi RajaOngkir untuk ongkir per kecamatan |
| Hak pakai foto produk | ⚠️ Perlu perhatian | Foto awal dari katalog merk/marketplace — untuk jualan resmi gunakan foto milik sendiri / izin supplier agar aman dari klaim hak cipta |
| Aplikasi Android (APK) | ⚠️ Proyek siap, belum dibuild | Build di Android Studio → APK/AAB bertanda tangan (keystore Anda). Belum diuji di perangkat fisik dari sini |
| Play Store | ❌ Belum | Butuh akun Play Console (sekali bayar ±US$25), privacy policy URL (URL publik dari halaman legal di aplikasi), listing |
| Domain & hosting publik | ❌ Belum | Preview saat ini hanya untuk demo. Deploy `dist/` ke hosting (Netlify/Vercel/your server) dengan domain sendiri + HTTPS |
| Keamanan admin | ⚠️ Mode demo | Policy anon-insert di schema memudahkan demo — untuk produksi batasi: hapus policy anon untuk `products`, dan gunakan login admin (Supabase Auth) untuk mengelola |

## Urutan go-live yang disarankan (± 1 hari kerja)

1. **Supabase**: SQL Editor → jalankan `supabase/schema.sql` → salin URL + anon key ke `.env` (web) & `android/local.properties` (Android) → restart/build.
2. **Ganti identitas**: nomor WA `WA_NUMBER`, teks legal (nama/alamat usaha), hapus/ganti foto yang tidak Anda miliki izinnya, periksa harga & stok.
3. **Deploy web**: `npm run build` → deploy folder `dist/` (Netlify/Vercel) → domain + HTTPS. Uji di Chrome Android: install PWA, pencarian suara, checkout.
4. **Android**: buka `android/` di Android Studio → isi local.properties → Run di HP fisik → *Build → Generate Signed Bundle/APK* → simpan keystore baik-baik.
5. **Play Store** (opsional tahap 2): akun developer → upload AAB → isi listing + privacy policy URL → kirim review.
6. **Pembayaran otomatis** (tahap 2): daftar Midtrans/Xendit → buat server kecil/Edge Function Supabase untuk Snap/token → hubungkan tombol bayar ke keranjang.
7. **Operasional**: pantau pesanan di Table Editor `orders` (status: baru → dikonfirmasi → dikirim → selesai), cadangkan keystore & anon/service keys, aktifkan email notifikasi pesanan.

## Yang TIDAK boleh dilewatkan sebelum menerima uang publik
- [ ] Foto produk dengan izin yang jelas · [ ] Harga termasuk/pajak jelas
- [ ] Alamat & kontak usaha asli di halaman legal · [ ] Kebijakan retur tampil sebelum checkout
- [ ] Uji transaksi end-to-end (pesan → bayar → kirim) dengan akun sendiri
- [ ] Backup database Supabase terjadwal · [ ] Uji di HP Android kelas menengah (memori kecil)
