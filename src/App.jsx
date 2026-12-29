import { useEffect, useMemo, useRef, useState } from "react";
import {
  BRANDS as FALLBACK_BRANDS, CATEGORIES, POPULAR_SEARCHES,
  discountPct, formatIDR, youtubeId,
} from "./data.js";
import { fetchBrands, fetchProducts, insertProduct, isSupabaseConfigured } from "./supabaseClient.js";

const WA_NUMBER = "6281234567890"; // ← ganti nomor WhatsApp toko Anda di sini
const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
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
  const [priceIdx, setPriceIdx] = useState(0);
  const [sort, setSort] = useState("featured");
  const [favorites, setFavorites] = useState(() => ls.get("sk-favorites", []));
  const [recent, setRecent] = useState(() => ls.get("sk-recent", []));
  const [selected, setSelected] = useState(null);
  const [size, setSize] = useState(null);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [toast, setToast] = useState("");
  const [installEvt, setInstallEvt] = useState(null);
  const searchRef = useRef(null);
  const toastTimer = useRef(null);
  // Komponen stabil ( Detail/Admin/BrandRail ) via ref-pattern: implementasi
  // selalu memakai state terbaru, tapi identitas komponen tidak berubah antar
  // render — iframe video & form admin tidak ter-remount saat state berubah.
  const implRefs = { detail: useRef(null), admin: useRef(null), brand: useRef(null) };
  const [DetailStable] = useState(() => (props) => implRefs.detail.current(props));
  const [AdminStable] = useState(() => (props) => implRefs.admin.current(props));
  const [BrandRailStable] = useState(() => (props) => implRefs.brand.current(props));

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2800);
  };

  // ── muat data (Supabase → fallback bawaan) ────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      const [p, b] = await Promise.all([fetchProducts(), fetchBrands()]);
      if (!alive) return;
      const custom = ls.get("sk-custom-products", []);
      setProducts([...custom, ...p.products]);
      setBrands(b?.length ? b : FALLBACK_BRANDS);
      setSource(p.source);
      setLoading(false);
    })();
    const onInstall = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", onInstall);
    return () => { alive = false; window.removeEventListener("beforeinstallprompt", onInstall); };
  }, []);

  useEffect(() => ls.set("sk-favorites", favorites), [favorites]);
  useEffect(() => ls.set("sk-recent", recent), [recent]);

  const toggleFav = (id) => {
    setFavorites((f) => {
      const has = f.includes(id);
      showToast(has ? "Dihapus dari favorit" : "Disimpan ke favorit ♥");
      return has ? f.filter((x) => x !== id) : [...f, id];
    });
  };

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
  const brandNameOf = (p) => p.brand || brandLabel(p.brand_slug);
  const brandLabel = (slug) => brands.find((b) => b.slug === slug)?.name ?? slug ?? "Lainnya";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (brandFilter !== "Semua" && brandNameOf(p) !== brandFilter) return false;
      if (catFilter !== "Semua" && p.category !== catFilter) return false;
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

  const featured = products.filter((p) => p.is_featured);
  const hero = featured[0] || products[0];
  const favProducts = products.filter((p) => favorites.includes(p.id));
  const recentProducts = recent.map((id) => products.find((p) => p.id === id)).filter(Boolean);
  const brandCounts = useMemo(() => {
    const m = {};
    products.forEach((p) => { const b = brandNameOf(p); m[b] = (m[b] || 0) + 1; });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, brands]);

  const resetFilters = () => { setBrandFilter("Semua"); setCatFilter("Semua"); setPriceIdx(0); setQuery(""); };

  const shareProduct = async (p) => {
    const text = `${p.name} — ${formatIDR(p.price)} di SEPATUKITA`;
    try {
      if (navigator.share) await navigator.share({ title: p.name, text, url: location.href });
      else { await navigator.clipboard.writeText(`${text} ${location.href}`); showToast("Link produk disalin ✓"); }
    } catch {}
  };

  const orderWA = (p) => {
    if (!size) { showToast("Pilih ukuran sepatu dulu ya 👟"); return; }
    const msg = `Halo SEPATUKITA! Saya mau pesan:\n\n• ${p.name} (${brandNameOf(p)})\n• Ukuran EU ${size}\n• Harga ${formatIDR(p.price)}\n\nMohon info stok & pembayaran. Terima kasih!`;
    window.open(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  // ── komponen kecil ────────────────────────────────────────────────────────
  const badgeOf = (p) => p.badge || (discountPct(p) ? `-${discountPct(p)}%` : "");

  const ProductCard = ({ p }) => (
    <article className="card" onClick={() => openProduct(p)}>
      <div className="card-img">
        <img src={p.image_url} alt={p.name} loading="lazy" onError={(e) => (e.currentTarget.src = "/images/koleksi-dinding.jpg")} />
        {badgeOf(p) && <span className="badge">{badgeOf(p)}</span>}
        <button className={`fav-btn ${favorites.includes(p.id) ? "on" : ""}`} aria-label="Favorit"
          onClick={(e) => { e.stopPropagation(); toggleFav(p.id); }}>♥</button>
        {p.video_url && <span className="video-chip">▶ Video</span>}
      </div>
      <div className="card-body">
        <div className="card-brand">{brandNameOf(p)} · {p.category}</div>
        <h3>{p.name}</h3>
        <div className="card-meta"><Stars rating={p.rating} /> <span>{Number(p.rating || 0).toFixed(1)} · Terjual {Number(p.sold || 0).toLocaleString("id-ID")}</span></div>
        <div className="price-row">
          <strong>{formatIDR(p.price)}</strong>
          {discountPct(p) > 0 && <s>{formatIDR(p.original_price)}</s>}
        </div>
      </div>
    </article>
  );

  const SearchBar = ({ autoFocus = false, big = false }) => (
    <form className={`searchbar ${big ? "big" : ""}`} onSubmit={(e) => { e.preventDefault(); submitSearch(); }}>
      <span className="search-icon">⌕</span>
      <input ref={autoFocus ? searchRef : undefined} value={query} autoFocus={autoFocus}
        onChange={(e) => setQuery(e.target.value)} placeholder="Cari sepatu, merk, kategori… mis. “Nike Dunk”" />
      {query ? <button type="button" className="clear-btn" onClick={() => setQuery("")}>✕</button> : null}
      <button type="submit" className="search-go">Cari</button>
    </form>
  );

  implRefs.detail.current = DetailView;
  implRefs.admin.current = AdminPage;
  implRefs.brand.current = BrandRail;

  // ═══════════════════════ TAMPILAN UTAMA ══════════════════════════════════
  return (
    <div className="app">
      {/* Masthead majalah */}
      <header className="masthead">
        <div className="mast-top">
          <span>Edisi № 29 · {new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
          <span className="mast-top-right">
            {installEvt && <button className="install-btn" onClick={async () => { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); }}>⬇ Install Aplikasi</button>}
            <span className="source-pill" title="Sumber data katalog">{source === "supabase" ? "● Supabase Live" : source === "memuat" ? "Memuat…" : "● Data Bawaan"}</span>
          </span>
        </div>
        <h1 className="logo" onClick={() => { setTab("home"); setSelected(null); }}>SEPATU<span>KITA</span></h1>
        <p className="tagline">MAJALAH KATALOG SEPATU DIGITAL — foto · harga · video review · semua merk</p>
        <nav className="topnav">
          {[["home", "Beranda"], ["cari", "Cari Produk"], ["favorit", `Favorit (${favorites.length})`], ["kelola", "Kelola Katalog"]].map(([k, label]) => (
            <button key={k} className={tab === k && !selected ? "active" : ""} onClick={() => { setTab(k); setSelected(null); }}>{label}</button>
          ))}
        </nav>
      </header>

      <div className="ticker" aria-hidden>
        <div className="ticker-track">
          {Array(2).fill("🔥 PROMO AKHIR TAHUN — diskon hingga 30% · Gratis ongkir mulai Rp500rb · Compass & Ventela: karya anak negeri 🇮🇩 · Setiap produk ada video review-nya · ").join("")}
        </div>
      </div>

      <main>
        {selected ? (
          /* ─────────────── DETAIL PRODUK ─────────────── */
          <DetailStable p={selected} />
        ) : tab === "cari" ? (
          /* ─────────────── HALAMAN PENCARIAN ─────────────── */
          <section className="page">
            <h2 className="section-title">Pencarian Produk <small>{filtered.length} hasil untuk “{query || "semua"}”</small></h2>
            <SearchBar autoFocus big />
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
          /* ─────────────── BERANDA MAJALAH ─────────────── */
          <>
            <section className="hero">
              <div className="hero-text">
                <span className="issue-tag">EDISI KHUSUS · SNEAKERS & LIFESTYLE</span>
                <h2>Langkah Pertama<br />Menuju <em>Gaya №1</em></h2>
                <p>Jelajahi katalog sepatu ala majalah: foto produk jernih, harga dalam Rupiah, kelompok merk lengkap — dan <strong>video review untuk setiap produk</strong>. Ketuk produk untuk melihat videonya!</p>
                <SearchBar big />
                <div className="hero-stats">
                  <span><strong>{products.length}</strong> produk</span>
                  <span><strong>{brands.length}</strong> merk</span>
                  <span><strong>{products.filter(p => p.video_url).length}</strong> video review</span>
                </div>
              </div>
              {hero && (
                <div className="cover" onClick={() => openProduct(hero)}>
                  <img src={hero.image_url} alt={hero.name} />
                  <div className="cover-caption">
                    <span>SAMPUL EDISI INI</span>
                    <strong>{brandNameOf(hero)} {hero.name}</strong>
                    <span className="cover-price">{formatIDR(hero.price)} {discountPct(hero) > 0 && <s>{formatIDR(hero.original_price)}</s>}</span>
                  </div>
                  <div className="barcode">||||| || ||||| | ||||</div>
                </div>
              )}
            </section>

            <section className="page">
              <h2 className="section-title">Pilihan Editor <small>kurasi terbaik minggu ini</small></h2>
              <div className="h-scroll">
                {featured.map((p) => (
                  <div key={p.id} className="editor-card" onClick={() => openProduct(p)}>
                    <img src={p.image_url} alt={p.name} loading="lazy" />
                    <div className="editor-body">
                      <span className="card-brand">{brandNameOf(p)} · {formatIDR(p.price)}</span>
                      <h3>{p.name}</h3>
                      <span className="watch-link">▶ Tonton videonya</span>
                    </div>
                  </div>
                ))}
              </div>

              <h2 className="section-title" style={{ marginTop: 40 }}>Jelajahi Berdasarkan Merk</h2>
              <BrandRailStable />
              <div className="chips-row wrap">
                {CATEGORIES.map((c) => (
                  <button key={c} className={`chip ${catFilter === c ? "on" : ""}`} onClick={() => setCatFilter(c)}>{c}</button>
                ))}
              </div>

              <div className="catalog-head">
                <h2 className="section-title" style={{ margin: 0 }}>Katalog Produk <small>{filtered.length} sepatu</small></h2>
                <div className="catalog-tools">
                  <select value={priceIdx} onChange={(e) => setPriceIdx(Number(e.target.value))} aria-label="Filter harga">
                    {PRICE_FILTERS.map((f, i) => <option key={f.label} value={i}>{f.label}</option>)}
                  </select>
                  <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Urutkan">
                    {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
              </div>

              {loading ? (
                <div className="grid">{Array(6).fill(0).map((_, i) => <div key={i} className="card skeleton"><div className="sk sk-img" /><div className="sk sk-line" /><div className="sk sk-line short" /></div>)}</div>
              ) : filtered.length === 0 ? (
                <div className="empty"><div className="empty-emoji">🔍</div><h3>Tidak ada produk cocok</h3><p>Ubah filter merk / kategori / harga, atau reset semuanya.</p><button className="btn-primary" onClick={resetFilters}>Reset Filter</button></div>
              ) : (
                <div className="grid">{filtered.map((p) => <ProductCard key={p.id} p={p} />)}</div>
              )}

              <h2 className="section-title" style={{ marginTop: 48 }}>Galeri Merk <small>klik untuk memfilter katalog</small></h2>
              <div className="brand-showcase">
                {brands.map((b) => {
                  const first = products.find((p) => brandNameOf(p) === b.name);
                  const count = brandCounts[b.name] || 0;
                  if (!count) return null;
                  return (
                    <div key={b.slug || b.name} className="brand-card" style={{ "--brand": b.color || "#111" }}
                      onClick={() => { setBrandFilter(b.name); window.scrollTo({ top: 700, behavior: "smooth" }); }}>
                      <div className="brand-avatar">{b.name.replace(/[^A-Za-z ]/g, "").split(" ").map(w => w[0]).slice(0, 2).join("")}</div>
                      <strong>{b.name}</strong>
                      <span>{count} produk</span>
                      <small>{b.tagline}</small>
                    </div>
                  );
                })}
              </div>

              <section className="feature-band">
                <img src="/images/koleksi-dinding.jpg" alt="Koleksi sneakers" loading="lazy" />
                <div>
                  <span className="issue-tag">RUBRIK · KOLEKTOR'S CORNER</span>
                  <h3>Koleksi itu bukan sekadar sepatu — ia cerita yang kamu pakai.</h3>
                  <p>Mulai dari Air Force 1 klasik sampai Compass kebanggaan Indonesia, setiap pasang di katalog ini dilengkapi video review agar kamu bisa menilai sendiri kualitas, fitting, dan gayanya sebelum membeli. Selamat berburu, Sneakerhead!</p>
                  {installEvt && <button className="btn-primary" onClick={async () => { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); }}>⬇ Install SEPATUKITA di HP</button>}
                </div>
              </section>
            </section>
          </>
        )}
      </main>

      <footer className="footer">
        <div className="footer-logo">SEPATU<span>KITA</span></div>
        <p>Majalah katalog sepatu digital · Mojokerto, Jawa Timur 🇮🇩</p>
        <p className="footer-small">Data produk tersimpan di Supabase{source === "supabase" ? " (live)" : ""}. Foto: katalog merk & marketplace. Video: YouTube.</p>
      </footer>

      {/* Navigasi bawah ala aplikasi Android */}
      <nav className="bottomnav">
        {[["home", "🏠", "Beranda"], ["cari", "⌕", "Cari"], ["favorit", "♥", `Favorit${favorites.length ? ` (${favorites.length})` : ""}`], ["kelola", "⚙", "Kelola"]].map(([k, icon, label]) => (
          <button key={k} className={tab === k && !selected ? "active" : ""} onClick={() => { setTab(k); setSelected(null); }}>
            <span className="bn-icon">{icon}</span><span>{label}</span>
          </button>
        ))}
      </nav>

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
    const vid = youtubeId(p.video_url);
    const gallery = p.gallery?.length ? p.gallery : [p.image_url];
    const related = products.filter((x) => x.id !== p.id && (brandNameOf(x) === brandNameOf(p) || x.category === p.category)).slice(0, 6);
    useEffect(() => { window.scrollTo({ top: 0 }); }, [p.id]);
    return (
      <section className="page detail">
        <button className="back-btn" onClick={() => { setSelected(null); document.title = "SEPATUKITA — Majalah Katalog Sepatu"; }}>← Kembali ke Katalog</button>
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
            <button className="brand-link" onClick={() => { setSelected(null); setBrandFilter(brandNameOf(p)); setTab("home"); }}>
              {brandNameOf(p)} · lihat semua produk merk ini →
            </button>
            <h2>{p.name}</h2>
            <div className="card-meta big"><Stars rating={p.rating} /> <span>{Number(p.rating || 0).toFixed(1)} · Terjual {Number(p.sold || 0).toLocaleString("id-ID")} · {p.category}</span></div>
            <div className="detail-price">
              <strong>{formatIDR(p.price)}</strong>
              {discountPct(p) > 0 && <><s>{formatIDR(p.original_price)}</s><span className="off">HEMAT {discountPct(p)}%</span></>}
            </div>
            <p className="desc">{p.description}</p>
            <div className="specs">
              {p.material && <div><span>Material</span><strong>{p.material}</strong></div>}
              {p.colorway && <div><span>Colorway</span><strong>{p.colorway}</strong></div>}
              <div><span>Kategori</span><strong>{p.category}</strong></div>
              <div><span>Merk</span><strong>{brandNameOf(p)}</strong></div>
            </div>
            <h4 className="size-title">Pilih Ukuran (EU) {size && <span className="size-chosen">— EU {size}</span>}</h4>
            <div className="sizes">
              {(p.sizes || []).map((s) => (
                <button key={s} className={size === s ? "on" : ""} onClick={() => setSize(s)}>{s}</button>
              ))}
            </div>
            <div className="detail-actions">
              <button className="btn-primary grow" onClick={() => orderWA(p)}>🟢 Pesan via WhatsApp</button>
              <button className={`icon-action ${favorites.includes(p.id) ? "on" : ""}`} onClick={() => toggleFav(p.id)} aria-label="Favorit">♥</button>
              <button className="icon-action" onClick={() => shareProduct(p)} aria-label="Bagikan">↗</button>
            </div>
            {!size && <p className="hint">Pilih ukuran dulu sebelum pesan via WhatsApp.</p>}
          </div>
        </div>

        {/* ── VIDEO PRODUK ── */}
        <div className="video-section">
          <h3 className="section-title">🎬 Video: {p.video_title || `Review ${p.name}`}</h3>
          {vid ? (
            <>
              <div className="video-frame">
                <iframe src={`https://www.youtube-nocookie.com/embed/${vid}`} title={p.name}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
              </div>
              <a className="btn-video" href={p.video_url} target="_blank" rel="noreferrer">▶ Buka di YouTube</a>
            </>
          ) : p.video_url ? (
            <a className="video-card" href={p.video_url} target="_blank" rel="noreferrer">
              <img src={p.image_url} alt="" />
              <span className="play-badge">▶</span>
              <span><strong>Tonton Video Review</strong><small>{p.video_title || p.name} — buka di YouTube</small></span>
            </a>
          ) : (
            <p className="hint">Video untuk produk ini belum tersedia.</p>
          )}
        </div>

        {related.length > 0 && (
          <>
            <h3 className="section-title">Kamu Mungkin Juga Suka</h3>
            <div className="h-scroll">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
          </>
        )}
      </section>
    );
  }

  // ── admin mini tambah produk ──────────────────────────────────────────────
  function AdminPage() {
    const init = { name: "", brand_slug: brands[0]?.slug || "", category: "Lifestyle", price: "", original_price: "", image_url: "", video_url: "", description: "" };
    const [form, setForm] = useState(init);
    const [busy, setBusy] = useState(false);
    const custom = products.filter((p) => String(p.id).startsWith("local-"));
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const submit = async (e) => {
      e.preventDefault();
      if (!form.name || !form.price || !form.image_url) { showToast("Nama, harga, dan URL foto wajib diisi"); return; }
      setBusy(true);
      const brand = brands.find((b) => b.slug === form.brand_slug);
      const row = {
        name: form.name, slug: slugify(form.name) + "-" + Date.now().toString().slice(-5),
        brand_slug: form.brand_slug, brand: brand?.name || form.brand_slug,
        category: form.category, price: Number(form.price), original_price: Number(form.original_price) || null,
        image_url: form.image_url, gallery: [form.image_url],
        video_url: form.video_url || `https://www.youtube.com/results?search_query=${encodeURIComponent(form.name + " review")}`,
        video_title: `Review ${form.name}`, description: form.description,
        material: "", colorway: "", rating: 5.0, sold: 0, badge: "BARU", is_new: true, is_featured: false,
        sizes: [38, 39, 40, 41, 42, 43, 44, 45],
      };
      if (isSupabaseConfigured) {
        const brandId = brand?.id;
        const res = await insertProduct({ ...row, id: undefined, brand: undefined, brand_slug: undefined, brand_id: brandId || null, is_active: true });
        setBusy(false);
        if (res.ok) { showToast("✓ Produk tersimpan di Supabase!"); setForm(init); const { products: np } = await fetchProducts(); setProducts((cur) => [...np.products, ...cur.filter(c => String(c.id).startsWith("local-"))]); return; }
        showToast("Gagal simpan ke Supabase: " + res.error);
        return;
      }
      const local = { ...row, id: "local-" + Date.now() };
      const all = [local, ...ls.get("sk-custom-products", [])];
      ls.set("sk-custom-products", all);
      setProducts((cur) => [local, ...cur]);
      setForm(init); setBusy(false);
      showToast("✓ Produk ditambahkan (tersimpan lokal — hubungkan Supabase untuk sinkron global)");
    };

    const removeCustom = (id) => {
      ls.set("sk-custom-products", ls.get("sk-custom-products", []).filter((c) => c.id !== id));
      setProducts((cur) => cur.filter((c) => c.id !== id));
      showToast("Produk lokal dihapus");
    };

    return (
      <section className="page">
        <h2 className="section-title">Kelola Katalog <small>tanpa coding — langsung dari HP</small></h2>
        <div className="admin-grid">
          <form className="admin-form" onSubmit={submit}>
            <h3>➕ Tambah Produk Baru</h3>
            <label>Nama produk *<input value={form.name} onChange={set("name")} placeholder="cth. Nike Air Max Pulse" required /></label>
            <div className="form-2col">
              <label>Merk<select value={form.brand_slug} onChange={set("brand_slug")}>{brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label>
              <label>Kategori<select value={form.category} onChange={set("category")}>{CATEGORIES.filter(c => c !== "Semua").map((c) => <option key={c}>{c}</option>)}</select></label>
            </div>
            <div className="form-2col">
              <label>Harga (Rp) *<input type="number" min="0" value={form.price} onChange={set("price")} placeholder="1499000" required /></label>
              <label>Harga coret (Rp)<input type="number" min="0" value={form.original_price} onChange={set("original_price")} placeholder="1799000" /></label>
            </div>
            <label>URL Foto Produk *<input value={form.image_url} onChange={set("image_url")} placeholder="https://… atau /images/sepatu.jpg" required /></label>
            <label>Link Video (YouTube)<input value={form.video_url} onChange={set("video_url")} placeholder="https://www.youtube.com/watch?v=…" /></label>
            <label>Deskripsi<textarea value={form.description} onChange={set("description")} rows="3" placeholder="Ceritakan keunggulan sepatu ini…" /></label>
            <button className="btn-primary" disabled={busy}>{busy ? "Menyimpan…" : isSupabaseConfigured ? "Simpan ke Supabase" : "Tambah ke Katalog (Lokal)"}</button>
            <p className="hint">Status database: {isSupabaseConfigured ? "🟢 Supabase terhubung" : "🟡 Mode bawaan/lokal — isi .env (VITE_SUPABASE_URL & ANON_KEY) lalu jalankan supabase/schema.sql"}</p>
          </form>
          <div className="admin-info">
            <h3>📦 Produk Tambahan Anda ({custom.length})</h3>
            {custom.length === 0 ? <p className="hint">Belum ada. Produk dari form ini muncul di beranda & pencarian.</p> :
              custom.map((p) => (
                <div key={p.id} className="custom-row">
                  <img src={p.image_url} alt="" /><span><strong>{p.name}</strong><small>{formatIDR(p.price)}</small></span>
                  <button onClick={() => removeCustom(p.id)}>Hapus</button>
                </div>
              ))}
            <h3 style={{ marginTop: 24 }}>💡 Cara kerja data</h3>
            <p className="hint">1) Jalankan <code>supabase/schema.sql</code> sekali di dashboard Supabase Anda → tabel <code>products</code> & <code>brands</code> terisi 14 sepatu.<br />2) Isi <code>.env</code> dengan URL + anon key project.<br />3) Aplikasi (web, aplikasi Android, dan PWA) otomatis membaca katalog live dari Supabase. Ganti foto/harga/video di dashboard Supabase → langsung berubah di aplikasi.</p>
          </div>
        </div>
      </section>
    );
  }
}
