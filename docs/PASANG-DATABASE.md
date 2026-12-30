# Pasang Database SEPATUKITA (sekali saja, ±2 menit)

> Kenapa halaman `.../sql/1d912e39-...` hanya menampilkan satu query?
> Itu halaman **satu query tersimpan (snippet)** di SQL Editor — bukan daftar
> seluruh pekerjaan database. Pekerjaan database kita ada di satu file:
> **`supabase/schema.sql`** di repo ini. File itulah yang perlu dijalankan
> sekali di project Anda.

## Langkah 1 — Buka editor query yang bersih
1. Buka Supabase Dashboard project Anda (`psqoiotvsjdcrehqnnox`).
2. Menu kiri **SQL Editor** → tombol **New query** (jangan buka snippet lama).

## Langkah 2 — Tempel SELURUH `schema.sql`
Buka file ini lalu salin **semua isinya** (dari baris pertama sampai terakhir):

- Di repo: `supabase/schema.sql`
- Link mentah (tinggal buka lalu Ctrl+A): https://raw.githubusercontent.com/n30AK/katalog-sepatu/arena/ab6044a0-katalog-sepatu/supabase/schema.sql

Tempel ke editor query tadi, lalu tekan **Run**.

File ini **idempotent** (aman dijalankan berulang): membuat tabel `brands`,
`products`, `favorites`, `orders`, bucket storage `product-images`, semua
policy RLS (termasuk baca-publik & insert-anon untuk aplikasi), seed 10 merk
dan 14 produk. Tanda berhasil: pesan **“Success. No rows returned”** dan hasil
query terakhir menampilkan daftar produk.

## Langkah 3 — Verifikasi (jalankan query ini secara terpisah)
```sql
select count(*) as produk_aktif from public.products where is_active;
select policyname, cmd, roles from pg_policies where tablename = 'products';
select slug, name, is_active from public.products order by created_at desc limit 5;
```
Hasil yang diharapkan: `produk_aktif` ≥ 14, policy `products` mencakup
`SELECT` dan `INSERT ... anon`, produk terbaru Anda muncul di daftar.

## Langkah 4 — Muat ulang aplikasi
Hard refresh situs majalah (Ctrl+Shift+R). Produk dari database kini tampil
di semua perangkat, dan produk baru dari Tambah Produk / Upload Massal
tersimpan permanen.
