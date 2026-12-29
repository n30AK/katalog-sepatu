import * as XLSX from "xlsx";

/**
 * Laporan Penjualan Excel (.xlsx) dari daftar pesanan.
 * Sheet: "Laporan Penjualan" (per order), "Detail Item" (per barang),
 * "Ringkasan" (total per status & per bulan).
 */
export function downloadSalesReport(orders = [], config = {}) {
  const list = [...orders];
  const money = (n) => Number(n || 0);
  const tgl = (o) => (o.created_at ? new Date(o.created_at) : new Date());

  const main = list.map((o, i) => ({
    No: i + 1,
    Tanggal: tgl(o).toLocaleDateString("id-ID"),
    Kode: o.code,
    Nama: o.customer_name || "",
    "No. WhatsApp": o.phone || "",
    Alamat: o.address || "",
    "Jumlah Item": (o.items || []).reduce((n, x) => n + (x.qty || 1), 0),
    Subtotal: money(o.subtotal),
    Ongkir: money(o.shipping),
    Total: money(o.total),
    Pembayaran: o.payment_method || "",
    Status: o.status || "baru",
    Catatan: o.note || "",
  }));

  const detail = [];
  list.forEach((o) => {
    (o.items || []).forEach((it) => {
      detail.push({
        Kode: o.code,
        Tanggal: tgl(o).toLocaleDateString("id-ID"),
        Produk: `${it.brand ? it.brand + " " : ""}${it.name}`,
        Ukuran: it.size || "",
        Qty: it.qty || 1,
        Harga: money(it.price),
        Subtotal: money(it.price) * (it.qty || 1),
        Status: o.status || "baru",
      });
    });
  });

  const byStatus = {};
  list.forEach((o) => {
    const s = o.status || "baru";
    byStatus[s] = byStatus[s] || { jumlah: 0, total: 0 };
    byStatus[s].jumlah += 1;
    byStatus[s].total += money(o.total);
  });
  const byMonth = {};
  list.forEach((o) => {
    const d = tgl(o);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    byMonth[k] = byMonth[k] || { jumlah: 0, total: 0 };
    byMonth[k].jumlah += 1;
    byMonth[k].total += money(o.total);
  });

  const grandTotal = list.reduce((n, o) => n + money(o.total), 0);
  const ringkasan = [
    { Keterangan: "Nama Toko", Nilai: config.business || "SEPATUKITA" },
    { Keterangan: "Dibuat pada", Nilai: new Date().toLocaleString("id-ID") },
    { Keterangan: "Total Pesanan", Nilai: list.length },
    { Keterangan: "Total Pendapatan (Rp)", Nilai: grandTotal },
    {},
    { Keterangan: "— Per Status —", Nilai: "" },
    ...Object.entries(byStatus).map(([s, v]) => ({ Keterangan: `Status: ${s}`, Nilai: `${v.jumlah} pesanan · Rp${v.total.toLocaleString("id-ID")}` })),
    {},
    { Keterangan: "— Per Bulan —", Nilai: "" },
    ...Object.entries(byMonth).sort().map(([m, v]) => ({ Keterangan: `Bulan: ${m}`, Nilai: `${v.jumlah} pesanan · Rp${v.total.toLocaleString("id-ID")}` })),
  ];

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(main.length ? main : [{ No: 0, Keterangan: "Belum ada pesanan" }]);
  const ws2 = XLSX.utils.json_to_sheet(detail.length ? detail : [{ Keterangan: "Belum ada detail item" }]);
  const ws3 = XLSX.utils.json_to_sheet(ringkasan);
  ws1["!cols"] = [{ wch: 5 }, { wch: 13 }, { wch: 12 }, { wch: 20 }, { wch: 16 }, { wch: 34 }, { wch: 11 }, { wch: 13 }, { wch: 11 }, { wch: 14 }, { wch: 16 }, { wch: 13 }, { wch: 20 }];
  ws2["!cols"] = [{ wch: 12 }, { wch: 13 }, { wch: 36 }, { wch: 9 }, { wch: 6 }, { wch: 13 }, { wch: 14 }, { wch: 13 }];
  ws3["!cols"] = [{ wch: 34 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, ws1, "Laporan Penjualan");
  XLSX.utils.book_append_sheet(wb, ws2, "Detail Item");
  XLSX.utils.book_append_sheet(wb, ws3, "Ringkasan");

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `laporan-penjualan-sepatukita-${stamp}.xlsx`);
  return { orders: list.length, grandTotal };
}
