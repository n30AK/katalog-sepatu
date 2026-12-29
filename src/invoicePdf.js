import { jsPDF } from "jspdf";

/**
 * Generator Invoice PDF asli (file .pdf yang bisa diunduh).
 * paper: "58" (thermal 58mm) | "80" (thermal 80mm) | "a4" (kertas A4 printer tinta/laser)
 */
export function downloadInvoicePdf(order, paper = "80", config = {}) {
  const isA4 = paper === "a4";
  const widthMm = isA4 ? 210 : paper === "58" ? 58 : 80;
  const items = order.items || [];
  const itemLines = items.length;
  const heightMm = isA4 ? 297 : Math.max(120, 92 + itemLines * 10);
  const doc = new jsPDF({ unit: "mm", format: [widthMm, heightMm], orientation: "portrait" });

  const margin = isA4 ? 15 : 4;
  const pageW = widthMm;
  const textW = pageW - margin * 2;
  let y = isA4 ? 15 : 6;

  const setFont = (style, size) => {
    doc.setFont(isA4 ? "helvetica" : "courier", style);
    doc.setFontSize(size);
  };
  const center = (text, style = "normal", size = null) => {
    setFont(style, size || (isA4 ? 12 : 9));
    doc.text(String(text), pageW / 2, y, { align: "center" });
    y += isA4 ? 6 : 4.2;
  };
  const row = (left, right, style = "normal", size = null, gap = null) => {
    setFont(style, size || (isA4 ? 11 : 8.5));
    doc.text(String(left), margin, y);
    if (right !== undefined && right !== "") doc.text(String(right), pageW - margin, y, { align: "right" });
    y += gap !== null ? gap : isA4 ? 6 : 4.2;
  };
  const rule = (ch = "-") => {
    setFont("normal", isA4 ? 11 : 8.5);
    const line = ch.repeat(isA4 ? 95 : paper === "58" ? 34 : 46);
    doc.text(line, pageW / 2, y, { align: "center" });
    y += isA4 ? 6 : 4.2;
  };
  const wrap = (text, style = "normal", size = null) => {
    setFont(style, size || (isA4 ? 11 : 8.5));
    const lines = doc.splitTextToSize(String(text), textW);
    doc.text(lines, margin, y);
    y += lines.length * (isA4 ? 6 : 4.2);
  };
  const money = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");
  const dateStr = order.created_at
    ? new Date(order.created_at).toLocaleString("id-ID")
    : new Date().toLocaleString("id-ID");

  center(config.business || "SEPATUKITA", "bold", isA4 ? 20 : paper === "58" ? 11 : 13);
  if (config.business) wrap(config.business);
  if (config.contactPerson) center(`CP: ${config.contactPerson}`);
  if (config.email) center(config.email);
  if (config.hours) center(config.hours);
  rule("=");
  center("INVOICE", "bold", isA4 ? 16 : 11);
  row("Kode", order.code, "bold");
  row("Tanggal", dateStr);
  row("Status", String(order.status || "baru").toUpperCase());
  rule();
  wrap(`Kepada: ${order.customer_name || "-"}`, "bold");
  if (order.phone) wrap(`WA: ${order.phone}`);
  if (order.address) wrap(`Alamat: ${order.address}`);
  if (order.note) wrap(`Catatan: ${order.note}`);
  rule();

  setFont("bold", isA4 ? 11 : 8.5);
  if (isA4) {
    row("Item", "Subtotal", "bold");
  }
  for (const it of items) {
    wrap(`${it.brand ? it.brand + " " : ""}${it.name} (EU ${it.size || "-"})`);
    row(`  ${it.qty || 1} x ${money(it.price)}`, money((it.qty || 1) * (it.price || 0)));
  }
  rule();
  row("Subtotal", money(order.subtotal));
  row("Ongkir", order.shipping === 0 ? "GRATIS" : money(order.shipping));
  row("TOTAL", money(order.total), "bold", isA4 ? 13 : 10, isA4 ? 8 : 5);
  rule();
  wrap(`Pembayaran: ${order.payment_method || "-"}`);
  if (config.paymentInfo) {
    wrap("Instruksi pembayaran:", "bold");
    String(config.paymentInfo).split("\n").forEach((l) => wrap(l));
  }
  y += isA4 ? 4 : 2;
  center("Terima kasih sudah berbelanja!", "bold");
  center("Barang dikirim setelah pembayaran terkonfirmasi.");
  if (config.wa) center(`WA: ${config.wa}`);

  doc.save(`invoice-${order.code || "sepatukita"}.pdf`);
  return true;
}
