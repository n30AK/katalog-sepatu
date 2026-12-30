import { useEffect, useMemo, useRef, useState } from "react";
import {
  BRANDS as FALLBACK_BRANDS, CATEGORIES, POPULAR_SEARCHES, PRODUCTS as SEED_PRODUCTS,
  discountPct, driveId, drivePreviewUrl, formatIDR, isDirectVideo, normalizeDriveImage, normalizeVideoUrl, videoSource, youtubeId,
} from "./data.js";
import { MagazineBook } from "./MagazineBook.jsx";
import { downloadInvoicePdf } from "./invoicePdf.js";
import { downloadSalesReport } from "./reportExcel.js";
import { recognizeBrand } from "./brandAgent.js";
import { buildCompareQuery, internalPriceBenchmark, marketplaceLinks } from "./priceAgent.js";
import { STYLES, classifyStyle, groupByStyle, styleLabel, styleOf as computeStyleOf } from "./styleAgent.js";
import { generateCaptions } from "./captionAgent.js";
import { buildImagePrompt } from "./promptAgent.js";
import QRCode from "qrcode";
import { deleteDriveFile, fetchBrands, fetchOrders, deleteProduct, insertOrder, insertProduct, insertProductMany, isSupabaseConfigured, listDriveFiles, updateOrderStatus, uploadMediaToDrive } from "./supabaseClient.js";

const WA_NUMBER = "6281234567890"; // ← default; nomor asli diatur dari tab Kelola → Pengaturan Toko
const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const slugify = (s) =>
  String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const PRICE_FILTERS = [
  { label: "Semua Harga", test: () => true },
  { label: "Di bawah Rp500rb: Lokal Pride", test: (p) => p.price < 500000 },
  { label: "Rp500rb – Rp1,5jt", test: (p) => p.price >= 500000 && p.price <= 1500000 },
  { label: "Di atas Rp1,5jt: Premium", test: (p) => p.price > 1500000 },
];

const SORTS = [
  { value: "featured", label: "Pilihan Editor" },
  { value: "new", label: "Paling Baru" },
  { value: "sold", label: "Terlaris" },
  { value: "rating", label: "Rating Tertinggi" },
  { value: "price-asc", label: "Harga Terendah" },
  { value: "price-desc", label: "Harga Tertinggi" },
];


// ── Halaman legal (template — sesuaikan dengan entitas usaha Anda) ──
const LEGAL = {
  privasi: { title: "Kebijakan Privasi", body: [
    ["Data yang kami kumpulkan", "Nama, nomor WhatsApp, dan alamat pengiriman yang Anda isi saat checkout (hanya dipakai untuk memproses & mengirim pesanan). Riwayat pencarian, favorit, dan isi keranjang tersimpan di perangkat Anda sendiri (localStorage)."],
    ["Penggunaan data", "Data pesanan dipakai untuk konfirmasi, pengiriman, dan layanan purna jual. Kami tidak menjual data pribadi Anda kepada pihak lain."],
    ["Penyimpanan", "Data pesananmu kami simpan dengan aman hanya untuk keperluan pemrosesan, pengiriman, dan layanan purna jual."],
    ["Hak Anda", "Anda dapat meminta perbaikan/penghapusan data pribadi dengan menghubungi kami via WhatsApp pada nomor yang tercantum di aplikasi."],
  ]},
  syarat: { title: "Syarat & Ketentuan", body: [
    ["Harga & stok", "Harga dalam Rupiah dapat berubah sewaktu-waktu. Ketersediaan stok & ukuran dikonfirmasi melalui WhatsApp setelah pesanan masuk. Foto merupakan representasi produk; warna asli dapat sedikit berbeda karena pencahayaan."],
    ["Pembayaran", "Pembayaran dilakukan melalui metode yang disepakati saat konfirmasi (transfer bank / QRIS / COD sesuai ketersediaan). Pesanan diproses setelah pembayaran terkonfirmasi, kecuali COD."],
    ["Pengiriman", "Pesanan dikirim dari gudang kami ke seluruh Indonesia. Estimasi & biaya ongkir dikonfirmasi saat chat konfirmasi (gratis ongkir untuk pembelian ≥ Rp500.000 di dalam aplikasi)."],
  ]},
  retur: { title: "Pengembalian & Garansi", body: [
    ["Penukaran ukuran", "Ukuran yang tidak pas dapat ditukar maksimal 14 hari sejak barang diterima, selama sepatu belum dipakai jalan di luar ruangan, tag masih terpasang, dan kemasan lengkap. Ongkir penukaran ditanggung pembeli kecuali kesalahan toko."],
    ["Produk cacat / salah kirim", "Produk cacat produksi atau salah model/ukuran karena kesalahan kami akan diganti baru atau dana kembali 100%, termasuk ongkir bolak-balik. Laporkan maksimal 7 hari sejak diterima dengan menyertakan video unboxing."],
    ["Tidak dapat dikembalikan", "Produk yang sudah dicuci, dipakai berlebihan, atau rusak karena pemakaian pribadi berada di luar cakupan pengembalian ini."],
  ]},
};


/** Kertas invoice untuk preview & cetak: thermal 58/80mm atau A4. */
function InvoicePaper({ order, config, paper = "80" }) {
  const items = order.items || [];
  const money = (n) => formatIDR(Number(n || 0));
  const dateStr = order.created_at ? new Date(order.created_at).toLocaleString("id-ID") : new Date().toLocaleString("id-ID");
  return (
    <div className={`invoice-paper inv-${paper}`}>
      <div className="inv-center inv-title">{config.business || "SEPATUKITA"}</div>
      {config.contactPerson && <div className="inv-center">CP: {config.contactPerson}</div>}
      {config.email && <div className="inv-center">{config.email}</div>}
      {config.hours && <div className="inv-center">{config.hours}</div>}
      <div className="inv-rule" />
      <div className="inv-center inv-sub">INVOICE</div>
      <div className="inv-row"><span>Kode</span><strong>{order.code}</strong></div>
      <div className="inv-row"><span>Tanggal</span><span>{dateStr}</span></div>
      <div className="inv-row"><span>Status</span><span>{String(order.status || "baru").toUpperCase()}</span></div>
      <div className="inv-rule" />
      <div><strong>Kepada:</strong> {order.customer_name}</div>
      {order.phone && <div>WA: {order.phone}</div>}
      {order.address && <div>Alamat: {order.address}</div>}
      {order.note && <div>Catatan: {order.note}</div>}
      <div className="inv-rule" />
      {items.map((it, i) => (
        <div key={i} className="inv-item">
          <div>{it.brand ? it.brand + " " : ""}{it.name} (EU {it.size || "-"})</div>
          <div className="inv-row"><span>{it.qty || 1} × {money(it.price)}</span><span>{money((it.qty || 1) * (it.price || 0))}</span></div>
        </div>
      ))}
      <div className="inv-rule" />
      <div className="inv-row"><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
      <div className="inv-row"><span>Ongkir</span><span>{order.shipping === 0 ? "GRATIS" : money(order.shipping)}</span></div>
      <div className="inv-row inv-total"><span>TOTAL</span><strong>{money(order.total)}</strong></div>
      <div className="inv-rule" />
      <div>Pembayaran: {order.payment_method || "-"}</div>
      {config.paymentInfo && <pre className="inv-pay">{config.paymentInfo}</pre>}
      <div className="inv-center inv-thanks">Terima kasih sudah berbelanja!</div>
      <div className="inv-center">Barang dikirim setelah pembayaran terkonfirmasi.</div>
      {config.wa && <div className="inv-center">WA: {config.wa} · CP: {config.contactPerson || "-"}</div>}
    </div>
  );
}

function Stars({ rating }) {
  const full = Math.round(Number(rating || 0));
  return <span className="stars" aria-label={`Rating ${rating}`}>{"★".repeat(full)}{"☆".repeat(5 - full)}</span>;
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState(FALLBACK_BRANDS);
  const [source, setSource] = useState("memuat");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("home"); // home | cari | favorit | kelola
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState(() => ls.get("sk-history", []));
  const [brandFilter, setBrandFilter] = useState("Semua");
  const [catFilter, setCatFilter] = useState("Semua");
  const [styleFilter, setStyleFilter] = useState("Semua");
  const [priceIdx, setPriceIdx] = useState(0);
  const [sort, setSort] = useState("featured");
  const [favorites, setFavorites] = useState(() => ls.get("sk-favorites", []));
  const [recent, setRecent] = useState(() => ls.get("sk-recent", []));
  const [cart, setCart] = useState(() => ls.get("sk-cart", []));
  const [legal, setLegal] = useState(null);
  const [coName, setCoName] = useState(""); const [coPhone, setCoPhone] = useState("");
  const [coAddr, setCoAddr] = useState(""); const [coNote, setCoNote] = useState("");
  const [coPay, setCoPay] = useState("Transfer Bank");
  const [orderDone, setOrderDone] = useState(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [dark, setDark] = useState(() => ls.get("sk-dark", false));
  useEffect(() => ls.set("sk-dark", dark), [dark]);
  const [config, setConfig] = useState(() => {
    const saved = { ...ls.get("sk-config", {}) };
    // bersihkan nama usaha lama yang tersimpan di perangkat
    const bannedCity = new RegExp(["Mojo", "kerto"].join(""), "gi");
    const bannedRegion = new RegExp(["Jawa", "\\s+", "Timur"].join(""), "gi");
    const cleanText = (v) => typeof v !== "string" ? v : v
      .replace(bannedCity, "")
      .replace(bannedRegion, "")
      .replace(/\s+,/g, ",")
      .replace(/,\s*,/g, ",")
      .replace(/\s+[—–-]\s*,/g, " —")
      .replace(/,\s*[—–-]/g, " —")
      .replace(/([—–-])\s*\1+/g, "$1")
      .replace(/([—–·])\s*,/g, "$1")
      .replace(/,\s*([—–·])/g, "$1")
      .replace(/[\s,—–·-]+$/g, "")
      .replace(/^[\s,—–·-]+/g, "")
      .replace(/\s{2,}/g, " ").trim();
    ["business", "contactPerson", "email", "hours", "paymentInfo"].forEach((key) => { if (saved[key]) saved[key] = cleanText(saved[key]); });
    if (saved.business && saved.business.length < 3) delete saved.business;
    return { wa: "", business: "SEPATUKITA Indonesia", contactPerson: "", email: "", hours: "", shippingFlat: 15000, freeThreshold: 500000, paymentInfo: "", geminiKey: "", ...saved };
  });
  useEffect(() => ls.set("sk-config", config), [config]);
  const waNumber = (() => {
    const d = String(config.wa || WA_NUMBER).replace(/\D/g, "");
    if (!d) return WA_NUMBER;
    if (d.startsWith("62")) return d;
    if (d.startsWith("0")) return "62" + d.slice(1);
    return "62" + d;
  })();
  const [selected, setSelected] = useState(null);
  const [size, setSize] = useState(null);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [toast, setToast] = useState("");
  const [installEvt, setInstallEvt] = useState(null);
  const searchRef = useRef(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const toggleVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { showToast("Browser ini tidak mendukung pencarian suara — gunakan Google Chrome 🎤"); return; }
    if (listening) { try { recognitionRef.current?.stop(); } catch {} return; }
    const rec = new SR();
    rec.lang = "id-ID"; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript; else interim += r[0].transcript;
      }
      const txt = (final || interim).trim();
      if (txt) setQuery(txt);
      if (final.trim()) submitSearch(final.trim());
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") showToast("Akses mikrofon ditolak — izinkan mikrofon untuk browser ini 🎤");
      else if (e.error === "no-speech") showToast("Tidak terdengar suara — bicara lebih dekat ke mikrofon ya 🎤");
      else if (e.error !== "aborted") showToast("Pencarian suara bermasalah: " + e.error);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    showToast("🎤 Mendengarkan… sebutkan sepatu yang dicari");
    try { rec.start(); } catch { setListening(false); }
  };
  useEffect(() => () => { try { recognitionRef.current?.stop(); } catch {} }, []);

  const toastTimer = useRef(null);
  // Komponen stabil ( Detail/Admin/BrandRail ) via ref-pattern: implementasi
  // selalu memakai state terbaru, tapi identitas komponen tidak berubah antar
  // render — iframe video & form admin tidak ter-remount saat state berubah.
  const implRefs = { detail: useRef(null), admin: useRef(null), brand: useRef(null), search: useRef(null) };
  const [DetailStable] = useState(() => (props) => implRefs.detail.current(props));
  const [AdminStable] = useState(() => (props) => implRefs.admin.current(props));
  const [BrandRailStable] = useState(() => (props) => implRefs.brand.current(props));
  const [SearchStable] = useState(() => (props) => implRefs.search.current(props));

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2800);
  };

  // Salin teks yang tahan di semua konteks (Chrome, WebView APK, Safari):
  // Clipboard API dulu, lalu cadangan textarea+execCommand.
  const copyText = async (text, label = "Teks") => {
    const value = String(text ?? "");
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        showToast(`${label} disalin ✓`);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, value.length);
      const ok = document.execCommand("copy");
      ta.remove();
      if (ok) { showToast(`${label} disalin ✓`); return true; }
    } catch {}
    showToast(`${label} — salin manual dari teks di atas ya`);
    return false;
  };

  // ── muat data (Supabase → fallback bawaan) ────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      const withTimeout = (promise, ms) => Promise.race([
        promise,
        new Promise((res) => setTimeout(() => res(null), ms)),
      ]);
      const applyData = (p, b) => {
        if (!alive || !p) return;
        const custom = ls.get("sk-custom-products", []);
        const serverSlugs = new Set(p.products.map((x) => x.slug).filter(Boolean));
        setProducts([...custom.filter((x) => !x.slug || !serverSlugs.has(x.slug)), ...p.products]);
        if (b?.length) setBrands(b);
        setSource(p.source);
      };
      const productsPromise = fetchProducts();
      const brandsPromise = fetchBrands();
      const [p, b] = await Promise.all([withTimeout(productsPromise, 4000), withTimeout(brandsPromise, 4000)]);
      if (!alive) return;
      if (p) {
        applyData(p, b?.length ? b : FALLBACK_BRANDS);
      } else {
        // Database/jaringan lambat: tampilkan katalog bawaan + simpanan perangkat SEGERA,
        // lalu ganti dengan data database begitu siap di latar belakang. Majalah tidak pernah menggantung.
        const custom = ls.get("sk-custom-products", []);
        const seedSlugsNow = new Set(SEED_PRODUCTS.map((x) => x.slug).filter(Boolean));
        setProducts([...custom.filter((x) => !x.slug || !seedSlugsNow.has(x.slug)), ...SEED_PRODUCTS]);
        setBrands(FALLBACK_BRANDS);
        setSource("bawaan");
        productsPromise.then((pp) => applyData(pp, null)).catch(() => {});
        brandsPromise.then((bb) => { if (alive && bb?.length) setBrands(bb); }).catch(() => {});
      }
      setLoading(false);
    })();
    const onInstall = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", onInstall);
    return () => { alive = false; window.removeEventListener("beforeinstallprompt", onInstall); };
  }, []);

  useEffect(() => ls.set("sk-favorites", favorites), [favorites]);
  useEffect(() => ls.set("sk-recent", recent), [recent]);
  useEffect(() => ls.set("sk-cart", cart), [cart]);

  const toggleFav = (id) => {
    setFavorites((f) => {
      const has = f.includes(id);
      showToast(has ? "Dihapus dari favorit" : "Disimpan ke favorit ♥");
      return has ? f.filter((x) => x !== id) : [...f, id];
    });
  };

  const addToCart = (p, sizeSelected) => {
    if (!sizeSelected) { showToast("Pilih ukuran sepatu dulu ya 👟"); return false; }
    setCart((c) => {
      const i = c.findIndex((x) => String(x.id) === String(p.id) && x.size === sizeSelected);
      if (i >= 0) { const n = [...c]; n[i] = { ...n[i], qty: n[i].qty + 1 }; return n; }
      return [...c, { id: p.id, name: p.name, brand: p.brand, image_url: p.image_url, price: p.price, original_price: p.original_price, size: sizeSelected, qty: 1 }];
    });
    showToast("Masuk keranjang 🛒 — klik Keranjang untuk checkout");
    return true;
  };
  const cartCount = cart.reduce((n, x) => n + (x.qty || 1), 0);
  const cartSubtotal = cart.reduce((n, x) => n + x.price * (x.qty || 1), 0);
  const cartShipping = cart.length === 0 ? 0 : cartSubtotal >= (Number(config.freeThreshold) || 500000) ? 0 : (Number(config.shippingFlat) || 0);

  const placeOrder = async () => {
    if (cart.length === 0) { showToast("Keranjang masih kosong"); return; }
    if (!coName.trim() || !coPhone.trim() || !coAddr.trim()) { showToast("Nama, nomor WhatsApp, dan alamat wajib diisi 📝"); return; }
    setPlacingOrder(true);
    const code = "SK-" + Date.now().toString().slice(-6);
    const order = {
      code, customer_name: coName.trim(), phone: coPhone.trim(), address: coAddr.trim(), note: coNote.trim(),
      items: cart.map((x) => ({ name: x.name, brand: x.brand, size: x.size, qty: x.qty, price: x.price })),
      subtotal: cartSubtotal, shipping: cartShipping, total: cartSubtotal + cartShipping,
      payment_method: coPay, status: "baru",
    };
    if (isSupabaseConfigured) {
      const res = await insertOrder(order);
      if (!res.ok) console.warn("[SEPATUKITA] order ke Supabase gagal:", res.error);
    }
    const saved = [order, ...ls.get("sk-orders", [])];
    ls.set("sk-orders", saved);
    const lines = order.items.map((x) => `• ${x.brand ? x.brand + " " : ""}${x.name} (EU ${x.size}) ×${x.qty} — ${formatIDR(x.price * x.qty)}`).join("\n");
    const waText = `Halo SEPATUKITA! Saya mau checkout pesanan ${code}:\n\n${lines}\n\nSubtotal: ${formatIDR(order.subtotal)}\nOngkir: ${order.shipping === 0 ? "GRATIS" : formatIDR(order.shipping)}\nTOTAL: ${formatIDR(order.total)}\nPembayaran: ${coPay}\n\nNama: ${order.customer_name}\nWA: ${order.phone}\nAlamat: ${order.address}${order.note ? "\nCatatan: " + order.note : ""}\n\nMohon konfirmasi stok & pembayaran. Terima kasih!`;
    setOrderDone({ code, waText, total: order.total });
    setCart([]); setPlacingOrder(false);
    logOrderLocalMsg(code);
  };
  const logOrderLocalMsg = (code) => showToast("✓ Pesanan " + code + " dibuat — kirim via WhatsApp untuk konfirmasi");
  const openProduct = (p) => {
    setSelected(p); setSize(null); setGalleryIdx(0);
    setRecent((r) => [p.id, ...r.filter((x) => x !== idOf(p))].slice(0, 8));
    document.title = `${p.name} · SEPATUKITA`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const idOf = (p) => p.id;

  const submitSearch = (q) => {
    const v = (q ?? query).trim();
    if (!v) return;
    const h = [v, ...history.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 8);
    setHistory(h); ls.set("sk-history", h);
  };

  // ── filter + cari + urutkan ───────────────────────────────────────────────
  const brandNameOf = (p) => p.brand || p.brand_name || brandLabel(p.brand_slug);
  const brandLabel = (slug) => brands.find((b) => b.slug === slug)?.name ?? slug ?? "Lainnya";
  const styleOfProduct = (p) => computeStyleOf(p);
  const styleShort = (p) => { const st = styleLabel(styleOfProduct(p)); return `${st.emoji} ${st.label.split("/")[0].trim()}`; };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (brandFilter !== "Semua" && brandNameOf(p) !== brandFilter) return false;
      if (catFilter !== "Semua" && p.category !== catFilter) return false;
      if (styleFilter !== "Semua" && styleOfProduct(p) !== styleFilter) return false;
      if (!PRICE_FILTERS[priceIdx].test(p)) return false;
      if (q) {
        const hay = `${p.name} ${brandNameOf(p)} ${p.category} ${p.colorway || ""} ${p.description || ""}`.toLowerCase();
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    const by = {
      "price-asc": (a, b) => a.price - b.price,
      "price-desc": (a, b) => b.price - a.price,
      rating: (a, b) => (b.rating || 0) - (a.rating || 0),
      sold: (a, b) => (b.sold || 0) - (a.sold || 0),
      new: (a, b) => Number(b.is_new) - Number(a.is_new) || (b.id || 0) - (a.id || 0),
      featured: (a, b) => Number(b.is_featured) - Number(a.is_featured) || (b.sold || 0) - (a.sold || 0),
    }[sort];
    return by ? [...list].sort(by) : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, query, brandFilter, catFilter, priceIdx, sort, brands]);

  useEffect(() => {
    const checkHash = () => {
      const m = location.hash.match(/#\/produk\/([\w-]+)/);
      if (m) { const found = products.find((x) => x.slug === m[1]); if (found) setSelected(found); }
    };
    checkHash();
    window.addEventListener("hashchange", checkHash);
    return () => window.removeEventListener("hashchange", checkHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);
  const featured = products.filter((p) => p.is_featured);
  const hero = featured[0] || products[0];
  const favProducts = products.filter((p) => favorites.includes(p.id));
  const isUpload = (p) => String(p.id).startsWith("local-");
  const etalaseProducts = [...products].sort((a, b) => {
    const at = Date.parse(a.uploaded_at || a.created_at || "") || 0;
    const bt = Date.parse(b.uploaded_at || b.created_at || "") || 0;
    if (at !== bt) return bt - at;
    const au = isUpload(a) ? 1 : 0, bu = isUpload(b) ? 1 : 0;
    if (au !== bu) return bu - au;
    const aid = isUpload(a) ? Number(String(a.id).replace("local-", "")) || 0 : 0;
    const bid = isUpload(b) ? Number(String(b.id).replace("local-", "")) || 0 : 0;
    if (aid !== bid) return bid - aid;
    return Number(b.is_new) - Number(a.is_new) || Number(b.is_featured) - Number(a.is_featured) || (b.sold || 0) - (a.sold || 0);
  });
  const etalaseSpot = etalaseProducts[0];
  const etalaseVisible = etalaseProducts.filter((p) => (brandFilter === "Semua" || brandNameOf(p) === brandFilter) && (styleFilter === "Semua" || styleOfProduct(p) === styleFilter));
  const uploadCount = products.filter(isUpload).length;
  const magazineCover = etalaseSpot;
  const magazinePages = etalaseProducts.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const hay = `${p.name} ${brandNameOf(p)} ${p.category} ${p.colorway || ""} ${p.description || ""}`.toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
  const magazineGrid = query.trim() ? magazinePages : magazinePages.filter((p) => p.id !== magazineCover?.id);
  const magazineCaptionOf = (p) => {
    const manual = String(p.description || "").trim();
    if (manual) return manual;
    try {
      const c = generateCaptions({ ...p, brand: brandNameOf(p) }, styleLabel(styleOfProduct(p)));
      return String(c.whatsapp || "").replace(/\n+/g, " ").replace(/\s+/g, " ").trim().slice(0, 280);
    } catch { return ""; }
  };
  const recentProducts = recent.map((id) => products.find((p) => p.id === id)).filter(Boolean);
  const brandCounts = useMemo(() => {
    const m = {};
    products.forEach((p) => { const b = brandNameOf(p); m[b] = (m[b] || 0) + 1; });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, brands]);

  const resetFilters = () => { setBrandFilter("Semua"); setCatFilter("Semua"); setStyleFilter("Semua"); setPriceIdx(0); setQuery(""); };

  const shareProduct = async (p) => {
    const text = `${p.name} — ${formatIDR(p.price)} di SEPATUKITA`;
    const purl = p.slug ? `${location.origin}${location.pathname}#/produk/${p.slug}` : location.href;
    try {
      if (navigator.share) await navigator.share({ title: p.name, text, url: purl });
      else await copyText(`${text} ${purl}`, "Link produk");
    } catch {}
  };

  const orderWA = (p) => {
    if (!size) { showToast("Pilih ukuran sepatu dulu ya 👟"); return; }
    const msg = `Halo SEPATUKITA! Saya mau pesan:\n\n• ${p.name} (${brandNameOf(p)})\n• Ukuran EU ${size}\n• Harga ${formatIDR(p.price)}\n\nMohon info stok & pembayaran. Terima kasih!`;
    window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  // ── komponen kecil ────────────────────────────────────────────────────────
  const badgeOf = (p) => p.badge || (discountPct(p) ? `-${discountPct(p)}%` : "");

  const ProductCard = ({ p }) => (
    <article className="card" onClick={() => openProduct(p)}>
      <div className="card-img">
        <img src={p.image_url} alt={p.name} loading="lazy" onError={(e) => (e.currentTarget.src = import.meta.env.BASE_URL + "images/koleksi-dinding.jpg")} />
        {badgeOf(p) && <span className="badge">{badgeOf(p)}</span>}
        <button className={`fav-btn ${favorites.includes(p.id) ? "on" : ""}`} aria-label="Favorit"
          onClick={(e) => { e.stopPropagation(); toggleFav(p.id); }}>♥</button>
        {p.video_url && <span className="video-chip">▶ {videoSource(p.video_url).label}</span>}
      </div>
      <div className="card-body">
        <div className="card-brand">{brandNameOf(p)} · {p.category} · {styleShort(p)}</div>
        <h3>{p.name}</h3>
        <div className="card-meta"><Stars rating={p.rating} /> <span>{Number(p.rating || 0).toFixed(1)} · Terjual {Number(p.sold || 0).toLocaleString("id-ID")}</span></div>
        <div className="price-row">
          <strong>{formatIDR(p.price)}</strong>
          {discountPct(p) > 0 && <s>{formatIDR(p.original_price)}</s>}
        </div>
        {p.video_url && (
          <button type="button" className="card-video-btn" onClick={(e) => { e.stopPropagation(); window.open(videoSource(p.video_url).externalUrl || p.video_url, "_blank", "noopener"); }}>
            ▶ Tonton Video Review
          </button>
        )}
      </div>
    </article>
  );

  const SearchBar = ({ autoFocus = false, big = false }) => (
    <form className={`searchbar ${big ? "big" : ""}`} onSubmit={(e) => { e.preventDefault(); submitSearch(); }}>
      <span className="search-icon">⌕</span>
      <input ref={autoFocus ? searchRef : undefined} value={query} autoFocus={autoFocus}
        onChange={(e) => setQuery(e.target.value)} placeholder={listening ? "🎤 Mendengarkan… ucapkan nama sepatunya" : "Cari sepatu, merk, kategori… atau bicara 🎤"} />
      <button type="button" className={`mic-btn ${listening ? "listening" : ""}`} onClick={(e) => { e.preventDefault(); toggleVoice(); }}
        aria-label="Cari dengan suara" title={listening ? "Ketuk untuk berhenti" : "Cari dengan suara 🎤"}>{listening ? "⏹" : "🎤"}</button>
      {query ? <button type="button" className="clear-btn" onClick={() => setQuery("")}>✕</button> : null}
      <button type="submit" className="search-go">Cari</button>
    </form>
  );

  implRefs.detail.current = DetailView;
  implRefs.admin.current = AdminPage;
  implRefs.brand.current = BrandRail;
  implRefs.search.current = SearchBar;

  // ═══════════════════════ TAMPILAN UTAMA ══════════════════════════════════
  return (
    <div className={`app ${dark ? "dark" : ""}`}>
      {/* Masthead majalah */}
      <header className="masthead magazine-head">
        <h1 className="logo" title="SEPATUKITA" onDoubleClick={() => { setTab("kelola"); setSelected(null); window.scrollTo({ top: 0 }); }} onClick={() => { setQuery(""); setTab("home"); setSelected(null); window.scrollTo({ top: 0 }); }}>SEPATU<span>KITA</span></h1>
        <div className="magazine-head-actions">
          {cartCount > 0 && <button type="button" className="icon-head-btn" onClick={() => { setTab("keranjang"); setSelected(null); }} aria-label="Keranjang belanja">🛒 ({cartCount})</button>}
          <button type="button" className="header-add-btn" onClick={() => { setTab("kelola"); setSelected(null); window.scrollTo({ top: 0 }); }}>＋ Tambah Produk</button>
        </div>
      </header>

      <main>
        {selected ? (
          /* ─────────────── DETAIL PRODUK ─────────────── */
          <DetailStable p={selected} />
        ) : tab === "cari" ? (
          /* ─────────────── HALAMAN PENCARIAN ─────────────── */
          <section className="page">
            <h2 className="section-title">Pencarian Produk <small>{filtered.length} hasil untuk “{query || "semua"}”</small></h2>
            <SearchStable autoFocus big />
            <p className="hint">🎤 <strong>Pencarian suara:</strong> ketuk ikon mikrofon di kotak pencarian, lalu ucapkan — misalnya “sepatu Compass”, “Nike Dunk Panda”, atau “New Balance 530”. Hasilnya langsung muncul & tersimpan di riwayat.</p>
            {history.length > 0 && (
              <div className="chips-row wrap">
                <span className="chip-label">Terakhir dicari:</span>
                {history.map((h) => <button key={h} className="chip" onClick={() => { setQuery(h); submitSearch(h); }}>{h}</button>)}
                <button className="chip ghost" onClick={() => { setHistory([]); ls.set("sk-history", []); }}>Hapus riwayat</button>
              </div>
            )}
            <div className="chips-row wrap">
              <span className="chip-label">Populer:</span>
              {POPULAR_SEARCHES.map((h) => <button key={h} className="chip hot" onClick={() => { setQuery(h); submitSearch(h); }}>🔥 {h}</button>)}
            </div>
            <BrandRailStable />
            <div className="chips-row wrap">
              <span className="chip-label">Style:</span>
              <button type="button" className={`chip ${styleFilter === "Semua" ? "on" : ""}`} onClick={() => setStyleFilter("Semua")}>Semua Style</button>
              {STYLES.map((st) => { const n = products.filter((p) => styleOfProduct(p) === st.slug).length; return n ? <button key={st.slug} type="button" className={`chip ${styleFilter === st.slug ? "on" : ""}`} onClick={() => setStyleFilter(st.slug)}>{st.emoji} {st.label.split("/")[0].trim()} ({n})</button> : null; })}
            </div>
            {filtered.length === 0 ? (
              <div className="empty">
                <div className="empty-emoji">👟</div>
                <h3>Produk tidak ditemukan</h3>
                <p>Coba kata kunci lain, atau reset filter di bawah ini.</p>
                <button className="btn-primary" onClick={resetFilters}>Reset Semua Filter</button>
              </div>
            ) : (
              <div className="grid">{filtered.map((p) => <ProductCard key={p.id} p={p} />)}</div>
            )}
          </section>
                ) : tab === "etalase" ? (
          /* ─────────────── ETALASE PRODUK ─────────────── */
          <section className="page">
            <h2 className="section-title">🏪 Etalase Produk <small>{etalaseVisible.length} sepatu dipajang · {uploadCount} upload terbaru</small></h2>
            <div className="etalase-banner">
              <div>
                <strong>Produk yang baru Anda upload otomatis dipajang di etalase ini</strong> — paling depan, di atas rak pertama. Tidak perlu mengatur apa pun!
              </div>
              <button className="btn-primary small" onClick={() => setTab("kelola")}>📸 Upload Produk Baru</button>
            </div>
            {etalaseSpot && (
              <div className="etalase-spot" onClick={() => openProduct(etalaseSpot)}>
                <img src={etalaseSpot.image_url} alt={etalaseSpot.name} />
                <span className="spot-ribbon">✨ TERBARU DI ETALASE</span>
                <div className="spot-body">
                  <span className="card-brand">{brandNameOf(etalaseSpot)} · {etalaseSpot.category}</span>
                  <h3>{etalaseSpot.name}</h3>
                  <div className="price-row"><strong>{formatIDR(etalaseSpot.price)}</strong>{discountPct(etalaseSpot) > 0 && <s>{formatIDR(etalaseSpot.original_price)}</s>}<span className="watch-link">▶ Tonton videonya</span></div>
                </div>
              </div>
            )}
            <BrandRailStable />
            <div className="chips-row wrap">
              <span className="chip-label">Style:</span>
              <button type="button" className={`chip ${styleFilter === "Semua" ? "on" : ""}`} onClick={() => setStyleFilter("Semua")}>Semua Style</button>
              {STYLES.map((st) => { const n = etalaseProducts.filter((p) => styleOfProduct(p) === st.slug).length; return n ? <button key={st.slug} type="button" className={`chip ${styleFilter === st.slug ? "on" : ""}`} onClick={() => setStyleFilter(st.slug)}>{st.emoji} {st.label.split("/")[0].trim()} ({n})</button> : null; })}
            </div>
            {etalaseVisible.length === 0 ? (
              <div className="empty"><div className="empty-emoji">🏪</div><h3>Etalase kosong untuk filter ini</h3><p>Coba merk lain, atau upload produk baru dari AI Studio.</p><button className="btn-primary" onClick={() => setTab("kelola")}>📸 Upload Produk Baru</button></div>
            ) : (
              styleFilter === "Semua" ? (
                groupByStyle(etalaseVisible).map((g) => (
                  <div key={g.style.slug} className="shelf-group">
                    <h3 className="shelf-group-title">{g.style.emoji} {g.style.label} <small>{g.items.length} produk · {g.style.desc}</small></h3>
                    <div className="shelf-grid">
                      {g.items.map((p) => (
                        <div key={p.id} className="shelf-item">
                          {isUpload(p) && <span className="upload-ribbon">⬆ UPLOAD BARU</span>}
                          <ProductCard p={p} />
                          <div className="shelf-plank" aria-hidden><i /><i /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
              <div className="shelf-grid">
                {etalaseVisible.map((p) => (
                  <div key={p.id} className="shelf-item">
                    {isUpload(p) && <span className="upload-ribbon">⬆ UPLOAD BARU</span>}
                    <ProductCard p={p} />
                    <div className="shelf-plank" aria-hidden><i /><i /></div>
                  </div>
                ))}
              </div>
              )
            )}
            <div className="etalase-cta">
              <h3>Punya sepatu baru? 📸</h3>
              <p>Upload fotonya (atau generate dengan AI), isi harga & link video — Agen AI kami yang menulis deskripsinya. Sekali simpan, langsung mejeng di etalase ini.</p>
              <button className="btn-primary" onClick={() => setTab("kelola")}>🤖 Buka AI Studio & Upload</button>
            </div>
          </section>
                ) : tab === "keranjang" ? (
          /* ─────────────── KERANJANG & CHECKOUT ─────────────── */
          <section className="page">
            <h2 className="section-title">🛒 Keranjang Belanja <small>{cartCount} item</small></h2>
            {orderDone ? (
              <div className="empty order-success">
                <div className="empty-emoji">✅</div>
                <h3>Pesanan {orderDone.code} dibuat!</h3>
                <p>Total <strong>{formatIDR(orderDone.total)}</strong> — terakhir, kirim pesanan ini ke WhatsApp kami agar stok & pembayaran dikonfirmasi admin:</p>
                {config.paymentInfo && <div className="payment-info"><strong>💳 Instruksi Pembayaran:</strong><pre>{config.paymentInfo}</pre></div>}
                <div className="ai-row" style={{ justifyContent: "center" }}>
                  <a className="btn-primary" href={`https://wa.me/${waNumber}?text=${encodeURIComponent(orderDone.waText)}`} target="_blank" rel="noreferrer">🟢 Kirim Pesanan via WhatsApp</a>
                  <button type="button" className="chip" onClick={() => { setOrderDone(null); setTab("home"); }}>Lanjut Belanja</button>
                </div>
              </div>
            ) : cart.length === 0 ? (
              <div className="empty">
                <div className="empty-emoji">🛒</div>
                <h3>Keranjang kosong</h3>
                <p>Buka produk, pilih ukuran, lalu klik "Tambah ke Keranjang".</p>
                <button className="btn-primary" onClick={() => setTab("etalase")}>🏪 Jelajahi Etalase</button>
              </div>
            ) : (
              <div className="cart-layout">
                <div>
                  {cart.map((x, i) => (
                    <div key={i} className="cart-item">
                      <img src={x.image_url} alt={x.name} />
                      <div className="cart-item-info">
                        <strong>{x.brand} {x.name}</strong>
                        <small>Ukuran EU {x.size} · {formatIDR(x.price)}</small>
                        <div className="qty-row">
                          <button type="button" onClick={() => setCart((c) => c.map((y, j) => j === i ? { ...y, qty: Math.max(1, y.qty - 1) } : y))}>−</button>
                          <span>{x.qty}</span>
                          <button type="button" onClick={() => setCart((c) => c.map((y, j) => j === i ? { ...y, qty: y.qty + 1 } : y))}>+</button>
                          <button type="button" className="cart-remove" onClick={() => setCart((c) => c.filter((_, j) => j !== i))}>Hapus</button>
                        </div>
                      </div>
                      <strong className="cart-item-total">{formatIDR(x.price * x.qty)}</strong>
                    </div>
                  ))}
                </div>
                <form className="admin-form" onSubmit={(e) => { e.preventDefault(); placeOrder(); }}>
                  <h3>Checkout</h3>
                  <label>Nama lengkap *<input value={coName} onChange={(e) => setCoName(e.target.value)} placeholder="cth. Budi Santoso" required /></label>
                  <label>Nomor WhatsApp *<input value={coPhone} onChange={(e) => setCoPhone(e.target.value)} placeholder="08xxxxxxxxxx" inputMode="tel" required /></label>
                  <label>Alamat pengiriman *<textarea value={coAddr} onChange={(e) => setCoAddr(e.target.value)} rows="3" placeholder="Jalan, RT/RW, kelurahan, kecamatan, kota, kode pos" required /></label>
                  <label>Metode pembayaran<select value={coPay} onChange={(e) => setCoPay(e.target.value)}>
                    <option>Transfer Bank</option><option>QRIS</option><option>E-Wallet (OVO/DANA/GoPay)</option><option>COD (Bayar di Tempat)</option>
                  </select></label>
                  <label>Catatan (opsional)<input value={coNote} onChange={(e) => setCoNote(e.target.value)} placeholder="cth. titip di satpam" /></label>
                  <div className="order-summary">
                    <div><span>Subtotal</span><strong>{formatIDR(cartSubtotal)}</strong></div>
                    <div><span>Ongkir {cartSubtotal >= (Number(config.freeThreshold) || 500000) ? `(GRATIS ≥ ${formatIDR(Number(config.freeThreshold) || 500000)} 🎉)` : ""}</span><strong>{cartShipping === 0 ? "GRATIS" : formatIDR(cartShipping)}</strong></div>
                    <div className="order-total"><span>Total bayar</span><strong>{formatIDR(cartSubtotal + cartShipping)}</strong></div>
                  </div>
                  <button className="btn-primary grow-full" disabled={placingOrder}>{placingOrder ? "Memproses…" : "Buat Pesanan 🧾"}</button>
                  <p className="hint">Pesananmu langsung diteruskan ke admin via WhatsApp untuk konfirmasi stok & pembayaran. Belum ada pembayaran online otomatis — lihat <button type="button" className="inline-link" onClick={() => setLegal("syarat")}>Syarat & Ketentuan</button>.</p>
                </form>
              </div>
            )}
          </section>
        ) : tab === "favorit" ? (
          /* ─────────────── FAVORIT ─────────────── */
          <section className="page">
            <h2 className="section-title">Favorit Saya <small>{favProducts.length} sepatu tersimpan</small></h2>
            {favProducts.length === 0 ? (
              <div className="empty">
                <div className="empty-emoji">♥</div>
                <h3>Belum ada favorit</h3>
                <p>Tekan tombol ♥ pada produk untuk menyimpannya di sini.</p>
                <button className="btn-primary" onClick={() => setTab("home")}>Jelajahi Katalog</button>
              </div>
            ) : <div className="grid">{favProducts.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
            {recentProducts.length > 0 && <>
              <h2 className="section-title" style={{ marginTop: 36 }}>Baru Saja Dilihat</h2>
              <div className="grid">{recentProducts.map((p) => <ProductCard key={"r" + p.id} p={p} />)}</div>
            </>}
          </section>
        ) : tab === "kelola" ? (
          /* ─────────────── KELOLA / ADMIN MINI ─────────────── */
          <AdminStable />
        ) : (
          /* ─────────────── MAJALAH PRODUK: buku fisik yang halamannya bisa dibalik ─────────────── */
          <section className="magazine magazine-home">
            <div className="magazine-search"><SearchStable big /></div>
            {loading ? (
              <p className="magazine-loading">Membuka majalah…</p>
            ) : magazinePages.length === 0 ? (
              <div className="magazine-empty">
                <div className="empty-emoji">👟</div>
                <h3>Belum ada sepatu dengan kata itu</h3>
                <p>Coba kata lain, atau tampilkan semua halaman majalah.</p>
                <button type="button" className="btn-primary" onClick={() => setQuery("")}>Tampilkan Semua</button>
              </div>
            ) : (
              <MagazineBook
                products={magazinePages}
                productsKey={magazinePages.map((p) => p.id).join("|")}
                config={config}
                captionOf={magazineCaptionOf}
                brandNameOf={brandNameOf}
                onOpenProduct={openProduct}
                onLegal={(k) => setLegal(k)}
                onAddProduct={() => { setTab("kelola"); setSelected(null); window.scrollTo({ top: 0 }); }}
              />
            )}
          </section>
        )}
      </main>

      <footer className="footer magazine-footer">
        <p><strong>SEPATUKITA</strong> — Katalog sepatu digital untuk semua gaya &amp; semua merk{config.business ? ` · ${config.business}` : ""}</p>
        {(config.contactPerson || config.email || config.hours) && <p className="footer-contact">☎ {config.contactPerson}{config.contactPerson && config.email ? " · " : ""}{config.email}{config.hours ? ` · ${config.hours}` : ""}</p>}
        <p className="footer-legal">
          <button type="button" onClick={() => setLegal("privasi")}>Privasi</button><span>·</span>
          <button type="button" onClick={() => setLegal("syarat")}>Syarat</button><span>·</span>
          <button type="button" onClick={() => setLegal("retur")}>Retur & Garansi</button><span>·</span>
          <button type="button" className="footer-add-link" onClick={() => { setTab("kelola"); setSelected(null); window.scrollTo({ top: 0 }); }}>Tambah Produk</button>
        </p>
      </footer>

      {legal && LEGAL[legal] && (
        <div className="legal-overlay" onClick={() => setLegal(null)}>
          <div className="legal-modal" onClick={(e) => e.stopPropagation()}>
            <div className="legal-head"><h3>{LEGAL[legal].title}</h3><button type="button" className="clear-btn" onClick={() => setLegal(null)}>✕</button></div>
            <p className="hint">Pengelola: {config.business}{config.contactPerson ? ` · CP: ${config.contactPerson}` : ""}{config.email ? ` · ${config.email}` : ""}{config.hours ? ` · ${config.hours}` : ""}</p>
            {LEGAL[legal].body.map(([h, p], i) => <div key={i}><h4>{h}</h4><p>{p}</p></div>)}
            <p className="hint">Template awal — sesuaikan dengan nama & alamat resmi usaha Anda sebelum dipakai untuk berjualan.</p>
            <button type="button" className="btn-primary small" onClick={() => setLegal(null)}>Tutup</button>
          </div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );

  // ── rail merk ─────────────────────────────────────────────────────────────
  function BrandRail() {
    const names = ["Semua", ...Object.keys(brandCounts).sort()];
    return (
      <div className="brand-rail">
        {names.map((n) => (
          <button key={n} className={`brand-pill ${brandFilter === n ? "on" : ""}`} onClick={() => setBrandFilter(n)}>
            {n === "Semua" ? "🌐 Semua Merk" : n}
            <small>{n === "Semua" ? products.length : brandCounts[n]}</small>
          </button>
        ))}
      </div>
    );
  }

  // ── detail produk ─────────────────────────────────────────────────────────
  function DetailView({ p }) {
    const vsrc = videoSource(p.video_url);
    const productUrl = p.slug ? `${location.origin}${location.pathname}#/produk/${p.slug}` : location.href;
    const [playEmbed, setPlayEmbed] = useState(false);
    const [videoBroken, setVideoBroken] = useState(false);
    const [showSizeGuide, setShowSizeGuide] = useState(false);
    const [qrImg, setQrImg] = useState("");
    const gallery = p.gallery?.length ? p.gallery : [p.image_url];
    const bench = internalPriceBenchmark(products, p);
    const compareQuery = buildCompareQuery(p, brands);
    const captions = generateCaptions({ ...p, brand: brandNameOf(p) }, styleLabel(styleOfProduct(p)));
    const related = products.filter((x) => x.id !== p.id && (brandNameOf(x) === brandNameOf(p) || x.category === p.category)).slice(0, 6);
    useEffect(() => {
      setPlayEmbed(false); setVideoBroken(false); setShowSizeGuide(false); window.scrollTo({ top: 0 });
      QRCode.toDataURL(productUrl, { width: 260, margin: 1 }).then(setQrImg).catch(() => setQrImg(""));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [p.id]);
    return (
      <section className="page detail">
        <button className="back-btn" onClick={() => { setSelected(null); document.title = "SEPATUKITA — Majalah Katalog Sepatu"; }}>← Kembali ke Majalah</button>
        <div className="detail-grid">
          <div className="detail-media">
            <div className="detail-main-img">
              <img src={gallery[galleryIdx] || p.image_url} alt={p.name} />
              {badgeOf(p) && <span className="badge big">{badgeOf(p)}</span>}
            </div>
            {gallery.length > 1 && (
              <div className="thumbs">
                {gallery.map((g, i) => <img key={i} src={g} className={i === galleryIdx ? "on" : ""} onClick={() => setGalleryIdx(i)} alt="" />)}
              </div>
            )}
          </div>
          <div className="detail-info">
            <p className="detail-brand">{brandNameOf(p)} · {p.category}</p>
            <h2>{p.name}</h2>
            <div className="detail-price">
              <strong>{formatIDR(p.price)}</strong>
              {discountPct(p) > 0 && <><s>{formatIDR(p.original_price)}</s><span className="off">HEMAT {discountPct(p)}%</span></>}
            </div>
            {/* ── 🎬 VIDEO PRODUK: langsung di bawah harga, mudah ditemukan ── */}
            <div className="video-section compact">
              <h4 className="video-title">🎬 Video Review Produk</h4>
              <p className="video-sub">{p.video_title || `Review ${p.name}`}{vsrc.kind !== "none" && <span className="video-source-badge">▶ {vsrc.label}</span>}</p>
              {vsrc.isEmbed && !playEmbed ? (
                <button type="button" className="video-poster" onClick={() => setPlayEmbed(true)} aria-label={`Putar video ${p.name} di ${vsrc.label}`}>
                  <img src={vsrc.posterUrl || p.image_url} alt={`Video ${p.name}`}
                    onError={(e) => { e.currentTarget.src = p.image_url; }} />
                  <span className="play-badge big-play">▶</span>
                  <span className="poster-caption">Klik untuk putar video di sini</span>
                </button>
              ) : vsrc.isEmbed ? (
                <>
                  <div className={`video-frame ${vsrc.kind === "tiktok" ? "tiktok" : ""}`}>
                    <iframe src={vsrc.embedUrl} title={p.name}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
                  </div>
                  <div className="video-btn-row">
                    <a className="btn-video small-btn" href={vsrc.externalUrl} target="_blank" rel="noreferrer">▶ Buka di {vsrc.label}</a>
                    <button type="button" className="chip small-chip" onClick={() => setPlayEmbed(false)}>Tutup Pemutar</button>
                  </div>
                </>
              ) : vsrc.isDirect ? (
                <>
                  {!videoBroken ? (
                    <video className="direct-video" src={vsrc.externalUrl} poster={p.image_url} controls playsInline preload="metadata"
                      onError={() => setVideoBroken(true)} />
                  ) : (
                    <p className="hint" style={{ color: "#d9cfba", margin: 0 }}>Pemutar langsung tidak bisa membuka berkas ini di perangkat ini — ketuk tombol di bawah untuk membukanya.</p>
                  )}
                  <div className="video-btn-row">
                    <a className="btn-video small-btn" href={vsrc.externalUrl} target="_blank" rel="noreferrer">▶ Buka / Putar Berkas Video</a>
                  </div>
                </>
              ) : vsrc.externalUrl ? (
                <a className="video-card" href={vsrc.externalUrl} target="_blank" rel="noreferrer">
                  <img src={p.image_url} alt="" />
                  <span className="play-badge">▶</span>
                  <span><strong>Tonton di {vsrc.label}</strong><small>{p.video_title || p.name}</small></span>
                </a>
              ) : (
                <p className="hint" style={{ color: "#d9cfba" }}>Video review produk ini sedang disiapkan — akan tampil di sini.</p>
              )}
            </div>
            <p className="desc">{p.description}</p>
            {[p.material, p.colorway].filter(Boolean).length > 0 && <p className="detail-specs-line">{[p.material, p.colorway].filter(Boolean).join(" · ")}</p>}
            <h4 className="size-title">Pilih Ukuran (EU) {size && <span className="size-chosen">— EU {size}</span>}</h4>
            <div className="sizes">
              {(p.sizes || []).map((s) => (
                <button key={s} className={size === s ? "on" : ""} onClick={() => setSize(s)}>{s}</button>
              ))}
            </div>
            <button type="button" className="chip small-chip size-guide-btn" onClick={() => setShowSizeGuide(true)}>📏 Panduan Ukuran (EU ↔ cm)</button>
            <div className="detail-actions simple-actions">
              <button className="btn-primary grow" onClick={() => orderWA(p)}>🟢 Pesan via WhatsApp</button>
              <button type="button" className="btn-cart-add simple-cart" onClick={() => addToCart(p, size)}>🛒 Keranjang</button>
            </div>
            {!size && <p className="hint">Pilih ukuran dulu ya 👟</p>}
            <details className="detail-more">
              <summary>Info lengkap, caption & pembanding harga</summary>
            <p className="installment">💳 Cicilan 0%: <strong>3× {formatIDR(Math.round(p.price / 3))}</strong> · <strong>6× {formatIDR(Math.round(p.price / 6))}</strong> · <strong>12× {formatIDR(Math.round(p.price / 12))}</strong><br />🚚 Ongkir flat {formatIDR(Number(config.shippingFlat) || 0)} — <strong>GRATIS</strong> untuk pembelian ≥ {formatIDR(Number(config.freeThreshold) || 500000)}</p>
            <div className="caption-card">
              <h4>📣 Caption Siap Bagikan</h4>
              <p className="caption-text">{captions.whatsapp}</p>
              <div className="ai-row">
                <button type="button" className="chip small-chip" onClick={() => copyText(captions.instagram, "Caption Instagram")}>Salin Caption IG</button>
                <button type="button" className="chip small-chip" onClick={() => copyText(captions.whatsapp, "Caption WhatsApp")}>Salin Caption WA</button>
                <button type="button" className="chip small-chip" onClick={() => copyText(captions.marketplace, "Judul marketplace")}>Salin Judul Marketplace</button>
              </div>
              <p className="hint">{captions.hashtags.join(" ")}</p>
            </div>
            <div className="price-compare">
              <h4>💰 Bandingkan Harga di Marketplace</h4>
              <p className="compare-sub">
                Harga kami <strong>{formatIDR(p.price)}</strong>
                {bench.count > 0 && <> · {bench.count} produk serupa di katalog kami, harga tengah <strong>{formatIDR(bench.median)}</strong>{bench.position ? ` (${bench.position})` : ""}</>}
                {" "}— cek harga pasar terkini di sumber berikut:
              </p>
              <div className="compare-grid">
                {marketplaceLinks(compareQuery).map((m) => (
                  <a key={m.name} className="compare-source" href={m.url} target="_blank" rel="noreferrer" title={m.desc}>
                    <span>{m.emoji}</span>{m.name}<small>↗</small>
                  </a>
                ))}
              </div>
              <div className="compare-foot">
                <span className="hint">Kata kunci: “{compareQuery}”</span>
                <button type="button" className="chip small-chip" onClick={async () => { try { await navigator.clipboard.writeText(compareQuery); showToast("Kata kunci disalin — tempel di marketplace ✓"); } catch { showToast(compareQuery); } }}>Salin Kata Kunci</button>
              </div>
              <p className="hint">Harga di marketplace berubah-ubah dan belum tentu termasuk ongkir/promo — pastikan di halaman sumber.</p>
            </div>
            {qrImg && (
              <div className="qr-card">
                <img src={qrImg} alt="QR produk" />
                <div>
                  <strong>📱 QR Produk</strong>
                  <small>Pindai dengan kamera HP untuk membuka produk ini langsung — cocok ditempel di etalase toko.</small>
                  <button type="button" className="chip small-chip" onClick={async () => { try { await navigator.clipboard.writeText(productUrl); showToast("Link produk disalin ✓"); } catch { showToast(productUrl); } }}>Salin Link Produk</button>
                </div>
              </div>
            )}
            </details>
          </div>
        </div>

        {showSizeGuide && (
          <div className="legal-overlay" onClick={() => setShowSizeGuide(false)}>
            <div className="legal-modal size-modal" onClick={(e) => e.stopPropagation()}>
              <div className="legal-head"><h3>📏 Panduan Ukuran</h3><button type="button" className="clear-btn" onClick={() => setShowSizeGuide(false)}>✕</button></div>
              <table className="size-table">
                <thead><tr><th>EU</th><th>Panjang Kaki</th><th>US Pria</th><th>US Wanita</th></tr></thead>
                <tbody>
                  {[[38, "24,0 cm", "6", "7,5"], [39, "24,5 cm", "6,5", "8"], [40, "25,0 cm", "7", "8,5"], [41, "25,7 cm", "8", "9,5"], [42, "26,2 cm", "8,5", "10"], [43, "26,7 cm", "9,5", "11"], [44, "27,3 cm", "10", "11,5"], [45, "28,0 cm", "11", "12"]].map(([eu, cm, usm, usw]) => (
                    <tr key={eu} className={size === eu ? "on" : ""}><td><strong>{eu}</strong></td><td>{cm}</td><td>{usm}</td><td>{usw}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="hint">Tips: ukur kaki pada sore hari (kaki sedikit memuai). Sisakan ruang ±0,5–1 cm di depan jempol. Jika ragu antara dua ukuran, pilih yang lebih besar — terutama untuk sepatu lari. Baris yang Anda pilih pada pemilih ukuran di halaman produk akan disorot di sini.</p>
              <button type="button" className="btn-primary small" onClick={() => setShowSizeGuide(false)}>Tutup</button>
            </div>
          </div>
        )}

      </section>
    );
  }

  // ── admin mini tambah produk + AI STUDIO multi-agen ───────────────────────
  function AdminPage() {
    const init = { name: "", brand_slug: brands[0]?.slug || "", category: "Lifestyle", price: "", original_price: "", image_url: "", video_url: "", description: "", material: "", colorway: "", badge: "BARU", style: "" };
    const [form, setForm] = useState(init);
    const [busy, setBusy] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const [palette, setPalette] = useState([]);
    const [copyVariants, setCopyVariants] = useState([]);
    const [agentStatus, setAgentStatus] = useState({ img: "idle", copy: "idle", video: "idle", meta: "idle", brand: "idle", price: "idle", style: "idle", caption: "idle" });
    const [studioSection, setStudioSection] = useState("foto");
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [showBulk, setShowBulk] = useState(false);
    const [agentsOn, setAgentsOn] = useState(true);
    const simpleSubmitRef = useRef(false);
    const [videoKind, setVideoKind] = useState("youtube");
    const [videoBusy, setVideoBusy] = useState(false);
    const [videoFileName, setVideoFileName] = useState("");
    const [agentLog, setAgentLog] = useState([]);
    const [genStyle, setGenStyle] = useState("Studio Catalog");
    const [genSeed, setGenSeed] = useState(() => Math.floor(Math.random() * 99999));
    const [genImg, setGenImg] = useState("");
    const [genPrompt, setGenPrompt] = useState("");
    const [genStrength, setGenStrength] = useState("studio");
    const uploadedFileRef = useRef(null);
    const [genBusy, setGenBusy] = useState(false);
    const [cfgForm, setCfgForm] = useState(() => ({ ...config }));
    const [orders, setOrders] = useState([]);
    const [ordersSource, setOrdersSource] = useState("");
    useEffect(() => {
      (async () => {
        if (isSupabaseConfigured) {
          const rows = await fetchOrders();
          if (rows) {
            const localOrders = ls.get("sk-orders", []);
            const codes = new Set(rows.map((o) => o.code).filter(Boolean));
            setOrders([...rows, ...localOrders.filter((o) => !codes.has(o.code))]);
            setOrdersSource("Tersinkron ☁️"); return;
          }
        }
        setOrders(ls.get("sk-orders", [])); setOrdersSource("Perangkat ini 💾");
      })();
    }, []);
    const [driveFiles, setDriveFiles] = useState([]);
    const [driveBusy, setDriveBusy] = useState(false);
    const [driveLink, setDriveLink] = useState("");
    const [driveKind, setDriveKind] = useState("foto");
    const [invoice, setInvoice] = useState(null);
    const [invPaper, setInvPaper] = useState("80");
    const loadDrive = async () => {
      if (!isSupabaseConfigured) { setDriveFiles([]); return; }
      const files = await listDriveFiles();
      if (files) setDriveFiles(files);
    };
    useEffect(() => { loadDrive(); }, []);
    const handleDriveUpload = async (file) => {
      if (!file) return;
      setDriveBusy(true);
      const res = await uploadMediaToDrive(file);
      setDriveBusy(false);
      if (res.ok) {
        const isVideo = file.type?.startsWith("video");
        logAgent("img", `☁️ Drive: berkas "${file.name}" tersimpan → ${res.url}`);
        if (isVideo) setForm((f) => ({ ...f, video_url: res.url }));
        else { setForm((f) => ({ ...f, image_url: res.url })); await autoFillFromImage(res.url, { fileHint: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") }); }
        loadDrive();
        showToast(isVideo ? "🎬 Video masuk Drive & dipasang ke produk" : "📸 Foto masuk Drive & dipasang ke produk");
      } else {
        showToast("Upload ke Drive gagal — coba lagi sebentar, atau tempel link Google Drive manual");
        logAgent("img", "☁️ Drive: upload gagal — " + res.error);
      }
    };
    const applyDriveLink = () => {
      const link = driveLink.trim();
      if (!link) { showToast("Tempel link Drive dulu"); return; }
      if (driveKind === "foto") {
        const url = normalizeDriveImage(link);
        setForm((f) => ({ ...f, image_url: url }));
        logAgent("img", "☁️ Drive: link foto dipakai → " + url);
        showToast("Foto dari link Drive dipasang ke produk ✓");
      } else {
        const url = normalizeVideoUrl(link, driveId(link) ? "drive" : "");
        setForm((f) => ({ ...f, video_url: url }));
        setVideoKind(driveId(link) ? "drive" : "link");
        logAgent("video", "🎬 Drive: link video dipakai → " + url);
        showToast("Video dari link Drive dipasang ke produk ✓");
      }
    };
    const handleOwnVideoFile = async (file) => {
      if (!file) return;
      if (!file.type?.startsWith("video/") && !/\.(mp4|webm|mov|m4v)$/i.test(file.name || "")) {
        showToast("File harus berupa video ya 🎬"); return;
      }
      setVideoBusy(true);
      setVideoFileName(file.name);
      try {
        if (isSupabaseConfigured) {
          const res = await uploadMediaToDrive(file);
          if (res?.ok) {
            setForm((f) => ({ ...f, video_url: res.url }));
            setVideoKind("file");
            showToast("🎬 Video Anda tersimpan & dipasang ke produk ✓");
            logAgent("video", `🎬 Video sendiri tersimpan di Drive Aplikasi: "${file.name}"`);
            loadDrive();
            return;
          }
          showToast("Upload video gagal — coba lagi, atau tempel link video publik");
          logAgent("video", "🎬 Video sendiri: upload gagal — " + res?.error);
        } else if (file.size <= 2.5 * 1024 * 1024) {
          const dataUrl = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = reject;
            r.readAsDataURL(file);
          });
          setForm((f) => ({ ...f, video_url: dataUrl }));
          setVideoKind("file");
          showToast("🎬 Video dipasang ke produk (tersimpan di perangkat ini) ✓");
          logAgent("video", `🎬 Video sendiri "${file.name}" (${(file.size / 1048576).toFixed(1)} MB) dipasang langsung ke produk`);
        } else {
          showToast("Berkas terlalu besar untuk mode lokal — unggah lewat Drive Aplikasi di bawah, lalu pakai linknya");
          logAgent("video", `🎬 Video "${file.name}" terlalu besar untuk mode lokal — unggah ke Drive Aplikasi / hubungkan Supabase, lalu tempel link publiknya`);
        }
      } catch {
        showToast("Gagal membaca berkas video — coba file lain");
      } finally {
        setVideoBusy(false);
      }
    };

    const deleteDriveItem = async (f) => {
      const res = await deleteDriveFile(f.path);
      if (res.ok) { loadDrive(); showToast("Berkas dihapus dari Drive aplikasi"); }
      else showToast("Gagal hapus: " + res.error);
    };
    const exportExcel = () => {
      try {
        const r = downloadSalesReport(orders, config);
        showToast(`📊 Excel diunduh: ${r.orders} pesanan · total ${formatIDR(r.grandTotal)}`);
        logAgent(null, `📊 Laporan Excel dibuat (${r.orders} pesanan, total ${formatIDR(r.grandTotal)})`);
      } catch (e) { showToast("Gagal membuat Excel: " + e.message); }
    };
    const [brandScan, setBrandScan] = useState(null);
    const [brandBusy, setBrandBusy] = useState(false);
    const runBrandAgent = async (f = form, useOcr = true) => {
      runAgent("brand"); setBrandBusy(true);
      const res = await recognizeBrand({ imageUrl: f.image_url, nameHint: `${f.name || ""} ${f.description || ""} ${f.colorway || ""}`, palette, useOcr });
      setBrandScan(res); setBrandBusy(false);
      if (res.candidates?.length) {
        const top = res.candidates[0];
        logAgent("brand", `🔎 Agen Pengenal Merk (${res.method}): ${top.name} ${top.confidence}% — ${(top.matched || []).join(", ") || "warna foto"}`);
        if (top.confidence >= 60) {
          setForm((prev) => ({ ...prev, brand_slug: top.slug }));
          logAgent("brand", `✅ Merk pada form otomatis diisi: ${top.name}`);
        }
      } else {
        logAgent("brand", "🔎 Agen Pengenal Merk: merk tidak dikenali dari gambar/teks ini — periksa manual");
      }
      return res;
    };
    const [priceScan, setPriceScan] = useState(null);
    const runPriceAgent = async (f = form) => {
      runAgent("price");
      const q = buildCompareQuery({ ...f, brand: brands.find((b) => b.slug === f.brand_slug)?.name || f.brand }, brands);
      const bench = internalPriceBenchmark(products, { ...f, brand: brands.find((b) => b.slug === f.brand_slug)?.name || f.brand, price: Number(f.price) || 0 });
      const result = { query: q, bench, links: marketplaceLinks(q) };
      setPriceScan(result);
      logAgent("price", `💰 Agen Pembanding Harga: "${q}" — ${bench.count ? `${bench.count} katalog serupa (harga tengah ${formatIDR(bench.median)})` : "belum ada pembanding di katalog kami"} · ${result.links.length} sumber marketplace siap diklik`);
      return result;
    };
    const [styleScan, setStyleScan] = useState([]);
    const [captionScan, setCaptionScan] = useState(null);
    const runStyleAgent = async (f = form) => {
      runAgent("style");
      const res = classifyStyle({ name: f.name, brand: brandOf(f), category: f.category, colorway: f.colorway, material: f.material, description: f.description }, palette);
      setStyleScan(res);
      if (res[0]) {
        setForm((prev) => ({ ...prev, style: res[0].slug }));
        logAgent("style", `🎨 Agen Pengenal Style: ${res[0].emoji} ${res[0].label} ${res[0].confidence}% — ${res[0].matched.join(", ")}`);
      } else logAgent("style", "🎨 Agen Pengenal Style: informasi belum cukup — lengkapi nama/deskripsi produk");
      return res;
    };
    const runCaptionAgent = async (f = form) => {
      runAgent("caption");
      const cls = classifyStyle({ name: f.name, brand: brandOf(f), category: f.category, colorway: f.colorway, material: f.material, description: f.description }, palette);
      const st = f.style ? styleLabel(f.style) : (cls[0] ? styleLabel(cls[0].slug) : STYLES[0]);
      const caps = generateCaptions({ ...f, brand: brandOf(f) }, st);
      setCaptionScan(caps);
      setForm((prev) => ({ ...prev, description: prev.description || caps.description }));
      setStudioSection("teks");
      logAgent("caption", `📣 Agen Caption: caption IG/WA + judul marketplace dibuat (${caps.hashtags.length} hashtag, style ${st.label})`);
      showToast("📣 Caption siap — salin di tab Teks & Caption");
      return caps;
    };
    // ── 📦 Upload Massal: banyak foto sekaligus → dikenali → dikelompokkan ──
    const [bulkItems, setBulkItems] = useState([]);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [bulkProgress, setBulkProgress] = useState("");
    const [bulkDrag, setBulkDrag] = useState(false);

    const prettifyFileName = (name) => (name || "")
      .replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim()
      .replace(/^(img|dsc|photo|pic|file|upload|whatsapp|wa)\s*\d*/i, "").trim()
      .split(" ").filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

    const guessCategoryFromText = (hay) => {
      const t = (hay || "").toLowerCase();
      if (/lari|running|kayano|marathon|jogging/.test(t)) return "Running";
      if (/skate|old skool|skateboard/.test(t)) return "Skate";
      if (/chuck|converse|vintage|klasik|retro/.test(t)) return "Klasik";
      if (/compass|ventela|lokal|geofit|patrobas/.test(t)) return "Lokal Indonesia";
      return "Lifestyle";
    };

    const dataUrlToFile = (dataUrl, name) => {
      try {
        const [head, b64] = String(dataUrl).split(",");
        const mime = (head.match(/data:([^;]+)/) || [])[1] || "image/jpeg";
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new File([bytes], name || "produk.jpg", { type: mime });
      } catch { return null; }
    };

    const analyzeBulkFile = async (file, { useOcr = true } = {}) => {
      const dataUrl = await compressFile(file);
      const pal = await analyzePalette(dataUrl);
      const hint = prettifyFileName(file.name);
      const colorway = pal.length ? [...new Set(pal.slice(0, 3).map(colorNameID))].join(" / ") : "";
      const brandRes = await recognizeBrand({ imageUrl: dataUrl, nameHint: hint, palette: pal, useOcr });
      const top = brandRes.candidates?.[0];
      const slug = top && top.confidence >= 60 ? top.slug : (top?.slug || "");
      const brandName = brands.find((b) => b.slug === slug)?.name || top?.name || "";
      const generic = !hint || /^(img|dsc|photo)\s*\d*$/i.test(hint);
      const modelKw = (top?.matched || []).find((k) => brandName && k.toLowerCase() !== brandName.toLowerCase());
      let name = "";
      if (modelKw && brandName) name = `${brandName} ${modelKw.replace(/\b\w/g, (c) => c.toUpperCase())}`;
      else if (!generic && hint.length > 3) name = brandName && !hint.toLowerCase().includes(brandName.toLowerCase().split(" ")[0]) ? `${brandName} ${hint}` : hint;
      else name = [brandName || "Sneakers", colorway].filter(Boolean).join(" ") || "Produk Baru";
      const category = guessCategoryFromText(`${brandRes.ocrText || ""} ${hint} ${name}`);
      const styleRes = classifyStyle({ name, brand: brandName, category, colorway }, pal);
      const style = styleRes[0]?.slug || "";
      const note = top ? `Terdeteksi: ${top.name} ${top.confidence}% (${brandRes.method})` : "Merk belum terdeteksi — pilih manual ya";
      return {
        id: "bulk-" + Math.random().toString(36).slice(2, 9),
        file, preview: dataUrl, status: "siap", include: true,
        name, brand_slug: slug, category, style, colorway,
        price: "", original_price: "", badge: "BARU", material: "", video_url: "",
        note: `${note} · ${style ? styleLabel(style).emoji + " " + styleLabel(style).label : "style belum terdeteksi"}`,
      };
    };

    const processBulkFiles = async (fileList) => {
      const files = [...(fileList || [])].filter((f) => f.type?.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(f.name || ""));
      if (!files.length) { showToast("Pilih foto produk dulu ya 📸"); return; }
      setBulkBusy(true);
      const placeholders = files.map((file) => ({
        id: "bulk-" + Math.random().toString(36).slice(2, 9), file, preview: "", status: "memproses", include: true,
        name: prettifyFileName(file.name) || "Memproses…", brand_slug: "", category: "Lifestyle", style: "", colorway: "",
        price: "", original_price: "", badge: "BARU", material: "", video_url: "", note: "⏳ Sedang dikenali…",
      }));
      setBulkItems((prev) => [...prev, ...placeholders]);
      const useOcr = files.length <= 5;
      let done = 0, failed = 0, processed = 0;
      const queue = files.map((file, idx) => ({ file, idx }));
      const worker = async () => {
        while (queue.length) {
          const { file, idx } = queue.shift();
          const placeholder = placeholders[idx];
          try {
            const item = await analyzeBulkFile(file, { useOcr });
            setBulkItems((prev) => prev.map((it) => (it.id === placeholder.id ? { ...item, id: placeholder.id } : it)));
            done++;
          } catch {
            failed++;
            setBulkItems((prev) => prev.map((it) => (it.id === placeholder.id ? { ...it, status: "gagal", note: "⚠️ Gagal membaca foto ini" } : it)));
          }
          processed++;
          setBulkProgress(`Mengenali foto ${processed} dari ${files.length}…`);
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, files.length) }, worker));
      setBulkBusy(false); setBulkProgress("");
      showToast(failed ? `✓ ${done} foto dikenali · ${failed} gagal — periksa daftarnya di bawah` : `✓ ${done} foto dikenali & dikelompokkan — lengkapi harga lalu Simpan Semua ke Majalah`);
      logAgent(null, `📦 Upload Massal: ${done} foto dikenali (merk, model, tipe, style) & dikelompokkan${failed ? `, ${failed} gagal dibaca` : ""}`);
    };

    const updateBulkItem = (id, patch) => setBulkItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    const removeBulkItem = (id) => setBulkItems((prev) => prev.filter((it) => it.id !== id));

    const saveBulkAll = async () => {
      const allTargets = bulkItems.filter((it) => it.status === "siap" && it.include);
      if (!allTargets.length) { showToast("Belum ada foto siap disimpan — upload & kenali foto dulu"); return; }
      const targets = allTargets.filter((it) => Number(it.price));
      const skippedNoPrice = allTargets.length - targets.length;
      if (!targets.length) { showToast("Harga wajib diisi dulu untuk produk yang mau disimpan ya"); return; }
      setBulkBusy(true);
      let okCount = 0, failCount = skippedNoPrice;
      const savedIds = [];
      const savedDbRows = [];
      const pendingLocals = [];
      const saveLocalRow = (row, item, brand) => {
        const tags = [...new Set([brand?.name || item.brand_slug, item.category, item.colorway, ...item.name.split(/\s+/).filter((w) => w.length > 2)].filter(Boolean))];
        const local = { ...row, tags, brand: brand?.name || item.brand_slug || "", brand_slug: item.brand_slug || "", id: "local-" + Date.now() + "-" + okCount + "-" + Math.floor(Math.random() * 999), uploaded_at: new Date().toISOString() };
        pendingLocals.push(local);
        okCount++; savedIds.push(item.id);
      };
      const mirrorToLocalCustoms = (rows) => {
        if (!rows || !rows.length) return true;
        const existing = ls.get("sk-custom-products", []);
        const slugs = new Set(existing.map((x) => x.slug).filter(Boolean));
        const fresh = rows.filter((r) => r && r.slug && !slugs.has(r.slug));
        if (!fresh.length) return true;
        return ls.set("sk-custom-products", [...fresh, ...existing]);
      };
      const flushPendingLocals = () => {
        if (!pendingLocals.length) return true;
        const merged = [...pendingLocals, ...ls.get("sk-custom-products", [])];
        const wroteOk = ls.set("sk-custom-products", merged);
        setProducts((cur) => [...pendingLocals, ...cur.filter((c) => !pendingLocals.some((l) => l.slug === c.slug))]);
        return wroteOk;
      };
      const buildRow = async (item) => {
        const brand = brands.find((b) => b.slug === item.brand_slug);
        const style = item.style || classifyStyle({ name: item.name, brand: brand?.name || item.brand_slug, category: item.category, colorway: item.colorway, material: item.material })[0]?.slug || "lifestyle";
        let imageUrl = null;
        if (isSupabaseConfigured && item.preview) {
          const f = dataUrlToFile(item.preview, (item.name || "produk") + ".jpg") || item.file;
          if (f) { try { const up = await uploadMediaToDrive(f); if (up?.url) imageUrl = up.url; } catch {} }
        }
        if (!imageUrl) imageUrl = item.preview || null;
        const caps = generateCaptions({ name: item.name, brand: brand?.name || item.brand_slug, category: item.category, colorway: item.colorway, material: item.material, price: Number(item.price) || 0, video_url: item.video_url }, styleLabel(style));
        return {
          brand_slug: item.brand_slug || "", brand: brand?.name || item.brand_slug || "",
          name: item.name, slug: slugify(item.name) + "-" + Date.now().toString().slice(-5) + "-" + Math.floor(Math.random() * 99999),
          category: item.category, price: Number(item.price) || 0, original_price: Number(item.original_price) || null,
          image_url: imageUrl, gallery: imageUrl ? [imageUrl] : [],
          video_url: normalizeVideoUrl(item.video_url || ""), video_title: `Review ${item.name}`,
          description: caps.description, material: item.material, colorway: item.colorway,
          rating: 5.0, sold: 0, badge: item.badge || "BARU", style, is_new: true, is_featured: false, is_active: true,
          sizes: [38, 39, 40, 41, 42, 43, 44, 45], brand_id: brand?.id || null, brand_name: brand?.name || item.brand_slug || "Lainnya",
          _brand: brand,
        };
      };
      // Tahap 1: bangun baris + unggah foto terkompresi secara paralel (6 sekaligus).
      const queue = [...targets];
      const built = [];
      let processed = 0;
      const worker = async () => {
        while (queue.length) {
          const item = queue.shift();
          try {
            const row = await buildRow(item);
            if (row.image_url) built.push({ row, item });
            else failCount++;
          } catch { failCount++; }
          processed++;
          setBulkProgress(`Menyiapkan foto ${processed} dari ${targets.length}…`);
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, targets.length) }, worker));
      // Tahap 2: simpan ke database per batch (atau lokal bila belum terhubung).
      if (isSupabaseConfigured && built.length) {
        setBulkProgress(`Menyimpan ${built.length} produk ke majalah…`);
        const res = await insertProductMany(built.map((x) => x.row));
        const failedSet = new Set(res.failed || []);
        built.forEach((x, i) => {
          if (failedSet.has(i)) { failCount++; saveLocalRow(x.row, x.item, x.row._brand); }
          else { okCount++; savedIds.push(x.item.id); savedDbRows.push({ ...x.row, id: "db-" + x.row.slug }); }
        });
        if (res.error) console.warn("[SEPATUKITA] insert massal sebagian gagal:", res.error);
      } else {
        built.forEach((x) => saveLocalRow(x.row, x.item, x.row._brand));
      }
      const localsWroteOk = flushPendingLocals();
      if (savedDbRows.length) mirrorToLocalCustoms(savedDbRows.map(({ _brand, ...rest }) => ({ ...rest, id: "local-mirror-" + rest.slug })));
      if (isSupabaseConfigured && okCount) {
        let fetched = [];
        try { const np = await fetchProducts(); fetched = Array.isArray(np.products) ? np.products : []; } catch {}
        const fetchedSlugs = new Set(fetched.map((p) => p.slug));
        const missing = savedDbRows.filter((r) => !fetchedSlugs.has(r.slug));
        setProducts((cur) => [...missing, ...fetched, ...cur.filter((c) => String(c.id).startsWith("local-") && !fetchedSlugs.has(c.slug) && !missing.some((m) => m.slug === c.slug))]);
      }
      if (savedIds.length) setBulkItems((prev) => prev.map((it) => savedIds.includes(it.id) ? { ...it, status: "tersimpan", include: false, note: "✓ Tersimpan di majalah" } : it));
      setBulkBusy(false); setBulkProgress("");
      showToast(okCount ? `🎉 ${okCount} produk tampil di majalah${failCount ? ` · ${failCount} belum (periksa foto/harga)` : ""}${!localsWroteOk ? " · ⚠️ penyimpanan perangkat penuh — pasang kunci Supabase agar tersimpan permanen" : ""}` : "Belum ada yang tersimpan — periksa foto & harga, lalu coba lagi");
      logAgent(null, `📦 Upload Massal selesai: ${okCount} tersimpan di majalah, ${failCount} belum`);
    };

    const changeOrderStatus = async (order, status) => {
      const updated = orders.map((o) => (o === order || o.code === order.code ? { ...o, status } : o));
      setOrders(updated);
      const local = ls.get("sk-orders", []).map((o) => (o.code === order.code ? { ...o, status } : o));
      ls.set("sk-orders", local);
      if (isSupabaseConfigured && order.id) {
        const res = await updateOrderStatus(order.id, status);
        if (!res.ok) showToast("Status tersimpan di perangkat; gagal tersinkron: " + res.error);
      }
      showToast("Status pesanan " + order.code + " → " + status);
    };
    const seedSlugs = new Set(SEED_PRODUCTS.map((p) => p.slug).filter(Boolean));
    const custom = products.filter((p) => String(p.id).startsWith("local-") || !seedSlugs.has(p.slug));
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const brandOf = (f) => brands.find((b) => b.slug === f.brand_slug)?.name || f.brand_slug;

    const logAgent = (agent, msg) => {
      if (agent) setAgentStatus((s) => ({ ...s, [agent]: "done" }));
      setAgentLog((l) => [...l, `${new Date().toLocaleTimeString("id-ID")} · ${msg}`].slice(-40));
    };
    const runAgent = (agent) => setAgentStatus((s) => ({ ...s, [agent]: "run" }));

    // ── 📸 Agen Gambar: analisis palet warna dari foto (canvas lokal) ──
    const analyzePalette = (src) =>
      new Promise((resolve) => {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            try {
              const c = document.createElement("canvas");
              c.width = 80; c.height = 80;
              const g = c.getContext("2d", { willReadFrequently: true });
              g.drawImage(img, 0, 0, 80, 80);
              const d = g.getImageData(0, 0, 80, 80).data;
              const buckets = new Map();
              for (let i = 0; i < d.length; i += 16) {
                const r = d[i], gg = d[i + 1], b = d[i + 2];
                const key = `${r >> 5},${gg >> 5},${b >> 5}`;
                const cur = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
                cur.r += r; cur.g += gg; cur.b += b; cur.n++;
                buckets.set(key, cur);
              }
              const top = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 5)
                .map((v) => "#" + [v.r / v.n, v.g / v.n, v.b / v.n].map((x) => Math.round(x).toString(16).padStart(2, "0")).join(""));
              resolve(top);
            } catch { resolve([]); }
          };
          img.onerror = () => resolve([]);
          img.src = src;
        } catch { resolve([]); }
      });

    const colorNameID = (hex) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), diff = max - min;
      const light = (max + min) / 2, sat = diff === 0 ? 0 : diff / (1 - Math.abs(2 * light - 1));
      if (light > 0.88) return "Putih/Krem";
      if (sat < 0.14) return light < 0.18 ? "Hitam" : light > 0.75 ? "Abu Muda" : "Abu";
      let h = 0;
      if (diff) {
        if (max === r) h = ((g - b) / diff) % 6;
        else if (max === g) h = (b - r) / diff + 2;
        else h = (r - g) / diff + 4;
      }
      h *= 60; if (h < 0) h += 360;
      if (h < 15 || h >= 345) return light > 0.65 ? "Merah Muda" : "Merah";
      if (h < 45) return "Jingga";
      if (h < 75) return "Kuning";
      if (h < 165) return "Hijau";
      if (h < 255) return "Biru";
      return "Ungu";
    };

    // ── kompres foto upload agar muat di etalase & localStorage ──
    const compressFile = (file) =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const max = 1200, scale = Math.min(1, max / Math.max(img.width, img.height));
            const c = document.createElement("canvas");
            c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL("image/jpeg", 0.85));
          };
          img.onerror = reject;
          img.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

    // ── 🤖 Analisis otomatis pasca-upload: merk + style + kategori + caption ──
    const autoFillFromImage = async (src, { fileHint = "", palIn = null } = {}) => {
      const f0 = form;
      try {
        runAgent("brand"); runAgent("style"); runAgent("caption");
        const pal = palIn || (await analyzePalette(src));
        if (pal.length) setPalette(pal); else logAgent("img", "📸 Foto siap dianalisis lebih lanjut");
        let detectedColorway = f0.colorway;
        if (pal.length) {
          const names = [...new Set(pal.slice(0, 3).map(colorNameID))].join(" / ");
          detectedColorway = detectedColorway || names;
          if (names && !f0.colorway) setForm((f) => ({ ...f, colorway: names }));
          logAgent("img", `${names ? `🎨 Warna terdeteksi: ${names}` : "📸 Foto siap dianalisis lebih lanjut"}`);
        }
        const brandRes = await recognizeBrand({ imageUrl: src, nameHint: fileHint, palette: pal, useOcr: true });
        setBrandScan(brandRes);
        let slug = f0.brand_slug, detectedName = f0.name, detectedCat = f0.category;
        if (brandRes.candidates?.length) {
          const top = brandRes.candidates[0]; slug = top.slug;
          logAgent("brand", `🔎 Agen Pengenal Merk (${brandRes.method}): ${top.name} ${top.confidence}% — ${(top.matched || []).join(", ") || "warna foto"}`);
          if (top.confidence >= 60) setForm((f) => ({ ...f, brand_slug: top.slug }));
          if (!f0.name) {
            const modelKw = (top.matched || []).find((k) => k.toLowerCase() !== top.name.toLowerCase());
            if (modelKw) {
              detectedName = `${top.name} ${modelKw.replace(/\b\w/g, (c) => c.toUpperCase())}`;
              setForm((f) => ({ ...f, name: detectedName }));
            }
          }
        }
        const hay = `${brandRes.ocrText || ""} ${fileHint} ${detectedName}`.toLowerCase();
        if (/lari|running|kayano|marathon/.test(hay)) detectedCat = "Running";
        else if (/skate|old skool/.test(hay)) detectedCat = "Skate";
        else if (/chuck|converse|klasik|vintage/.test(hay)) detectedCat = "Klasik";
        else if (/compass|ventela|lokal/.test(hay)) detectedCat = "Lokal Indonesia";
        if (detectedCat !== f0.category) {
          setForm((f) => ({ ...f, category: detectedCat }));
          logAgent("meta", `🏷️ Agen Katalog: kategori disarankan "${detectedCat}" dari kata kunci terdeteksi`);
        }
        const brandName = brands.find((b) => b.slug === slug)?.name || slug;
        const styleRes = classifyStyle({ name: detectedName, brand: brandName, category: detectedCat, colorway: detectedColorway }, pal);
        setStyleScan(styleRes);
        let styleSlug = f0.style || "";
        if (styleRes[0]) {
          styleSlug = styleRes[0].slug;
          setForm((f) => ({ ...f, style: styleSlug }));
          logAgent("style", `🎨 Agen Pengenal Style: ${styleRes[0].emoji} ${styleRes[0].label} ${styleRes[0].confidence}% — ${styleRes[0].matched.join(", ")}`);
        }
        const caps = generateCaptions(
          { name: detectedName || fileHint || "Sneakers terbaru", brand: brandName, category: detectedCat, colorway: detectedColorway, material: f0.material, price: f0.price, original_price: f0.original_price, description: "", video_url: f0.video_url },
          styleRes[0] ? styleLabel(styleRes[0].slug) : undefined
        );
        setCaptionScan(caps);
        setForm((f) => ({ ...f, description: f.description || caps.description }));
        logAgent("caption", "📣 Agen Caption: caption IG/WA + judul marketplace dibuat dari hasil analisis semua agen");
        ["brand", "style", "caption"].forEach((a) => setAgentStatus((st) => ({ ...st, [a]: "done" })));
        showToast("🤖 Analisis AI selesai — kolom form terisi otomatis, periksa lalu simpan ke majalah");
        return { slug, styleSlug, caps };
      } catch (e) {
        console.warn("autoFillFromImage:", e);
        ["img", "brand", "style", "caption"].forEach((a) => setAgentStatus((st) => ({ ...st, [a]: st[a] === "run" ? "idle" : st[a] })));
        return null;
      }
    };

    const handleImageFile = async (file) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) { showToast("File harus berupa gambar ya 📸"); return; }
      try {
        runAgent("img");
        const dataUrl = await compressFile(file);
        uploadedFileRef.current = file;
        setForm((f) => ({ ...f, image_url: dataUrl }));
        const fileHint = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        if (agentsOn) { await autoFillFromImage(dataUrl, { fileHint }); }
        else {
          try {
            const pal = await analyzePalette(dataUrl);
            if (pal.length) { setPalette(pal); const names = [...new Set(pal.slice(0, 3).map(colorNameID))].join(" / "); if (names) setForm((f) => ({ ...f, colorway: f.colorway || names })); }
          } catch {}
          showToast("📸 Foto masuk — agen AI mati, isi keterangan secara manual ya");
        }
      } catch { showToast("Gagal membaca foto, coba gambar lain"); setAgentStatus((s2) => ({ ...s2, img: "idle" })); }
    };

    // ── ✨ Generator Gambar AI (Pollinations — gratis, tanpa API key) ──
    const STYLE_PROMPTS = {
      "Studio Catalog": "clean seamless studio background, soft shadow, centered product photography",
      "Street Editorial": "worn by a young model with street style outfit, urban city background, natural light, editorial magazine photo",
      "Lifestyle Action": "dynamic action shot on a city street, vibrant colors, motion energy",
      "Marketplace White": "pure white background, e-commerce marketplace product photo, sharp focus, no props",
    };
    const buildGenPrompt = (f = form) =>
      `${brandOf(f)} ${f.name || "sneakers"} ${f.category} shoes ${f.colorway || ""}, ${STYLE_PROMPTS[genStyle] || ""}, cinematic advertising product photography, dramatic soft studio lighting, shallow depth of field, premium clean background, ultra detailed`;
    // 🖼️ Rapikan bingkai foto upload TANPA mengubah produk: potong ruang kosong,
    // posisikan di tengah, ratakan bingkai dengan warna sudut asli. Piksel produk 1:1.
    const frameUploadedImage = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const natW = img.naturalWidth, natH = img.naturalHeight;
          if (!natW || !natH) { reject(new Error("ukuran foto tidak terbaca")); return; }
          const srcCanvas = document.createElement("canvas"); srcCanvas.width = natW; srcCanvas.height = natH;
          srcCanvas.getContext("2d").drawImage(img, 0, 0);
          // analisis ruang kosong pada salinan kecil (produk asli tidak disentuh)
          const scaleA = Math.min(1, 256 / Math.max(natW, natH));
          const aw = Math.max(1, Math.round(natW * scaleA)), ah = Math.max(1, Math.round(natH * scaleA));
          const ac = document.createElement("canvas"); ac.width = aw; ac.height = ah;
          const ax = ac.getContext("2d", { willReadFrequently: true });
          ax.drawImage(srcCanvas, 0, 0, aw, ah);
          const data = ax.getImageData(0, 0, aw, ah).data;
          const px = (x, y) => { const i = (y * aw + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
          const corners = [px(0, 0), px(aw - 1, 0), px(0, ah - 1), px(aw - 1, ah - 1)];
          const bg = corners.reduce((a, c) => [a[0] + c[0] / 4, a[1] + c[1] / 4, a[2] + c[2] / 4], [0, 0, 0]);
          const isBg = (x, y) => { const p = px(x, y); return Math.sqrt((p[0] - bg[0]) ** 2 + (p[1] - bg[1]) ** 2 + (p[2] - bg[2]) ** 2) < 30; };
          let minX = aw, minY = ah, maxX = -1, maxY = -1;
          for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
            if (!isBg(x, y)) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
          }
          let cropX = 0, cropY = 0, cropW = natW, cropH = natH;
          if (maxX >= 0) {
            const inv = 1 / scaleA;
            const padA = Math.max(2, Math.round(Math.max(maxX - minX, maxY - minY) * 0.06));
            cropX = Math.max(0, Math.floor((minX - padA) * inv));
            cropY = Math.max(0, Math.floor((minY - padA) * inv));
            cropW = Math.min(natW - cropX, Math.ceil((maxX - minX + 1 + padA * 2) * inv));
            cropH = Math.min(natH - cropY, Math.ceil((maxY - minY + 1 + padA * 2) * inv));
          }
          const side = Math.max(cropW, cropH);
          const out = document.createElement("canvas"); out.width = side; out.height = side;
          const ox = out.getContext("2d");
          ox.fillStyle = `rgb(${Math.round(bg[0])},${Math.round(bg[1])},${Math.round(bg[2])})`;
          ox.fillRect(0, 0, side, side);
          ox.drawImage(srcCanvas, cropX, cropY, cropW, cropH, Math.round((side - cropW) / 2), Math.round((side - cropH) / 2), cropW, cropH);
          resolve(out.toDataURL("image/jpeg", 0.96));
        } catch (e) { reject(e); }
      };
      img.onerror = reject;
      img.src = src;
    });
    // 🏪 Latar studio BARU dari foto upload: produk dipertahankan persis pikselnya
    // (hanya latar belakang yang diganti suasana studio etalase; warna mirip-latar
    // di dalam produk aman karena hanya latar yang tersambung ke tepi yang dibuang).
    const studioFromUpload = (src, style = "Studio Catalog") => new Promise((resolve, reject) => {
      const img = new Image();
      if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const natW = img.naturalWidth, natH = img.naturalHeight;
          if (!natW || !natH) { reject(new Error("ukuran foto tidak terbaca")); return; }
          const base = document.createElement("canvas"); base.width = natW; base.height = natH;
          const bx = base.getContext("2d", { willReadFrequently: true });
          bx.drawImage(img, 0, 0);
          const imageData = bx.getImageData(0, 0, natW, natH);
          const data = imageData.data;
          const cornerAvg = (cx0, cy0) => { let r = 0, g = 0, b = 0, n = 0; for (let y = cy0; y < cy0 + 6 && y < natH; y++) for (let x = cx0; x < cx0 + 6 && x < natW; x++) { const i = (y * natW + x) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; } return n ? [r / n, g / n, b / n] : [255, 255, 255]; };
          const cs = [cornerAvg(0, 0), cornerAvg(natW - 6, 0), cornerAvg(0, natH - 6), cornerAvg(natW - 6, natH - 6)];
          const bgc = cs.reduce((a, c) => [a[0] + c[0] / 4, a[1] + c[1] / 4, a[2] + c[2] / 4], [0, 0, 0]);
          const dist2 = (x, y) => { const i = (y * natW + x) * 4; let m = Infinity; for (const c of cs) { const dr = data[i] - c[0], dg = data[i + 1] - c[1], db = data[i + 2] - c[2]; const d2 = dr * dr + dg * dg + db * db; if (d2 < m) m = d2; } return m; };
          const T2 = 55 * 55;
          const seen = new Uint8Array(natW * natH);
          const stack = [];
          const pushIfBg = (x, y) => { const idx = y * natW + x; if (!seen[idx] && dist2(x, y) < T2) { seen[idx] = 2; stack.push(idx); } };
          for (let x = 0; x < natW; x++) { pushIfBg(x, 0); pushIfBg(x, natH - 1); }
          for (let y = 0; y < natH; y++) { pushIfBg(0, y); pushIfBg(natW - 1, y); }
          while (stack.length) {
            const idx = stack.pop(); if (seen[idx] === 1) continue; seen[idx] = 1;
            const x = idx % natW, y = (idx / natW) | 0;
            if (x > 0) pushIfBg(x - 1, y); if (x < natW - 1) pushIfBg(x + 1, y); if (y > 0) pushIfBg(x, y - 1); if (y < natH - 1) pushIfBg(x, y + 1);
          }
          let minX = natW, minY = natH, maxX = -1, maxY = -1;
          let keyed = 0;
          for (let y = 0; y < natH; y++) for (let x = 0; x < natW; x++) {
            const idx = y * natW + x; const i = idx * 4;
            if (seen[idx] === 1) {
              keyed++;
              const d = Math.sqrt(dist2(x, y));
              data[i + 3] = d < 20 ? 0 : d > 55 ? 255 : Math.round((d - 20) / 35 * 255);
            }
            if (data[i + 3] > 10) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
          }
          if (keyed / (natW * natH) < 0.12) logAgent("img", "ℹ️ Latar foto ini sulit dipisahkan otomatis (hanya terdeteksi sebagian kecil) — foto berlatar polos/seragam memberi hasil studio paling bersih");
          if (maxX < 0) { reject(new Error("produk tidak ditemukan")); return; }
          bx.putImageData(imageData, 0, 0);
          const cropW = maxX - minX + 1, cropH = maxY - minY + 1;
          const S = 1024;
          const out = document.createElement("canvas"); out.width = S; out.height = S;
          const ox = out.getContext("2d");
          const themes = {
            "Studio Catalog": ["#fdfaf3", "#eee3cf", "rgba(120,90,40,0.20)", "#fffdf6"],
            "Marketplace White": ["#ffffff", "#efefef", "rgba(0,0,0,0.16)", "#ffffff"],
            "Street Editorial": ["#3a3128", "#17120b", "rgba(0,0,0,0.45)", "#57493a"],
            "Lifestyle Action": ["#f9edda", "#ecd9bd", "rgba(140,90,30,0.22)", "#fff6e6"],
          };
          const th = themes[style] || themes["Studio Catalog"];
          const lg = ox.createLinearGradient(0, 0, 0, S);
          lg.addColorStop(0, th[3]); lg.addColorStop(0.55, th[0]); lg.addColorStop(1, th[1]);
          ox.fillStyle = lg; ox.fillRect(0, 0, S, S);
          const rg = ox.createRadialGradient(S / 2, S * 0.38, 60, S / 2, S * 0.38, S * 0.75);
          rg.addColorStop(0, "rgba(255,255,255,0.35)"); rg.addColorStop(1, "rgba(255,255,255,0)");
          ox.fillStyle = rg; ox.fillRect(0, 0, S, S);
          const scale = Math.min(880 / cropW, 880 / cropH, 1.25);
          const pw = Math.round(cropW * scale), ph = Math.round(cropH * scale);
          const pxX = Math.round((S - pw) / 2), pxY = Math.round(S * 0.76 - ph);
          ox.save();
          ox.shadowColor = th[2]; ox.shadowBlur = 42;
          ox.fillStyle = th[2];
          ox.beginPath(); ox.ellipse(S / 2, S * 0.76 + ph * 0.02, pw * 0.34, Math.max(10, ph * 0.045), 0, 0, Math.PI * 2); ox.fill();
          ox.restore();
          ox.drawImage(base, minX, minY, cropW, cropH, pxX, pxY, pw, ph);
          resolve(out.toDataURL("image/jpeg", 0.92));
        } catch (e) { reject(e); }
      };
      img.onerror = reject;
      img.src = src;
    });
    // 🤖 AI sungguhan (Gemini): membuat gambar etalase BARU dari foto upload dengan
    // instruksi eksplisit mempertahankan produk persis sama. Butuh kunci gratis
    // dari Google AI Studio (diisi di Pengaturan Toko, tersimpan hanya di perangkat).
    const geminiPost = async (model, key, body) => {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
      });
      const textBody = await res.text();
      let json = null;
      try { json = JSON.parse(textBody); } catch {}
      if (!res.ok) {
        const msg = json?.error?.message || textBody.slice(0, 180);
        const err = new Error(`Gemini HTTP ${res.status}: ${msg}`);
        err.status = res.status;
        throw err;
      }
      return json;
    };
    const geminiEditImage = async (src, prompt, key) => {
      let dataUrl = src;
      if (!src.startsWith("data:")) {
        const blob = await fetch(src).then((r) => r.blob());
        dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
      }
      const mime = (String(dataUrl).match(/^data:([^;]+);/) || [])[1] || "image/jpeg";
      const b64 = String(dataUrl).split(",")[1];
      if (!b64) throw new Error("foto tidak terbaca");
      const models = ["gemini-nano-banana-3", "gemini-nano-banana-2.1", "gemini-3.1-flash-image", "gemini-3-pro-image", "gemini-2.5-flash-image", "gemini-2.5-flash-image-preview"];
      let lastErr = null;
      let firstErr = null;
      for (const model of models) {
        try {
          const json = await geminiPost(model, key, {
            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
          });
          const parts = json?.candidates?.[0]?.content?.parts || [];
          const part = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
          if (part) {
            const d = part.inlineData?.data || part.inline_data?.data;
            const m = part.inlineData?.mimeType || part.inline_data?.mime_type || "image/png";
            return `data:${m};base64,${d}`;
          }
          const txt = parts.map((p) => p.text || "").join(" ").trim();
          throw new Error(txt ? "AI hanya menjawab teks: " + txt.slice(0, 160) : "Balasan AI tidak berisi gambar — coba lagi");
        } catch (e) {
          lastErr = e;
          if (!firstErr) firstErr = e;
          if (e.status !== 404 && e.status !== 403) throw e;
        }
      }
      throw firstErr || lastErr || new Error("Semua model gambar Gemini gagal");
    };
    const testGeminiKey = async (key) => {
      const textModels = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-2.5-flash"];
      let lastErr = null;
      let firstErr = null;
      for (const model of textModels) {
        try {
          const json = await geminiPost(model, key, { contents: [{ parts: [{ text: "Reply only: OK" }] }] });
          const txt = (json?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
          return txt || "(balasan kosong)";
        } catch (e) {
          lastErr = e;
          if (!firstErr) firstErr = e;
          if (e.status !== 404 && e.status !== 403) throw e;
        }
      }
      throw firstErr || lastErr || new Error("Semua model teks tidak tersedia untuk kunci ini");
    };
    const runGeminiKeyTest = async () => {
      const k = (cfgForm.geminiKey || "").trim();
      if (!k) { showToast("Isi kolom Kunci AI Gemini dulu ya"); return; }
      showToast("🔑 Menguji kunci ke Google AI…");
      try {
        const r = await testGeminiKey(k);
        showToast("✓ Kunci valid — Google menjawab: " + r);
        logAgent("img", "🔑 Tes kunci Gemini berhasil: " + r);
      } catch (e) {
        showToast("✗ Kunci bermasalah: " + e.message);
        logAgent("img", "🔑 Tes kunci Gemini gagal: " + e.message);
      }
    };

    const backgroundSignature = (src) => new Promise((resolve) => {
      const im = new Image();
      if (!src.startsWith("data:")) im.crossOrigin = "anonymous";
      im.onload = () => {
        try {
          const c = document.createElement("canvas"); c.width = c.height = 48;
          const x = c.getContext("2d", { willReadFrequently: true });
          x.drawImage(im, 0, 0, 48, 48);
          const d = x.getImageData(0, 0, 48, 48).data;
          const block = (x0, y0) => { let r = 0, g = 0, b = 0, n = 0; for (let yy = y0; yy < y0 + 6; yy++) for (let xx = x0; xx < x0 + 6; xx++) { const i = (yy * 48 + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n]; };
          resolve([block(0, 0), block(42, 0), block(0, 42), block(42, 42)]);
        } catch { resolve(null); }
      };
      im.onerror = () => resolve(null);
      im.src = src;
    });
    const generateImage = async (f = form, seed = genSeed) => {
      runAgent("img");
      const uploaded = f.image_url && f.image_url !== "__GENERATING__" ? f.image_url : "";
      const editPrompt = genPrompt.trim() || buildImagePrompt(
        { name: f.name, brand: brandOf(f), category: f.category, colorway: f.colorway, material: f.material },
        { style: genStyle, seed, strength: genStrength }
      );
      if (uploaded) {
        setGenBusy(true);
        const apiKey = ((config.geminiKey || cfgForm.geminiKey || "") + "").trim();
        if (apiKey) {
          if (!config.geminiKey && cfgForm.geminiKey) logAgent("img", "🔑 Memakai kunci yang baru diketik di Pengaturan (belum tersimpan — tekan “Simpan” di Pengaturan Toko agar permanen)");
          logAgent("img", "🤖 Agen Gambar AI (Gemini) membuat gambar etalase BARU dari foto Anda — produk diminta tetap persis sama, hanya adegan & latarnya yang baru…");
          try {
            let out = await geminiEditImage(uploaded, editPrompt, apiKey);
            let aiUnchanged = false;
            try {
              const before = await backgroundSignature(uploaded);
              const after = await backgroundSignature(out);
              const sameBg = before && after && before.every((c, i) => Math.hypot(c[0] - after[i][0], c[1] - after[i][1], c[2] - after[i][2]) < 26);
              if (sameBg) {
                logAgent("img", "🔍 Hasil AI latarnya masih mirip foto asli — diulang sekali dengan perintah ganti latar total…");
                const stronger = editPrompt + "\nCRITICAL: The previous attempt kept the original background. This time you MUST completely replace the entire background with a brand-new scene; no part of the original backdrop, wall or floor may remain visible. Keep only the product itself pixel-faithful.";
                out = await geminiEditImage(uploaded, stronger, apiKey);
                const after2 = await backgroundSignature(out);
                const stillSame = after2 && before.every((c, i) => Math.hypot(c[0] - after2[i][0], c[1] - after2[i][1], c[2] - after2[i][2]) < 26);
                if (stillSame) {
                  aiUnchanged = true;
                  logAgent("img", "🔍 AI tetap mempertahankan latar asli pada percobaan kedua — beralih ke latar studio otomatis");
                } else {
                  logAgent("img", "🔍 Percobaan kedua: latar berhasil berubah ✓");
                }
              } else {
                logAgent("img", "🔍 Hasil dicek: latar berhasil berubah ✓");
              }
            } catch {}
            if (!aiUnchanged) {
              setGenImg(out);
              logAgent("img", "📸 Gambar etalase baru dari AI selesai — periksa baik-baik hasil produknya, lalu klik “Pakai Gambar Ini” bila tetap sama persis");
              return out;
            }
          } catch (e) {
            logAgent("img", "⚠️ AI Gemini gagal (" + e.message + ") — beralih ke latar studio otomatis dari foto Anda");
            showToast("⚠️ AI Gemini gagal: " + e.message + " — dipakai latar studio otomatis");
          }
        }
        logAgent("img", "🏪 Agen Gambar membuat LATAR STUDIO BARU dari foto Anda — produk tetap persis sama (warna, logo, detail tidak diubah), hanya latarnya yang baru…");
        try {
          const out = await studioFromUpload(uploaded, genStyle);
          setGenImg(out);
          logAgent("img", "📸 Latar studio baru selesai — produk Anda tampil persis seperti aslinya di etalase baru, klik “Pakai Gambar Ini” untuk memasangnya");
          return out;
        } catch {
          try {
            const framed = await frameUploadedImage(uploaded);
            setGenImg(framed);
            logAgent("img", "🖼️ Latar otomatis tidak bisa dibuat untuk foto ini — bingkai foto asli dirapikan saja (produk tetap persis)");
            return framed;
          } catch {
            setGenImg(uploaded);
            logAgent("img", "📸 Foto asli dipakai apa adanya — produk tetap persis seperti foto Anda");
            return uploaded;
          }
        }
      }
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(buildGenPrompt(f))}?width=1024&height=1024&nologo=true&seed=${seed}`;
      setGenImg(url); setGenBusy(true);
      logAgent(null, "✨ Agen Gambar AI sedang melukis foto produk… (seed " + seed + ")");
      return url;
    };
    const useGeneratedImage = () => {
      if (!genImg) return;
      setForm((f) => ({ ...f, image_url: genImg }));
      logAgent("img", "📸 Agen Gambar: hasil generate AI dipasang sebagai foto produk");
      showToast("Gambar AI terpasang ✓ — klik Simpan agar tampil di Etalase");
    };

    // ── ✍️ Agen Copywriter: 3 varian deskripsi marketing ──
    const CAT_DESC = {
      Lifestyle: "gaya sehari-hari yang effortless namun tetap standout",
      Running: "performa lari yang ringan, stabil, dan menyerap benturan dengan baik",
      Skate: "grip papan dan daya tahan untuk sesi skate seharian",
      Klasik: "siluet legendaris yang tak lekang oleh waktu",
      "Lokal Indonesia": "kualitas buatan Indonesia yang membanggakan",
    };
    const genCopies = (f = form) => {
      const brand = brandOf(f), cat = CAT_DESC[f.category] || CAT_DESC.Lifestyle;
      const mat = f.material || "material pilihan yang awet";
      const cw = f.colorway || "warna elegan";
      const pricePart = f.price ? ` dengan harga ${formatIDR(Number(f.price))}` : "";
      const name = f.name || `Sneakers ${brand}`;
      return [
        `${name} dari ${brand} — pasangan sempurna untuk ${cat}. Dibalut ${mat} dengan colorway ${cw}, sepatu ini nyaman dipakai dari pagi sampai malam${pricePart}. Cocok dipadukan dengan outfit kasual maupun semi-formal. Dapatkan sekarang di SEPATUKITA!`,
        `Tampil beda dengan ${name}! Kolaborasi ${mat} dan desain khas ${brand} memberikan ${cat}. Colorway ${cw} mudah dipadukan dengan berbagai gaya${pricePart}. Stok terbatas — amankan ukuranmu sebelum kehabisan!`,
        `Editor's pick: ${name}. ${brand} menghadirkan ${cat} dalam balutan ${mat}. Warna ${cw} yang versatile membuatnya jadi andalan harian${pricePart}. Nyaman dari langkah pertama, percaya diri di setiap langkah berikutnya.`,
      ];
    };
    const runCopyAgent = (f = form) => {
      runAgent("copy");
      const vars = genCopies(f);
      setCopyVariants(vars);
      setForm((prev) => ({ ...prev, description: prev.description || vars[0] }));
      setStudioSection("teks");
      logAgent("copy", `✍️ Agen Copywriter membuat ${vars.length} varian deskripsi — klik varian untuk memakai`);
      showToast("✍️ Deskripsi siap — pilih variannya di tab Teks & Caption");
    };

    // ── 🎬 Agen Video: pastikan produk punya video review yang bisa diputar ──
    const runVideoAgent = async (f = form) => {
      runAgent("video");
      setStudioSection("simpan");
      const src = videoSource(f.video_url || "");
      if (src.kind !== "none" && src.externalUrl) {
        const canonical = normalizeVideoUrl(src.externalUrl, src.kind === "file" ? "file" : src.kind) || src.externalUrl;
        if (canonical !== f.video_url) setForm((prev) => ({ ...prev, video_url: canonical }));
        logAgent("video", src.isEmbed
          ? `🎬 Agen Video: video ${src.label} valid — akan diputar langsung di halaman produk`
          : `🎬 Agen Video: video ${src.label} tersimpan — tombol tonton membuka sumber aslinya`);
        showToast(`🎬 Video ${src.label} siap di halaman produk ✓`);
        return { ...f, video_url: canonical };
      }
      if (f.video_url) setForm((prev) => ({ ...prev, video_url: "" }));
      // cari berkas video produk ini di ☁️ Drive Aplikasi (folder videos/)
      let files = driveFiles;
      if (!files?.length) { try { files = await listDriveFiles(); } catch { files = []; } }
      const tokens = `${brandOf(f)} ${f.name || ""}`.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
      const vids = (files || []).filter((fl) => fl.kind === "video" || /\.(mp4|webm|mov|m4v)$/i.test(fl.name || ""));
      const match = vids.find((fl) => { const n = (fl.name || "").toLowerCase(); return tokens.length > 0 && tokens.every((t) => n.includes(t)); })
        || vids.find((fl) => { const n = (fl.name || "").toLowerCase(); return tokens.some((t) => n.includes(t)); });
      if (match?.url) {
        const url = normalizeVideoUrl(match.url);
        setForm((prev) => ({ ...prev, video_url: url }));
        setVideoKind("file");
        logAgent("video", `🎬 Agen Video: video ditemukan di Drive Aplikasi — "${match.name}"`);
        return { ...f, video_url: url };
      }
      logAgent("video", "🎬 Agen Video: belum ada video — pilih sumbernya di tab Data & Simpan (YouTube, TikTok, Drive, atau berkas video sendiri), atau unggah ke Drive Aplikasi dengan nama berisi merk & model (mis. \u201cnike-dunk-review.mp4\u201d) lalu jalankan lagi");
      showToast("🎬 Belum ada video — pilih sumbernya di Data & Simpan");
      return { ...f, video_url: "" };
    };

    // ── 🏷️ Agen Katalog: kategori, badge, slug, kata kunci ──
    const runMetaAgent = (f = form) => {
      runAgent("meta");
      const hay = `${f.name} ${f.description} ${f.category}`.toLowerCase();
      let cat = f.category;
      if (/lari|running|marathon|kayano|pegasus/.test(hay)) cat = "Running";
      else if (/skate|old skool|authentic/.test(hay)) cat = "Skate";
      else if (/chuck|converse|klasik|vintage|club c/.test(hay)) cat = "Klasik";
      else if (/compass|ventela|lokal|indonesia/.test(hay)) cat = "Lokal Indonesia";
      const price = Number(f.price) || 0, orig = Number(f.original_price) || 0;
      const pct = orig > price && price > 0 ? Math.round((1 - price / orig) * 100) : 0;
      const badge = pct >= 10 ? `-${pct}%` : cat === "Lokal Indonesia" && price > 0 && price < 500000 ? "LOKAL FAVORIT 🇮🇩" : "BARU";
      const slug = slugify(`${brandOf(f)} ${f.name}`);
      const tags = [...new Set([brandOf(f).toLowerCase(), cat.toLowerCase(), f.colorway.toLowerCase(), ...String(f.name).toLowerCase().split(/\s+/).filter((w) => w.length > 2), "sepatu", "sneakers"])].filter(Boolean);
      setForm((prev) => ({ ...prev, category: cat, badge }));
      logAgent("meta", `🏷️ Agen Katalog: kategori “${cat}”, badge “${badge}”, slug ${slug}, kata kunci: ${tags.join(", ")}`);
      return { ...f, category: cat, badge };
    };

    // ── 🚀 Orkestrasi: jalankan semua agen berurutan ──
    const runAllAgents = async () => {
      const f0 = { ...form };
      setAgentLog([]);
      logAgent(null, "🚀 Menjalankan semua agen untuk produk ini…");
      // 1) Agen Gambar
      runAgent("img");
      let f1 = f0;
      if (f0.image_url.startsWith("data:")) {
        const pal = await analyzePalette(f0.image_url);
        setPalette(pal);
        const names = pal.length ? [...new Set(pal.slice(0, 3).map(colorNameID))].join(" / ") : "";
        if (names) { setForm((p) => ({ ...p, colorway: p.colorway || names })); f1 = { ...f1, colorway: f1.colorway || names }; }
        logAgent("img", `${names ? `🎨 Warna terdeteksi dari foto: ${names}` : "📸 Foto berhasil dibaca"}`);
      } else if (f0.image_url) {
        const pal = await analyzePalette(f0.image_url);
        if (pal.length) setPalette(pal);
        logAgent("img", "📸 Foto dari tautan dipakai");
      } else {
        generateImage(f0);
        logAgent("img", "📸 Agen Gambar: tidak ada foto — membuat gambar AI (preview muncul di tab Gambar Etalase)");
        f1 = { ...f1, image_url: "__GENERATING__" };
      }
      await sleep(300);
      // 1b) Agen Pengenal Merk (kata kunci + palet; tanpa OCR agar pipeline tetap cepat)
      const brandRes = await runBrandAgent({ ...f1, description: f1.description || "" }, false);
      const fBrand = brandRes?.candidates?.[0] ? { ...f1, brand_slug: brandRes.candidates[0].slug } : f1;
      await sleep(250);
      // 1c) Agen Pembanding Harga (memakai merk hasil deteksi di atas)
      await runPriceAgent(fBrand);
      await sleep(250);
      // 1d) Agen Pengenal Style (memakai merk hasil deteksi)
      const styleRes = await runStyleAgent(fBrand);
      const fStyled = styleRes?.[0] ? { ...fBrand, style: styleRes[0].slug } : fBrand;
      await sleep(350);
      // 2) Agen Copywriter
      const vars = genCopies(f1);
      setCopyVariants(vars);
      if (!f1.description) setForm((p) => ({ ...p, description: vars[0] }));
      logAgent("copy", `✍️ Agen Copywriter: ${vars.length} varian deskripsi dibuat${f1.description ? " (deskripsi Anda dipertahankan)" : ""}`);
      await sleep(450);
      // 3) Agen Video
      const f2 = await runVideoAgent(fStyled);
      await sleep(450);
      // 4) Agen Katalog
      const fMeta = runMetaAgent({ ...f2, description: f2.description || vars[0] });
      await sleep(300);
      // 5) Agen Caption (dari hasil kerja semua agen di atas)
      await runCaptionAgent({ ...fMeta, brand: brands.find((b) => b.slug === (fStyled.brand_slug || fMeta.brand_slug))?.name || fMeta.brand, style: fStyled.style || fMeta.style || "" });
      await sleep(250);
      setStudioSection("simpan");
      logAgent(null, "✅ Semua agen selesai! Form terisi otomatis (merk, style, kategori, caption, video) — periksa di tab Data & Simpan, lalu klik “Simpan & Pasang di Etalase”. Caption siap disalin di tab Teks & Caption.");
      showToast("🤖 Semua agen AI selesai — periksa di Data & Simpan lalu simpan ke etalase");
    };

    const submit = async (e) => {
      e.preventDefault();
      if (!form.name || !form.price || !form.image_url) { showToast("Nama, harga, dan foto wajib diisi (upload foto / generate AI di AI Studio)"); return; }
      if (form.image_url === "__GENERATING__") { showToast("Gambar AI masih dibuat — tunggu preview-nya lalu klik “Pakai Gambar Ini”"); return; }
      setBusy(true);
      const brand = brands.find((b) => b.slug === form.brand_slug);
      const tags = [...new Set([brand?.name || form.brand_slug, form.category, form.colorway, ...form.name.split(/\s+/).filter((w) => w.length > 2)].filter(Boolean))];
      const detectedStyle = form.style || classifyStyle({ name: form.name, brand: brand?.name || form.brand_slug, category: form.category, material: form.material, colorway: form.colorway, description: form.description })[0]?.slug || "lifestyle";
      const row = {
        slug: slugify(form.name) + "-" + Date.now().toString().slice(-5),
        brand_slug: form.brand_slug, brand: brand?.name || form.brand_slug, brand_name: brand?.name || form.brand_slug,
        name: form.name, category: form.category, price: Number(form.price), original_price: Number(form.original_price) || null,
        image_url: form.image_url, gallery: [form.image_url],
        video_url: normalizeVideoUrl(form.video_url || ""),
        video_title: `Review ${form.name}`, description: form.description,
        material: form.material, colorway: form.colorway, tags,
        rating: 5.0, sold: 0, badge: form.badge || "BARU", style: detectedStyle, is_new: true, is_featured: false,
        sizes: [38, 39, 40, 41, 42, 43, 44, 45],
        uploaded_at: new Date().toISOString(),
      };
      if (isSupabaseConfigured) {
        // Foto dari formulir sederhana selalu dataURL → unggah dulu ke Drive Aplikasi.
        // Bila unggahan/sinkronisasi gagal, produk tetap disimpan lokal agar SELALU tampil di majalah.
        let finalImageUrl = row.image_url;
        if (row.image_url.startsWith("data:")) {
          const srcFile = dataUrlToFile(row.image_url, row.name + ".jpg") || uploadedFileRef.current;
          if (srcFile && srcFile.type?.startsWith("image/")) {
            try { const up = await uploadMediaToDrive(srcFile); if (up?.ok && up?.url) finalImageUrl = up.url; } catch {}
          }
        }
        const finalRow = { ...row, image_url: finalImageUrl, gallery: [finalImageUrl] };
        const clean = {
          name: row.name, slug: row.slug, category: row.category, price: row.price, original_price: row.original_price,
          image_url: finalImageUrl, gallery: [finalImageUrl],
          video_url: row.video_url, video_title: row.video_title, description: row.description,
          material: row.material, colorway: row.colorway, rating: row.rating, sold: 0,
          badge: row.badge, style: row.style, is_new: true, is_featured: false, is_active: true, sizes: row.sizes,
          brand_id: brand?.id || null, brand_name: row.brand_name,
        };
        const fromSimple = simpleSubmitRef.current; simpleSubmitRef.current = false;
        const finishToMagazine = (msg) => {
          setBusy(false);
          setForm(init); setPalette([]); setCopyVariants([]); setVideoFileName("");
          showToast(msg);
          if (fromSimple) { setQuery(""); setTab("home"); setSelected(null); window.scrollTo({ top: 0 }); }
        };
        const saveLocalFallback = (reason) => {
          const local = { ...finalRow, id: "local-" + Date.now() };
          ls.set("sk-custom-products", [local, ...ls.get("sk-custom-products", [])]);
          setProducts((cur) => [local, ...cur.filter((c) => c.slug !== row.slug)]);
          logAgent(null, "🏪 Produk dipasang di majalah (simpanan perangkat) — " + reason);
          finishToMagazine("✓ Produk tampil di majalah! 🎉 (tersimpan di perangkat)");
        };
        let res = { ok: false, error: "tidak ada respons" };
        try { res = await insertProduct(clean); } catch (e) { res = { ok: false, error: e.message }; }
        if (res.ok) {
          let np = { products: [] };
          try { np = await fetchProducts(); } catch {}
          const fetched = Array.isArray(np.products) ? np.products : [];
          const fetchedHas = fetched.some((p) => p.slug === row.slug);
          const optimistic = { ...finalRow, id: "local-opt-" + row.slug };
          setProducts((cur) => fetchedHas
            ? [...fetched, ...cur.filter((c) => String(c.id).startsWith("local-") && c.slug !== row.slug)]
            : [optimistic, ...fetched.filter((p) => p.slug !== row.slug), ...cur.filter((c) => String(c.id).startsWith("local-") && c.slug !== row.slug)]);
          mirrorToLocalCustoms([{ ...finalRow, id: "local-mirror-" + row.slug }]);
          logAgent(null, "🏪 Produk baru dipasang di majalah dari Supabase");
          finishToMagazine("✓ Produk tersimpan & tampil di sampul majalah! 🎉");
          return;
        }
        saveLocalFallback("sinkronisasi gagal: " + (res.error || "coba lagi"));
        return;
      }
      const local = { ...row, id: "local-" + Date.now() };
      const all = [local, ...ls.get("sk-custom-products", [])];
      const wroteOk = ls.set("sk-custom-products", all);
      setProducts((cur) => [local, ...cur]);
      setForm(init); setPalette([]); setCopyVariants([]); setVideoFileName(""); setBusy(false);
      logAgent(null, "🏪 Produk baru dipasang di Etalase (lokal) — buka tab Etalase untuk melihatnya");
      showToast(wroteOk ? "✓ Produk baru otomatis tampil di majalah 🎉 (mode lokal)" : "✓ Produk tampil sekarang 🎉 — ⚠️ penyimpanan perangkat penuh; pasang kunci Supabase agar tersimpan permanen di semua perangkat");
      if (simpleSubmitRef.current) { simpleSubmitRef.current = false; setQuery(""); setTab("home"); setSelected(null); window.scrollTo({ top: 0 }); }
    };

    const removeCustom = async (id) => {
      const target = products.find((p) => String(p.id) === String(id));
      const slug = target?.slug || String(id).replace(/^(local-opt-|local-mirror-|local-|db-)+/, "");
      ls.set("sk-custom-products", ls.get("sk-custom-products", []).filter((c) => c.slug !== slug && String(c.id) !== String(id)));
      setProducts((cur) => cur.filter((c) => c.slug !== slug));
      let dbId = target && !/^local-/.test(String(target.id)) && !/^db-/.test(String(target.id)) ? target.id : null;
      if (!dbId) { const row = products.find((p) => p.slug === slug && !/^local-/.test(String(p.id))); if (row) dbId = row.id; }
      if (dbId != null && isSupabaseConfigured) {
        const res = await deleteProduct(dbId);
        showToast(res.ok ? "🗑 Produk dihapus dari majalah & database" : "Dihapus dari perangkat; gagal dari database: " + res.error);
        return;
      }
      showToast("🗑 Produk dihapus dari majalah");
    };

    const statusPill = (s) =>
      s === "run" ? <span className="agent-status run">⚙ Berjalan…</span>
      : s === "done" ? <span className="agent-status done">✓ Selesai</span>
      : <span className="agent-status idle">Siaga</span>;

    const bulkPanel = (
<div className="bulk-panel">
            <h4>📦 Upload Massal — Banyak Foto Sekaligus</h4>
            <p className="hint">Pilih banyak foto produk sekaligus. Setiap foto dikenali merk, model, tipe & gayanya, lalu langsung dikelompokkan per style. Periksa isian tiap kartu, lengkapi harga, lalu simpan semuanya ke etalase dalam sekali klik.</p>
            <label className={`dropzone ${bulkDrag ? "over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setBulkDrag(true); }}
              onDragLeave={() => setBulkDrag(false)}
              onDrop={(e) => { e.preventDefault(); setBulkDrag(false); processBulkFiles(e.dataTransfer.files); }}>
              <input type="file" accept="image/*" multiple hidden onChange={(e) => { const picked = e.target.files; e.target.value = ""; processBulkFiles(picked); }} />
              <span className="dz-emoji">📦</span>
              <strong>Seret banyak foto ke sini, atau ketuk untuk memilih banyak foto</strong>
              <small>Semua foto dikenali satu per satu — merk, model, tipe, warna & style-nya terisi otomatis. Di HP: ketuk banyak foto sekaligus (centang biru), lalu ketuk <strong>Selesai</strong>.</small>
            </label>
            {bulkBusy && <p className="hint">⏳ {bulkProgress || "Memproses…"}</p>}
            {bulkItems.length > 0 && (() => {
              const groups = {};
              bulkItems.forEach((it) => { const k = it.style || "belum"; (groups[k] = groups[k] || []).push(it); });
              const included = bulkItems.filter((it) => it.status === "siap" && it.include).length;
              return (
                <>
                  {Object.entries(groups).map(([slug, items]) => {
                    const st = slug === "belum" ? { emoji: "❔", label: "Belum Terdeteksi" } : styleLabel(slug);
                    return (
                      <div key={slug} className="bulk-group">
                        <h5 className="bulk-group-title">{st.emoji} {st.label} <small>{items.length} produk</small></h5>
                        <div className="bulk-grid">
                          {items.slice(0, 300).map((it) => (
                            <div key={it.id} className={`bulk-card ${it.status === "tersimpan" ? "saved" : ""}`}>
                              {it.preview ? <img src={it.preview} alt={it.name} className="bulk-thumb" /> : <div className="bulk-thumb placeholder">📸</div>}
                              <div className="bulk-fields">
                                <label className="bulk-check"><input type="checkbox" checked={it.include} disabled={it.status !== "siap"} onChange={(e) => updateBulkItem(it.id, { include: e.target.checked })} /> {it.status === "tersimpan" ? "✓ Tersimpan" : it.status === "memproses" ? "⏳ Mengenali…" : it.status === "gagal" ? "⚠️ Gagal" : "Siap dipajang"}</label>
                                <input value={it.name} onChange={(e) => updateBulkItem(it.id, { name: e.target.value })} placeholder="Nama produk" />
                                <select value={it.brand_slug} onChange={(e) => updateBulkItem(it.id, { brand_slug: e.target.value })}>
                                  <option value="">Pilih merk…</option>
                                  {brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
                                </select>
                                <select value={it.category} onChange={(e) => updateBulkItem(it.id, { category: e.target.value })}>
                                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                </select>
                                <select value={it.style} onChange={(e) => updateBulkItem(it.id, { style: e.target.value })}>
                                  <option value="">Style otomatis…</option>
                                  {STYLES.map((st2) => <option key={st2.slug} value={st2.slug}>{st2.emoji} {st2.label}</option>)}
                                </select>
                                <input value={it.colorway} onChange={(e) => updateBulkItem(it.id, { colorway: e.target.value })} placeholder="Warna / colorway" />
                                <input type="number" value={it.price} onChange={(e) => updateBulkItem(it.id, { price: e.target.value })} placeholder="Harga (Rp) — wajib diisi" />
                                <input value={it.badge} onChange={(e) => updateBulkItem(it.id, { badge: e.target.value })} placeholder="Badge (BARU)" />
                                <input value={it.video_url} onChange={(e) => updateBulkItem(it.id, { video_url: e.target.value })} placeholder="Link video review — YouTube/TikTok/Drive/MP4 (opsional)" />
                                <small className="bulk-note">{it.note}</small>
                                <button type="button" className="chip small-chip bulk-caption-btn" onClick={() => { const b = brands.find((x) => x.slug === it.brand_slug); const sl = it.style || classifyStyle({ name: it.name, brand: b?.name || it.brand_slug, category: it.category, colorway: it.colorway, material: it.material })[0]?.slug || "lifestyle"; updateBulkItem(it.id, { caption: generateCaptions({ ...it, brand: b?.name || it.brand_slug }, styleLabel(sl)) }); showToast("📣 Caption produk ini siap di kartunya"); }}>📣 Buatkan Caption</button>
                                {it.caption && <><pre className="bulk-caption">{it.caption.whatsapp}</pre><button type="button" className="chip small-chip" onClick={() => copyText(it.caption.whatsapp, "Caption")}>Salin Caption</button></>}
                              </div>
                              <button type="button" className="bulk-remove" onClick={() => removeBulkItem(it.id)} title="Hapus dari daftar">🗑</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <div className="ai-row">
                    <button type="button" className="btn-primary small" disabled={bulkBusy || included === 0} onClick={saveBulkAll}>🎉 Simpan Semua ke Majalah ({included})</button>
                    <button type="button" className="chip" onClick={() => { setQuery(""); setTab("home"); setSelected(null); window.scrollTo({ top: 0 }); }}>📖 Lihat di Majalah</button>
                    <button type="button" className="chip" disabled={bulkBusy} onClick={() => setBulkItems([])}>🧹 Bersihkan Daftar</button>
                  </div>
                </>
              );
            })()}
          </div>
    );

    return (
      <section className="page simple-admin">
        <button type="button" className="simple-back" onClick={() => { setQuery(""); setTab("home"); setSelected(null); window.scrollTo({ top: 0 }); }}>← Kembali ke Majalah</button>
        <h2 className="section-title">Tambah Sepatu ke Majalah <small>1 · 2 · 3 — selesai!</small></h2>

        <form className="simple-form" onSubmit={(e) => { simpleSubmitRef.current = true; submit(e); }}>
          <div className="simple-step">
            <span className="simple-step-no">1</span>
            <div className="simple-step-body">
              <strong>📸 Masukkan foto sepatunya</strong>
              <div className="simple-photo-row">
                <button type="button" className="btn-primary large-btn" onClick={() => document.getElementById("simple-photo-input")?.click()}>{form.image_url ? "📷 Ganti Foto" : "📷 Ambil Foto / Pilih dari Galeri"}</button>
                <input id="simple-photo-input" type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; handleImageFile(f); }} />
                {form.image_url ? <img className="simple-photo-thumb" src={form.image_url} alt="Foto sepatu" /> : <span className="hint">Foto sepatunya belum ada</span>}
              </div>
              <label className="agents-toggle">
                <input type="checkbox" checked={agentsOn} onChange={(e) => setAgentsOn(e.target.checked)} />
                <span>🤖 <strong>Bantu otomatis dengan Multi-Agen AI</strong> <small>{agentsOn ? "(nyala — merk, warna, style & caption terisi sendiri dari foto)" : "(mati — isi semua keterangan sendiri)"}</small></span>
              </label>
            </div>
          </div>

          <div className="simple-step">
            <span className="simple-step-no">2</span>
            <div className="simple-step-body">
              <strong>✏️ Tulis keterangan sepatunya</strong>
              <div className="simple-fields">
                <label>Nama sepatu<input type="text" placeholder="contoh: Air Zoom Merah" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></label>
                <label>Harga (Rp)<input type="number" inputMode="numeric" placeholder="contoh: 350000" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} /></label>
                <label>Deskripsi singkat<textarea rows="3" placeholder="contoh: Ringan, nyaman dipakai jalan-jalan. Warna merah, bahan kain." value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></label>
                <label>🔗 Link video sepatunya (boleh kosong)<input type="url" inputMode="url" placeholder="Tempel link YouTube / TikTok / Drive di sini" value={form.video_url} onChange={(e) => setForm((f) => ({ ...f, video_url: e.target.value }))} /></label>
              </div>
            </div>
          </div>

          <div className="simple-step">
            <span className="simple-step-no">3</span>
            <div className="simple-step-body">
              <strong>🎉 Lihat sepatunya di majalah!</strong>
              <p className="hint">Cek sekali lagi foto, nama, dan harganya. Kalau sudah benar, tekan tombol besar di bawah ini.</p>
              <button type="submit" className="btn-primary huge-btn" disabled={busy}>{busy ? "⏳ Menyimpan…" : "🎉 Tampilkan di Majalah!"}</button>
            </div>
          </div>
        </form>

        <section className="bulk-showcase">
          <div className="bulk-showcase-head">
            <div>
              <strong>📦 Katalognya ribuan? Tambahkan dalam jumlah banyak sekaligus!</strong>
              <p className="hint">Sekali pilih banyak foto — merk, nama, warna &amp; style dikenali otomatis dan dikelompokkan. Lengkapi harga tiap kartu, lalu simpan semuanya ke majalah dalam sekali klik.</p>
            </div>
            <button type="button" className="btn-primary large-btn" onClick={() => { const nextOpen = !showBulk; setShowBulk(nextOpen); if (nextOpen) setTimeout(() => document.getElementById("bulk-massal-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80); }}>{showBulk ? "▲ Sembunyikan Upload Massal" : "📦 Buka Upload Massal"}</button>
          </div>
          {showBulk && <div id="bulk-massal-panel">{bulkPanel}</div>}
        </section>

        <div className="advanced-toggle">
          <button type="button" className="chip" onClick={() => setShowAdvanced((v) => !v)}>{showAdvanced ? "▲ Sembunyikan Pengaturan Lanjutan" : "▼ Pengaturan Lanjutan (AI Studio, Pesanan, Toko)"}</button>
        </div>

        {showAdvanced && (<>
        <div className="ai-studio">
          <div className="ai-head">
            <div>
              <h3>🤖 AI Studio — Multi-Agen Pembuat Produk</h3>
              <p>Empat langkah sederhana: <strong>1)</strong> unggah foto (satu atau banyak sekaligus), <strong>2)</strong> biarkan agen membantu mengisi data, <strong>3)</strong> buat gambar etalase bila perlu, <strong>4)</strong> lengkapi data lalu simpan. Hanya satu kelompok yang terbuka dalam satu waktu agar halaman tetap ringkas.</p>
            </div>
            <button type="button" className="btn-ai-run" onClick={runAllAgents}>🚀 Jalankan Semua Agen</button>
            <label className="agents-toggle agents-toggle-inline">
              <input type="checkbox" checked={agentsOn} onChange={(e) => setAgentsOn(e.target.checked)} />
              <span>🤖 Agen otomatis saat foto dimasukkan <small>({agentsOn ? "nyala" : "mati"})</small></span>
            </label>
          </div>

          <div className="studio-tabs" role="tablist" aria-label="Kelompok AI Studio">
            {[["foto", "📸 Foto Produk"], ["bantu", "🤖 Bantu Otomatis"], ["gambar", "✨ Gambar Etalase"], ["teks", "✍️ Teks & Caption"], ["simpan", "💾 Data & Simpan"]].map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={studioSection === key} className={`studio-tab ${studioSection === key ? "on" : ""}`} onClick={() => setStudioSection(key)}>{label}{key === "bantu" && bulkItems.length > 0 ? ` (${bulkItems.length})` : ""}</button>
            ))}
          </div>

          {studioSection === "foto" && (
            <>
<div className="ai-panel">
              <h4>📸 1 · Foto Produk</h4>
              <label className={`dropzone ${dragOver ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); handleImageFile(e.dataTransfer.files?.[0]); }}>
                <input type="file" accept="image/*" hidden onChange={(e) => handleImageFile(e.target.files?.[0])} />
                <span className="dz-emoji">📸</span>
                <strong>Seret & letakkan foto di sini, atau ketuk untuk memilih</strong>
                <small>Foto otomatis dikompres, dikenali warnanya secara otomatis, dan tampil di <strong>Etalase</strong> begitu produk disimpan.</small>
              </label>
              {form.image_url.startsWith("data:") && <img className="upload-thumb" src={form.image_url} alt="Foto upload" />}
{palette.length > 0 && (
                <div>
                  <span className="chip-label">Palet warna terdeteksi:</span>
                  <div className="palette-row">
                    {palette.map((hex) => (
                      <button key={hex} type="button" className="palette-chip" onClick={() => { setForm((f) => ({ ...f, colorway: colorNameID(hex) })); showToast("Colorway diisi: " + colorNameID(hex)); }}>
                        <span style={{ background: hex }} />{hex}<small>{colorNameID(hex)}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {(brandScan?.candidates?.[0] || styleScan?.[0] || captionScan || priceScan) && (
                <div className="studio-hints">
                  <span className="chip-label">🔎 Hasil analisis foto:</span>
                  {brandScan?.candidates?.[0] && <button type="button" className="chip small-chip" onClick={() => setStudioSection("bantu")}>Merk: {brandScan.candidates[0].name} ({brandScan.candidates[0].confidence}%) — lihat detail</button>}
                  {styleScan?.[0] && <button type="button" className="chip small-chip" onClick={() => setStudioSection("bantu")}>{styleScan[0].emoji} {styleScan[0].label} — lihat detail</button>}
                  {priceScan && <button type="button" className="chip small-chip" onClick={() => setStudioSection("bantu")}>💰 Pembanding harga — lihat</button>}
                  {captionScan && <button type="button" className="chip small-chip" onClick={() => setStudioSection("teks")}>📣 Caption siap — lihat & salin</button>}
                </div>
              )}
            </div>
{bulkPanel}
            </>
          )}

          {studioSection === "bantu" && (
            <>
<div className="agent-grid compact">
            <div className="agent-card">
              <span className="agent-emoji">📸</span><strong>Agen Gambar</strong>
              {statusPill(agentStatus.img)}
              <small>Latar studio baru dari foto + generator gambar AI</small>
              <button type="button" onClick={() => { setStudioSection("gambar"); generateImage(); }}>{form.image_url && form.image_url !== "__GENERATING__" ? "🏪 Latar Studio Baru dari Foto" : "✨ Generate Gambar AI"}</button>
            </div>
            <div className="agent-card">
              <span className="agent-emoji">✍️</span><strong>Agen Copywriter</strong>
              {statusPill(agentStatus.copy)}
              <small>3 varian deskripsi marketing siap pakai</small>
              <button type="button" onClick={() => runCopyAgent()}>✍️ Buatkan Deskripsi</button>
            </div>
            <div className="agent-card">
              <span className="agent-emoji">🎬</span><strong>Agen Video</strong>
              {statusPill(agentStatus.video)}
              <small>Periksa video review: YouTube, TikTok, Drive, atau berkas sendiri</small>
              <button type="button" onClick={() => runVideoAgent()}>🎬 Siapkan Video</button>
            </div>
            <div className="agent-card">
              <span className="agent-emoji">🏷️</span><strong>Agen Katalog</strong>
              {statusPill(agentStatus.meta)}
              <small>Kategori, badge diskon, slug & kata kunci SEO</small>
              <button type="button" onClick={() => runMetaAgent()}>🏷️ Optimalkan Produk</button>
            </div>
            <div className="agent-card">
              <span className="agent-emoji">🔎</span><strong>Agen Pengenal Merk</strong>
              {statusPill(agentStatus.brand)}
              <small>Kenali merk dari logo & tulisan pada foto, nama produk, dan warna foto</small>
              <button type="button" onClick={() => runBrandAgent()}>🔎 Kenali Merk dari Gambar</button>
            </div>
            <div className="agent-card">
              <span className="agent-emoji">💰</span><strong>Agen Pembanding Harga</strong>
              {statusPill(agentStatus.price)}
              <small>Harga pasar di marketplace + pembanding katalog sendiri</small>
              <button type="button" onClick={() => runPriceAgent()}>💰 Cari Harga Pembanding</button>
            </div>
            <div className="agent-card">
              <span className="agent-emoji">🎨</span><strong>Agen Pengenal Style</strong>
              {statusPill(agentStatus.style)}
              <small>Kelompokkan gaya: Lifestyle, Running, Skate, Klasik, Lokal, dll</small>
              <button type="button" onClick={() => runStyleAgent()}>🎨 Kenali Style Produk</button>
            </div>
            <div className="agent-card">
              <span className="agent-emoji">📣</span><strong>Agen Caption</strong>
              {statusPill(agentStatus.caption)}
              <small>Caption IG/WA + judul marketplace dari hasil semua agen — siap salin & bagikan</small>
              <button type="button" onClick={() => runCaptionAgent()}>📣 Buatkan Caption</button>
            </div>
          </div>
              <div className="ai-panel agent-results">
                <h4>🔎 Hasil Bantu Otomatis</h4>
{brandBusy && <p className="hint">🔎 Agen Pengenal Merk sedang membaca logo & tulisan pada foto…</p>}
              {brandScan && (
                <div className="brand-scan-result">
                  <span className="chip-label">🔎 Hasil Pengenal Merk ({brandScan.method}) — ketuk untuk memakai:</span>
                  {brandScan.ocrText && <p className="ocr-text">Teks terdeteksi pada gambar: “{brandScan.ocrText.replace(/\s+/g, " ").slice(0, 180)}”</p>}
                  {brandScan.candidates.length ? brandScan.candidates.map((c) => (
                    <button key={c.slug} type="button" className="brand-candidate" onClick={() => { setForm((p2) => ({ ...p2, brand_slug: c.slug })); showToast(`Merk diisi: ${c.name} ✓`); logAgent("brand", `✅ Merk dipilih manual: ${c.name} (${c.confidence}%)`); }}>
                      <span className="conf-bar"><i style={{ width: c.confidence + "%" }} /></span>
                      <strong>{c.name}</strong><small>{c.confidence}% · {(c.matched || []).join(", ") || "warna foto"}</small>
                    </button>
                  )) : <p className="hint">Merk tidak dikenali dari gambar ini — coba foto yang lebih jelas (logo/merk terlihat) atau gambar hasil generate, lalu isi merk manual.</p>}
                </div>
              )}
{styleScan && styleScan.length > 0 && (
                <div className="brand-scan-result">
                  <span className="chip-label">🎨 Hasil Pengenal Style — ketuk untuk memakai:</span>
                  {styleScan.slice(0, 4).map((st) => (
                    <button key={st.slug} type="button" className="brand-candidate" onClick={() => { setForm((p2) => ({ ...p2, style: st.slug })); showToast(`Style diisi: ${st.label} ✓`); logAgent("style", `✅ Style dipilih manual: ${st.label} (${st.confidence}%)`); }}>
                      <span className="conf-bar"><i style={{ width: st.confidence + "%" }} /></span>
                      <strong>{st.emoji} {st.label}</strong><small>{st.confidence}% · {(st.matched || []).join(", ")}</small>
                    </button>
                  ))}
                </div>
              )}
{priceScan && (
                <div className="brand-scan-result">
                  <span className="chip-label">💰 Hasil Agen Pembanding Harga — kata kunci: “{priceScan.query}”</span>
                  {priceScan.bench.count > 0 ? (
                    <p className="hint">Di katalog kita: <strong>{priceScan.bench.count} produk serupa</strong>, harga {formatIDR(priceScan.bench.min)} – {formatIDR(priceScan.bench.max)} (harga tengah <strong>{formatIDR(priceScan.bench.median)}</strong>){priceScan.bench.position ? ` · produk ini ${priceScan.bench.position}` : ""}.</p>
                  ) : <p className="hint">Belum ada produk katalog yang serupa untuk dibandingkan.</p>}
                  <div className="compare-grid">
                    {priceScan.links.map((m) => (
                      <a key={m.name} className="compare-source" href={m.url} target="_blank" rel="noreferrer" title={m.desc}><span>{m.emoji}</span>{m.name}<small>↗</small></a>
                    ))}
                  </div>
                  <p className="hint">Klik sumber untuk melihat harga pasar terkini (berubah-ubah; belum tentu termasuk ongkir/promo).</p>
                </div>
              )}
                {!brandScan && !styleScan?.[0] && !priceScan && <p className="hint">Hasil agen tampil di sini. Klik “🚀 Jalankan Semua Agen” di atas, atau jalankan agen satu per satu dari kartu di atas.</p>}
              </div>
<div className="ai-log">
            <strong>📟 Log Aktivitas Agen</strong>
            {agentLog.length === 0 ? <p>Belum ada aktivitas. Klik “🚀 Jalankan Semua Agen” atau gunakan tombol pada kartu agen.</p>
              : agentLog.map((l, i) => <div key={i}>{l}</div>)}
          </div>
            </>
          )}

          {studioSection === "gambar" && (
            <>
<div className="ai-panel">
              <h4>✨ Generator Gambar AI</h4>
              <p className="ai-prompt-box">{buildGenPrompt(form)}</p>
              <div className="form-2col">
                <label>Gaya gambar<select value={genStyle} onChange={(e) => setGenStyle(e.target.value)}>
                  {Object.keys(STYLE_PROMPTS).map((s) => <option key={s}>{s}</option>)}
                </select></label>
                <label>Seed (angka ajaib)<input type="number" value={genSeed} onChange={(e) => setGenSeed(Number(e.target.value))} /></label>
              </div>
              <div className="ai-row" style={{ alignItems: "center" }}>
                <span className="chip-label">Perubahan latar:</span>
                {[["subtle", "🌫️ Latar Rapi"], ["studio", "🏪 Studio Baru Total"], ["cinematic", "🎬 Sinematik Penuh"]].map(([v, l]) => (
                  <button key={v} type="button" className={`chip small-chip ${genStrength === v ? "on" : ""}`} onClick={() => setGenStrength(v)}>{l}</button>
                ))}
              </div>
              <label>✍️ Prompt gambar <small style={{ color: "var(--ink-soft)" }}>(kosong = Agen Prompt menyusun otomatis dari data produk & gaya)</small>
                <textarea className="gen-prompt" rows="5" value={genPrompt} onChange={(e) => setGenPrompt(e.target.value)}
                  placeholder={buildImagePrompt({ name: form.name, brand: brandOf(form), category: form.category, colorway: form.colorway, material: form.material }, { style: genStyle, seed: genSeed, strength: genStrength })} />
              </label>
              <div className="ai-row">
                <button type="button" className="chip small-chip" onClick={() => { setGenPrompt(buildImagePrompt({ name: form.name, brand: brandOf(form), category: form.category, colorway: form.colorway, material: form.material }, { style: genStyle, seed: genSeed })); showToast("✍️ Prompt dibuat dari data produk — ubah seperlunya lalu Generate"); }}>✨ Buatkan Prompt dari Produk</button>
                <button type="button" className="chip small-chip" onClick={() => { const sd = Math.floor(Math.random() * 99999); setGenSeed(sd); setGenPrompt(buildImagePrompt({ name: form.name, brand: brandOf(form), category: form.category, colorway: form.colorway, material: form.material }, { style: genStyle, seed: sd, strength: genStrength })); }}>🎲 Prompt Acak</button>
              </div>
              <div className="ai-row">
                <button type="button" className="btn-primary small" onClick={() => generateImage()}>{form.image_url && form.image_url !== "__GENERATING__" ? "🏪 Latar Studio Baru dari Foto" : "✨ Generate Gambar"}</button>
                <button type="button" className="chip" onClick={() => { const s = Math.floor(Math.random() * 99999); setGenSeed(s); generateImage(form, s); }}>🎲 Gambar Ulang</button>
              </div>
              {form.image_url && form.image_url !== "__GENERATING__" && <p className="hint">📸 Foto upload terdeteksi — generator membuat LATAR STUDIO BARU untuk etalase dari foto ini (pilih gayanya di "Gaya gambar" atas). Produknya tidak diubah sama sekali: warna, logo, dan detail tetap persis seperti foto Anda — yang baru hanya latar belakangnya. Kosongkan foto bila ingin gambar AI murni dari teks.</p>}
              {form.image_url && form.image_url !== "__GENERATING__" && !config.geminiKey && <p className="hint">🤖 Mau AI sungguhan yang membuat adegan baru? Isi kunci Gemini gratis di Pengaturan Toko (bawah) — tanpa kunci dipakai latar studio otomatis dari foto Anda.</p>}
              {genBusy && <p className="hint">⏳ AI sedang bekerja… beberapa detik ya.</p>}
              {genImg && (
                <div className="gen-preview">
                  <img src={genImg} alt="Hasil generate AI"
                    onLoad={() => { setGenBusy(false); logAgent("img", "📸 Agen Gambar: hasil selesai dibuat — klik “Pakai Gambar Ini” untuk memasangnya"); }}
                    onError={() => { setGenBusy(false); logAgent("img", "⚠️ Agen Gambar: generator AI gagal dimuat (internet?) — silakan upload foto manual"); showToast("Generator AI gagal dimuat — coba upload foto"); }} />
                  <button type="button" className="btn-primary small" onClick={useGeneratedImage}>📸 Pakai Gambar Ini ke Produk</button>
                </div>
              )}
            </div>
            </>
          )}

          {studioSection === "teks" && (
            <div className="ai-panel">
              <h4>✍️ Teks & Caption</h4>
              <p className="hint" style={{ marginTop: 0 }}>Deskripsi dan caption untuk produk yang sedang diisi. Klik “📣 Buatkan Caption” / “✍️ Buatkan Deskripsi” di tab Bantu Otomatis, atau otomatis setelah upload foto.</p>
{copyVariants.length > 0 && (
                <div>
                  <span className="chip-label">Varian deskripsi dari Agen Copywriter (klik untuk pakai):</span>
                  {copyVariants.map((v, i) => (
                    <button key={i} type="button" className="copy-variant" onClick={() => { setForm((f) => ({ ...f, description: v })); showToast("Deskripsi varian " + (i + 1) + " dipakai ✓"); }}>{v}</button>
                  ))}
                </div>
              )}
{captionScan && (
                <div className="brand-scan-result">
                  <span className="chip-label">📣 Caption dari Agen Caption — klik untuk menyalin:</span>
                  <div className="caption-variant"><strong>Instagram:</strong><pre>{captionScan.instagram}</pre><button type="button" className="chip small-chip" onClick={() => copyText(captionScan.instagram, "Caption Instagram")}>Salin Caption IG</button></div>
                  <div className="caption-variant"><strong>WhatsApp / Katalog:</strong><pre>{captionScan.whatsapp}</pre><button type="button" className="chip small-chip" onClick={() => copyText(captionScan.whatsapp, "Caption WhatsApp")}>Salin Caption WA</button></div>
                  <div className="caption-variant"><strong>Judul Marketplace:</strong><pre>{captionScan.marketplace}</pre><button type="button" className="chip small-chip" onClick={() => copyText(captionScan.marketplace, "Judul marketplace")}>Salin Judul</button></div>
                  <div className="ai-row"><button type="button" className="chip small-chip" onClick={() => { setForm((p2) => ({ ...p2, description: captionScan.description })); showToast("Deskripsi produk diisi dari caption ✓"); }}>Pakai sebagai Deskripsi Produk</button></div>
                </div>
              )}
              {!captionScan && copyVariants.length === 0 && <p className="hint">Belum ada teks — jalankan Agen Caption / Copywriter di tab Bantu Otomatis.</p>}
            </div>
          )}

          {studioSection === "simpan" && (
            <>
<form className="admin-form" onSubmit={submit}>
            <h3>➕ Tambah Produk Baru → Otomatis ke Etalase 🏪</h3>
            <label>Nama produk *<input value={form.name} onChange={set("name")} placeholder="cth. Nike Air Max Pulse" required /></label>
            <div className="form-2col">
              <label>Merk<select value={form.brand_slug} onChange={set("brand_slug")}>{brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label>
              <label>Kategori<select value={form.category} onChange={set("category")}>{CATEGORIES.filter(c => c !== "Semua").map((c) => <option key={c}>{c}</option>)}</select></label>
            </div>
            <div className="form-2col">
              <label>Harga (Rp) *<input type="number" min="0" value={form.price} onChange={set("price")} placeholder="1499000" required /></label>
              <label>Harga coret (Rp)<input type="number" min="0" value={form.original_price} onChange={set("original_price")} placeholder="1799000" /></label>
            </div>
            <div className="form-2col">
              <label>Material<input value={form.material} onChange={set("material")} placeholder="cth. Kulit + mesh" /></label>
              <label>Colorway / Warna<input value={form.colorway} onChange={set("colorway")} placeholder="cth. Hitam / Gum" /></label>
            </div>
            <label>Badge etalase<input value={form.badge} onChange={set("badge")} placeholder="BARU / -20% / LOKAL FAVORIT 🇮🇩" /></label>
            <label>Style (gaya produk)<select value={form.style} onChange={set("style")}>
              <option value="">Otomatis — deteksi Agen Style</option>
              {STYLES.map((st) => <option key={st.slug} value={st.slug}>{st.emoji} {st.label}</option>)}
            </select></label>
            <label>URL Foto Produk *<input value={form.image_url} onChange={set("image_url")} placeholder="https://… — atau upload / generate di AI Studio di atas" required /></label>
            <div className="video-source-field">
              <span className="chip-label">🎬 Video Review Produk</span>
              <div className="video-source-options" role="radiogroup" aria-label="Sumber video review">
                {[["youtube", "▶️ YouTube"], ["tiktok", "🎵 TikTok"], ["drive", "☁️ Google Drive"], ["link", "🔗 Tautan Lain"], ["file", "📁 Berkas Sendiri"]].map(([v, l]) => (
                  <button key={v} type="button" className={`chip small-chip ${videoKind === v ? "on" : ""}`} onClick={() => setVideoKind(v)}>{l}</button>
                ))}
              </div>
              {videoKind === "file" ? (
                <>
                  <label className="chip drive-upload">🎬 Pilih Berkas Video<input type="file" accept="video/*,.mp4,.webm,.mov,.m4v" hidden disabled={videoBusy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; handleOwnVideoFile(f); }} /></label>
                  {videoBusy && <span className="hint">⏳ Menyiapkan video…</span>}
                  {videoFileName && !videoBusy && <span className="hint">📁 {videoFileName}</span>}
                  <small className="hint">Tersimpan di Drive Aplikasi bila database terhubung; tanpa database, berkas kecil (maks ±2,5 MB) dipasang langsung.</small>
                </>
              ) : (
                <label>{videoKind === "youtube" ? "Link YouTube" : videoKind === "tiktok" ? "Link TikTok" : videoKind === "drive" ? "Link Google Drive" : "Link video"}
                  <input value={form.video_url} onChange={(e) => { setForm((f) => ({ ...f, video_url: e.target.value })); setVideoFileName(""); }}
                    placeholder={videoKind === "youtube" ? "https://www.youtube.com/watch?v=… atau youtu.be/…" : videoKind === "tiktok" ? "https://www.tiktok.com/@akun/video/… atau vm.tiktok.com/…" : videoKind === "drive" ? "https://drive.google.com/file/d/…" : "https://… (YouTube, TikTok, Vimeo, Drive, atau .mp4)"} />
                </label>
              )}
              {form.video_url && (() => { const s = videoSource(form.video_url); return s.kind !== "none" ? <p className="hint">Sumber terdeteksi: <strong>{s.label}</strong>{s.isEmbed ? " — akan diputar langsung di halaman produk" : s.isDirect ? " — berkas video sendiri, diputar langsung di halaman produk" : " — tombol tonton membuka sumber aslinya"}</p> : <p className="hint">Link belum dikenali — periksa lagi penulisannya ya.</p>; })()}
              {form.video_url && videoSource(form.video_url).isDirect && <video className="direct-video admin-video-preview" src={form.video_url} controls playsInline preload="metadata" />}
            </div>
            <label>Deskripsi<textarea value={form.description} onChange={set("description")} rows="3" placeholder="Ceritakan keunggulan sepatu ini… (atau minta Agen Copywriter)" /></label>
            <button className="btn-primary" disabled={busy}>{busy ? "Menyimpan…" : "💾 Simpan & Pasang di Etalase 🏪"}</button>
            <p className="hint">Status database: {isSupabaseConfigured ? "🟢 Database terhubung" : "🟡 Mode bawaan/lokal"}. Produk dari form ini <strong>otomatis muncul paling depan di Etalase & Beranda</strong>.</p>
          </form>
            </>
          )}
        </div>

<div className="admin-grid settings-grid">
          <form className="admin-form" onSubmit={(e) => { e.preventDefault(); setConfig({ ...cfgForm, shippingFlat: Number(cfgForm.shippingFlat) || 0, freeThreshold: Number(cfgForm.freeThreshold) || 500000 }); showToast("✓ Pengaturan toko disimpan"); }}>
            <h3>⚙️ Pengaturan Toko</h3>
            <label>Nomor WhatsApp toko<input value={cfgForm.wa} onChange={(e) => setCfgForm((f) => ({ ...f, wa: e.target.value }))} placeholder="081234567890 (otomatis jadi 62…)" inputMode="tel" /></label>
            <label>Nama & alamat usaha<input value={cfgForm.business} onChange={(e) => setCfgForm((f) => ({ ...f, business: e.target.value }))} placeholder="SEPATUKITA Indonesia" /></label>
            <label>Contact Person (nama)<input value={cfgForm.contactPerson} onChange={(e) => setCfgForm((f) => ({ ...f, contactPerson: e.target.value }))} placeholder="cth. Admin Toko — Budi" /></label>
            <div className="form-2col">
              <label>Email<input type="email" value={cfgForm.email} onChange={(e) => setCfgForm((f) => ({ ...f, email: e.target.value }))} placeholder="toko@email.com" /></label>
              <label>Jam operasional<input value={cfgForm.hours} onChange={(e) => setCfgForm((f) => ({ ...f, hours: e.target.value }))} placeholder="Senin–Sabtu 08.00–20.00 WIB" /></label>
            </div>
            <div className="form-2col">
              <label>Ongkir flat (Rp)<input type="number" min="0" value={cfgForm.shippingFlat} onChange={(e) => setCfgForm((f) => ({ ...f, shippingFlat: e.target.value }))} /></label>
              <label>Gratis ongkir mulai (Rp)<input type="number" min="0" value={cfgForm.freeThreshold} onChange={(e) => setCfgForm((f) => ({ ...f, freeThreshold: e.target.value }))} /></label>
            </div>
            <label>Instruksi pembayaran (tampil setelah checkout)<textarea rows="3" value={cfgForm.paymentInfo} onChange={(e) => setCfgForm((f) => ({ ...f, paymentInfo: e.target.value }))} placeholder={"Transfer BCA 1234567890 a.n. SEPATUKITA\natau QRIS: kirim bukti via WhatsApp"} /></label>
            <label>Kunci AI Gemini — generator gambar AI (opsional)<input type="password" value={cfgForm.geminiKey || ""} onChange={(e) => setCfgForm((f) => ({ ...f, geminiKey: e.target.value }))} placeholder="AIza… — gratis dari Google AI Studio" autoComplete="off" /></label>
            <p className="hint" style={{ marginTop: 0 }}>Bila diisi, tombol generator membuat gambar etalase BARU sungguhan dari foto upload dengan AI Gemini (produk diminta tetap sama persis). Dapat gratis di aistudio.google.com → “Get API key”. Kunci tersimpan hanya di perangkat ini.</p>
            <div className="ai-row"><button type="button" className="chip small-chip" onClick={runGeminiKeyTest}>🔑 Tes Kunci Gemini</button></div>
            <button className="btn-primary small" type="submit">💾 Simpan Pengaturan</button>
            <p className="hint">Nomor WA aktif: <strong>+{waNumber}</strong>. Pengaturan tersimpan di perangkat ini (localStorage).</p>
          </form>
          <div className="admin-info">
            <h3>🧾 Kelola Pesanan <small style={{ fontSize: 12, color: "var(--ink-soft)" }}>sumber: {ordersSource || "…"}</small></h3>
            <button type="button" className="btn-primary small" onClick={exportExcel}>📊 Unduh Laporan Excel (.xlsx)</button>
            {orders.length === 0 ? <p className="hint">Belum ada pesanan. Pesanan dari checkout akan muncul di sini{isSupabaseConfigured ? " (dari Supabase)" : " (tersimpan di perangkat ini sampai Supabase dihubungkan)"}.</p> :
              orders.map((o, i) => (
                <div key={o.id || o.code || i} className="order-row">
                  <div className="order-row-head"><strong>{o.code}</strong><span>{formatIDR(o.total)}</span></div>
                  <small>{o.customer_name} · {o.phone} · {(o.items || []).length} item · {o.payment_method || ""}</small>
                  <div className="order-row-foot">
                    <select value={o.status || "baru"} onChange={(e) => changeOrderStatus(o, e.target.value)} aria-label="Status pesanan">
                      {["baru", "dikonfirmasi", "dikirim", "selesai", "batal"].map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                    <button type="button" className="chip small-chip" onClick={() => setInvoice(o)}>🧾 Invoice</button>
                    {o.phone && <a className="chip small-chip" href={`https://wa.me/${String(o.phone).replace(/\D/g, "").replace(/^0/, "62")}`} target="_blank" rel="noreferrer">Chat pembeli</a>}
                  </div>
                </div>
              ))}
          </div>
        </div>

<div className="admin-info">
            <h3>📦 Produk Tambahan Anda ({custom.length}) 🏪</h3>
            {custom.length === 0 ? <p className="hint">Belum ada produk tambahan. Produk dari Tambah Produk & Upload Massal (database maupun simpanan perangkat) muncul di sini dan di majalah — tetap terhitung meski browser di-reset, selama tersimpan di database.</p> :
              custom.map((p) => (
                <div key={p.id} className="custom-row">
                  <img src={p.image_url} alt="" /><span><strong>{p.name}</strong><small>{formatIDR(p.price)} · 📖 Di Majalah</small></span>
                  <button type="button" onClick={() => openProduct(p)}>Lihat</button>
                  <button type="button" onClick={() => removeCustom(p.id)}>Hapus</button>
                </div>
              ))}
          </div>

        {/* ─────── ☁️ DRIVE APLIKASI + INVOICE ─────── */}
        <div className="drive-panel">
          <h3>☁️ Drive Aplikasi — Foto & Video Produk</h3>
          <p className="hint" style={{ marginTop: 0 }}>
            {isSupabaseConfigured
              ? "Terhubung ke Supabase Storage (bucket product-images) — upload di sini = tersimpan di drive aplikasi & URL-nya langsung bisa dipakai produk."
              : "Mode lokal: upload langsung belum aktif — hubungkan Supabase (.env) untuk Drive aplikasi, atau tempel link Google Drive / Dropbox / URL publik apa pun di bawah ini."}
          </p>
          <div className="ai-row">
            <label className="chip drive-upload">📸 Upload Foto ke Drive<input type="file" accept="image/*" hidden onChange={(e) => handleDriveUpload(e.target.files?.[0])} /></label>
            <label className="chip drive-upload">🎬 Upload Video ke Drive<input type="file" accept="video/*" hidden onChange={(e) => handleDriveUpload(e.target.files?.[0])} /></label>
            <button type="button" className="chip" onClick={loadDrive} disabled={driveBusy}>🔄 Muat Ulang Daftar</button>
            {driveBusy && <span className="hint">⏳ Mengunggah…</span>}
          </div>
          <div className="drive-link-row">
            <input value={driveLink} onChange={(e) => setDriveLink(e.target.value)} placeholder="Tempel link Google Drive / Dropbox / URL foto-video publik…" />
            <select value={driveKind} onChange={(e) => setDriveKind(e.target.value)} aria-label="Jenis media">
              <option value="foto">Foto</option><option value="video">Video</option>
            </select>
            <button type="button" className="btn-primary small" onClick={applyDriveLink}>Pakai Link Ini</button>
          </div>
          <p className="hint">Link Google Drive otomatis diubah jadi URL langsung (foto) / pemutar video Drive. Untuk Drive: pastikan berbagi file diatur "Anyone with the link".</p>
          {driveFiles.length > 0 ? (
            <div className="drive-list">
              {driveFiles.map((f) => (
                <div key={f.path} className="drive-row">
                  <span className="drive-kind">{f.kind === "video" ? "🎬" : "🖼️"}</span>
                  <span className="drive-name" title={f.url}>{f.name}<small>{f.url}</small></span>
                  <button type="button" className="chip small-chip" onClick={() => { setForm((p) => f.kind === "video" ? { ...p, video_url: f.url } : { ...p, image_url: f.url }); showToast("Dipakai ke form produk ✓"); }}>Pakai</button>
                  <button type="button" className="chip small-chip" onClick={async () => { try { await navigator.clipboard.writeText(f.url); showToast("URL disalin ✓"); } catch { showToast(f.url); } }}>Salin URL</button>
                  <a className="chip small-chip" href={f.url} target="_blank" rel="noreferrer">Buka</a>
                  <button type="button" className="chip small-chip danger" onClick={() => deleteDriveItem(f)}>Hapus</button>
                </div>
              ))}
            </div>
          ) : (
            <p className="hint">{isSupabaseConfigured ? "Drive masih kosong — upload foto/video pertama Anda di atas." : "Daftar berkas Drive tampil setelah Supabase terhubung & ada berkas yang diunggah."}</p>
          )}
          <div className="ai-row" style={{ marginTop: 14 }}>
            <button type="button" className="btn-primary small" onClick={exportExcel}>📊 Unduh Laporan Penjualan Excel</button>
            <span className="hint">Excel berisi semua pesanan + detail item + ringkasan per status/bulan.</span>
          </div>
        </div>

        </>)}

        {invoice && (
          <div className="legal-overlay" onClick={() => setInvoice(null)}>
            <div className="invoice-modal" onClick={(e) => e.stopPropagation()}>
              <div className="legal-head">
                <h3>🧾 Invoice {invoice.code}</h3>
                <button type="button" className="clear-btn" onClick={() => setInvoice(null)}>✕</button>
              </div>
              <div className="chips-row" style={{ marginTop: 4 }}>
                <span className="chip-label">Kertas:</span>
                {[["58", "Thermal 58mm"], ["80", "Thermal 80mm"], ["a4", "A4 — Printer Tinta/Laser"]].map(([v, label]) => (
                  <button key={v} type="button" className={`chip ${invPaper === v ? "on" : ""}`} onClick={() => setInvPaper(v)}>{label}</button>
                ))}
              </div>
              <div className="invoice-scroll">
                <InvoicePaper order={invoice} config={config} paper={invPaper} />
              </div>
              <div className="ai-row">
                <button type="button" className="btn-primary small" onClick={() => downloadInvoicePdf(invoice, invPaper, config)}>⬇ Unduh PDF</button>
                <button type="button" className="chip" onClick={() => window.print()}>🖨️ Cetak Langsung</button>
                <span className="hint">Cetak: pilih printer thermal (58/80mm) atau printer tinta A4; untuk PDF pilih "Save as PDF" di dialog cetak.</span>
              </div>
            </div>
            <div className="invoice-print-root" aria-hidden>
              <InvoicePaper order={invoice} config={config} paper={invPaper} />
            </div>
          </div>
        )}

      </section>
    );
  }

}
