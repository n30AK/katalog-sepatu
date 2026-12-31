import { useEffect, useMemo, useRef, useState } from "react";
import { discountPct, formatIDR, videoSource } from "./data.js";

/*
 * SEPATUKITA — Buku majalah fisik digital.
 * Sampul depan → daftar isi (bisa diklik) → halaman produk → sampul belakang.
 * Layar lebar (landscape): bentangan dua halaman, lembar dibalik 3D dari kanan ke kiri.
 * Layar sempit (potret): satu halaman besar yang dibalik seperti membaca majalah.
 * Navigasi: klik tepi halaman, tombol panah, geser jempol, atau tombol ← → di keyboard.
 */

const FALLBACK_IMG = import.meta.env.BASE_URL + "images/koleksi-dinding.jpg";

// Bentangan dua halaman hanya bila layar benar-benar landscape (atau sangat
// lebar): ponsel potret & tablet potret membaca satu halaman besar yang
// terbaca jelas, bukan bentangan mini yang mengecil. Dievaluasi ulang pada
// setiap resize/rotasi sehingga tampilan selalu mengikuti layar terkini.
function isWideLayout() {
  if (typeof window === "undefined") return true;
  const w = window.innerWidth || 0;
  const h = window.innerHeight || w;
  // HP landscape (lebar > tinggi, tinggi pendek) juga memakai bentangan:
  // halaman tunggal di layar landscape pendek hanya selebar ~125px dan tak
  // terbaca, sedangkan bentangan mengisi tinggi layar yang tersedia.
  return (w > 760 && (w >= h * 1.02 || w > 1100)) || (w > h && h <= 520);
}

// WebView lawas (Android 9, mis. Samsung Galaxy J7 Pro) tidak mengenal satuan
// container cqw: semua ukuran majalah berbasis cqw gugur. Bila begitu, tandai
// <html> dengan kelas mag-legacy dan ukur --cqwu = lebar halaman / 100 agar
// blok CSS .mag-legacy menghasilkan ukuran yang sama persis dengan cqw.
function supportsCqw() {
  try {
    return typeof CSS !== "undefined" && !!CSS.supports && CSS.supports("font-size: 3cqw");
  } catch (e) {
    return false;
  }
}
function measureLegacyUnit() {
  const root = document.documentElement;
  if (!root.classList.contains("mag-legacy")) return;
  const book = document.querySelector(".mag-book");
  if (!book) return;
  const el = book.querySelector(".mag-slot") || book.querySelector(".mag-single") || book;
  const w = el.clientWidth || book.clientWidth;
  if (w) {
    const v = `${w / 100}px`;
    if (root.style.getPropertyValue("--cqwu") !== v) root.style.setProperty("--cqwu", v);
  }
}
let legacyMeasureTimer = null;
// Rotasi landscape: event resize dari WebView bisa datang SEBELUM layout
// viewport baru diterapkan, sehingga pengukuran harus diulang setelah
// frame berikut & sesaat kemudian (layout sudah stabil).
function scheduleLegacyMeasure() {
  measureLegacyUnit();
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => measureLegacyUnit());
  if (legacyMeasureTimer) clearTimeout(legacyMeasureTimer);
  legacyMeasureTimer = setTimeout(measureLegacyUnit, 150);
}

export function MagazineBook({ products, productsKey, config, captionOf, brandNameOf, onOpenProduct, onLegal, onAddProduct }) {
  // ── susunan halaman: [sampul, daftar isi… (banyak halaman bila produk ribuan), produk…, (penutup), sampul belakang] ──
  const TOC_PER_PAGE = 12; // muat rapi satu halaman majalah; selebihnya lanjut ke halaman Daftar Isi berikutnya
  const pages = useMemo(() => {
    const tocChunks = [];
    for (let i = 0; i < products.length; i += TOC_PER_PAGE) tocChunks.push(products.slice(i, i + TOC_PER_PAGE));
    if (tocChunks.length === 0) tocChunks.push([]);
    const ps = [
      { type: "cover" },
      ...tocChunks.map((items, ci) => ({ type: "contents", items, part: ci + 1, parts: tocChunks.length, offset: ci * TOC_PER_PAGE })),
      ...products.map((p) => ({ type: "product", p })),
    ];
    if ((ps.length + 1) % 2 === 1) ps.push({ type: "closing" });
    ps.push({ type: "backcover" });
    return ps;
  }, [products]);
  const sheets = useMemo(() => {
    const out = [];
    for (let i = 0; i < pages.length; i += 2) out.push({ front: i, back: i + 1 });
    return out;
  }, [pages]);
  const printedTotal = Math.max(1, pages.length - 2); // tanpa sampul depan/belakang
  const printedNo = (idx) => (idx <= 0 || idx >= pages.length - 1 ? null : idx);
  const editionDate = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

  // ── keadaan buku ──
  const [coverIdx, setCoverIdx] = useState(0); // produk unggulan di sampul — berganti mengikuti isi majalah
  const [wide, setWide] = useState(isWideLayout);
  const [sheet, setSheet] = useState(0); // mode lebar: jumlah lembar yang sudah dibalik ke kiri
  const [page, setPage] = useState(0); // mode sempit: halaman yang sedang dilihat
  const [flipW, setFlipW] = useState(null); // { idx, dir: "next" | "prev" }
  const [flipN, setFlipN] = useState(null); // { from, dir }
  const sheetRef = useRef(0);
  const pageRef = useRef(0);
  const wideRef = useRef(wide);
  const setSheetBoth = (v) => { sheetRef.current = v; setSheet(v); };
  const setPageBoth = (v) => { pageRef.current = v; setPage(v); };

  // deteksi WebView lawas sekali saat buku pertama tampil
  useEffect(() => {
    if (!supportsCqw()) {
      document.documentElement.classList.add("mag-legacy");
      scheduleLegacyMeasure();
      // Ukur ulang setiap kali ukuran dokumen berubah (rotasi/split/lipat)
      let ro = null;
      try {
        if (typeof ResizeObserver !== "undefined") {
          ro = new ResizeObserver(() => scheduleLegacyMeasure());
          ro.observe(document.documentElement);
        }
      } catch (e) { /* abaikan */ }
      return () => { if (ro) ro.disconnect(); };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // jaga --cqwu tetap akurat setiap render (ganti mode/lembar mengubah lebar halaman)
  useEffect(() => {
    measureLegacyUnit();
  });

  // ganti katalog (hasil pencarian berubah) → kembali ke sampul, produk sampul mulai dari yang terbaru
  useEffect(() => {
    setSheetBoth(0); setPageBoth(0); setFlipW(null); setFlipN(null); setCoverIdx(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productsKey]);

  // sampul: produk unggulan berganti otomatis tiap 4 detik di antara semua produk di majalah
  useEffect(() => {
    if (products.length < 2) return;
    const t = setInterval(() => setCoverIdx((i) => (i + 1) % products.length), 4000);
    return () => clearInterval(t);
  }, [products.length]);

  // adaptif: lebar ↔ sempit mengikuti ukuran & orientasi layar, posisi halaman dipertahankan
  useEffect(() => {
    const onResize = () => {
      scheduleLegacyMeasure();
      const w = isWideLayout();
      if (w === wideRef.current) return;
      wideRef.current = w;
      setWide(w);
      if (w) setSheetBoth(Math.ceil(pageRef.current / 2));
      else setPageBoth(Math.min(sheetRef.current * 2, pages.length - 1));
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length]);

  // ── lompat ke halaman tertentu (dari daftar isi / penutup) ──
  const goToPage = (idx) => {
    const target = Math.max(0, Math.min(pages.length - 1, idx));
    if (wide) setSheetBoth(Math.ceil(target / 2));
    else setPageBoth(target);
    setFlipW(null); setFlipN(null);
  };

  // ── membalik halaman ──
  const next = () => {
    if (wide) {
      if (flipW || sheet >= sheets.length) return;
      setFlipW({ idx: sheet, dir: "next" });
    } else {
      if (flipN || page >= pages.length - 1) return;
      setFlipN({ from: page, dir: "next" });
    }
  };
  const prev = () => {
    if (wide) {
      if (flipW || sheet <= 0) return;
      setFlipW({ idx: sheet - 1, dir: "prev" });
    } else {
      if (flipN || page <= 0) return;
      setFlipN({ from: page, dir: "prev" });
    }
  };
  const commitWide = (e) => {
    if (e.target !== e.currentTarget || !flipW) return;
    setSheetBoth(flipW.dir === "next" ? flipW.idx + 1 : flipW.idx);
    setFlipW(null);
  };
  const commitNarrow = (e) => {
    if (e.target !== e.currentTarget || !flipN) return;
    setPageBoth(flipN.dir === "next" ? flipN.from + 1 : flipN.from - 1);
    setFlipN(null);
  };

  // keyboard ← →
  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // geser jempol
  const touchX = useRef(null);
  const onTouchStart = (e) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 45) return;
    if (dx < 0) next(); else prev();
  };

  const openVideo = (p) => {
    const v = videoSource(p.video_url);
    window.open(v.externalUrl || p.video_url, "_blank", "noopener");
  };

  // ═══════════ isi tiap halaman ═══════════
  const renderPage = (idx, side) => {
    const pg = pages[idx];
    if (!pg) return <div className="mag-page mag-empty" />;
    const num = printedNo(idx);
    const foot = (
      <div className={`mag-page-foot mag-foot-${side}`}>
        {num != null && <span className="mag-pageno">{num}</span>}
        <span className="mag-running">SEPATUKITA{idx === pages.length - 1 ? "" : " · MAJALAH KATALOG SEPATU"}</span>
        {num != null && <span className="mag-pageno">{num}</span>}
      </div>
    );

    if (pg.type === "cover") {
      const c = products.length ? products[coverIdx % products.length] : null;
      return (
        <div className="mag-page mag-coverpage magazine-cover">
          <div className="mag-cover-top">
            <span className="mag-cover-edition">EDISI {editionDate}</span>
            <span className="mag-cover-issue">No. 001</span>
          </div>
          <h2 className="mag-cover-title">SEPATU<span>KITA</span></h2>
          <p className="mag-cover-sub">Majalah Katalog Sepatu — Semua Gaya, Semua Merk</p>
          {c && (
            <button type="button" className="mag-cover-imgwrap" onClick={() => onOpenProduct(c)}>
              <img key={c.id} src={c.image_url} alt={c.name} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} />
              <span className="mag-cover-headline">
                <small>KOLEKSI TERBARU</small>
                <strong>{brandNameOf(c)} {c.name}</strong>
              </span>
              <span className="mag-starburst">
                <small>MULAI</small>
                <strong>{formatIDR(c.price)}</strong>
                {discountPct(c) > 0 && <s>{formatIDR(c.original_price)}</s>}
              </span>
              {c.video_url && <span className="mag-cover-video">▶ Ada videonya!</span>}
            </button>
          )}
          <div className="mag-cover-bottom">
            <span className="mag-cover-hint">👆 Balik halaman untuk membuka majalah</span>
            <span className="mag-barcode" aria-hidden="true" />
          </div>
        </div>
      );
    }

    if (pg.type === "contents") {
      return (
        <div className="mag-page mag-contentpage">
          <p className="mag-kicker">SEPATUKITA · EDISI {editionDate.toUpperCase()}</p>
          <h3 className="mag-page-title">Daftar Isi{pg.parts > 1 && pg.part > 1 ? ` ${pg.part}` : ""}</h3>
          {pg.part === 1 && (
            <p className="mag-toc-greet">
              Selamat datang di majalah kami{config?.business ? `, ${config.business}` : ""}. Setiap halaman berisi satu
              sepatu pilihan lengkap dengan foto, keterangan, dan video produknya. Ketuk judulnya untuk langsung melompat ke halaman itu.
            </p>
          )}
          <div className="mag-toc">
            {pg.items.map((p, k) => {
              const gi = pg.offset + k;
              const target = 1 + pg.parts + gi;
              return (
                <button key={p.id} type="button" className="mag-toc-row" onClick={() => goToPage(target)}>
                  <span className="mag-toc-no">{String(printedNo(target) ?? gi + 2).padStart(2, "0")}</span>
                  <span className="mag-toc-name"><strong>{brandNameOf(p)} {p.name}</strong><small>{p.category}{p.colorway ? ` · ${p.colorway}` : ""}</small></span>
                  <span className="mag-toc-dots" />
                  <span className="mag-toc-price">{formatIDR(p.price)}</span>
                </button>
              );
            })}
          </div>
          {pg.part === pg.parts
            ? <p className="mag-toc-note">📖 {products.length} sepatu dalam edisi ini — selamat membaca!</p>
            : <p className="mag-toc-note">bersambung ke Daftar Isi berikutnya ›</p>}
          {foot}
        </div>
      );
    }

    if (pg.type === "product") {
      const p = pg.p;
      const v = p.video_url ? videoSource(p.video_url) : null;
      const caption = (captionOf ? captionOf(p) : "") || "";
      const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : [38, 39, 40, 41, 42, 43, 44, 45];
      const badge = p.badge || (discountPct(p) ? `HEMAT ${discountPct(p)}%` : "");
      return (
        <div className="mag-page mag-prodpage">
          <div className="mag-prod-head">
            <span className="mag-prod-brand">{brandNameOf(p)}</span>
            <span className="mag-prod-cat">{p.category}</span>
          </div>
          <button type="button" className="mag-prod-imgwrap" onClick={() => onOpenProduct(p)} aria-label={`Buka halaman ${p.name}`}>
            <img src={p.image_url} alt={p.name} loading="lazy" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} />
            {badge && <span className="badge">{badge}</span>}
            {v && <span className="mag-videobadge">▶ {v.label}</span>}
          </button>
          <button type="button" className="mag-prod-title" onClick={() => onOpenProduct(p)} aria-label={`Buka halaman ${p.name}`}>{p.name}</button>
          {caption && <p className="mag-caption">{caption}</p>}
          <div className="mag-specs">
            {p.material && <span>{p.material}</span>}
            {p.colorway && <span>{p.colorway}</span>}
            <span>Ukuran {sizes[0]}–{sizes[sizes.length - 1]}</span>
          </div>
          <div className="mag-price-row">
            <span className="mag-price">{formatIDR(p.price)}{discountPct(p) > 0 && <s>{formatIDR(p.original_price)}</s>}</span>
            {v && (
              <button type="button" className="mag-video-btn" onClick={() => openVideo(p)}>
                ▶ Tonton Video Produk
              </button>
            )}
          </div>
          {foot}
        </div>
      );
    }

    if (pg.type === "closing") {
      return (
        <div className="mag-page mag-closingpage">
          <p className="mag-kicker">SEPATUKITA · PENUTUP</p>
          <h3 className="mag-tamat">TAMAT</h3>
          <p className="mag-closing-text">
            Terima kasih sudah membaca majalah kami sampai halaman terakhir. Di luar sana ada sepasang yang sedang menunggumu —
            mungkin salah satunya ada di halaman pertama tadi. 👟
          </p>
          <button type="button" className="mag-video-btn mag-restart" onClick={() => goToPage(0)}>↺ Baca dari Sampul Lagi</button>
          {foot}
        </div>
      );
    }

    // sampul belakang
    return (
      <div className="mag-page mag-backcover">
        <p className="mag-back-kicker">SEPATUKITA</p>
        <h3 className="mag-back-title">Terima kasih<br />sudah membaca!</h3>
        <p className="mag-back-text">
          {config?.business || "Katalog sepatu digital untuk semua gaya & semua merk."}
        </p>
        <div className="mag-back-contact">
          {config?.contactPerson && <p>☎ {config.contactPerson}</p>}
          {config?.email && <p>✉️ {config.email}</p>}
          {config?.hours && <p>🕐 {config.hours}</p>}
        </div>
        {onAddProduct && (
          <button type="button" className="mag-back-add" onClick={onAddProduct}>＋ Tambah Produk ke Majalah</button>
        )}
        <div className="mag-back-legal">
          <button type="button" onClick={() => onLegal?.("privasi")}>Privasi</button>
          <button type="button" onClick={() => onLegal?.("syarat")}>Syarat</button>
          <button type="button" onClick={() => onLegal?.("retur")}>Retur &amp; Garansi</button>
        </div>
        <div className="mag-back-bottom">
          <span className="mag-barcode light" aria-hidden="true" />
          <span className="mag-back-note">SEPATUKITA · MAJALAH KATALOG SEPATU</span>
        </div>
      </div>
    );
  };

  // halaman yang terlihat di bentangan lebar
  let leftIdx = null, rightIdx = null;
  if (flipW?.dir === "next") {
    leftIdx = sheet > 0 ? (sheet - 1) * 2 + 1 : null;
    rightIdx = sheet + 1 < sheets.length ? (sheet + 1) * 2 : null;
  } else if (flipW?.dir === "prev" && flipW) {
    leftIdx = flipW.idx > 0 ? (flipW.idx - 1) * 2 + 1 : null;
    rightIdx = sheet < sheets.length ? sheet * 2 : null;
  } else {
    leftIdx = sheet > 0 ? (sheet - 1) * 2 + 1 : null;
    rightIdx = sheet < sheets.length ? sheet * 2 : null;
  }

  const leftNo = leftIdx != null ? printedNo(leftIdx) : null;
  const rightNo = rightIdx != null ? printedNo(rightIdx) : null;
  const indicator = wide
    ? sheet === 0
      ? "Sampul Depan"
      : sheet >= sheets.length
        ? "Sampul Belakang"
        : leftNo != null && rightNo != null
          ? `Halaman ${leftNo}–${rightNo} dari ${printedTotal}`
          : `Halaman ${leftNo ?? rightNo} dari ${printedTotal}`
    : page === 0
      ? "Sampul Depan"
      : page === pages.length - 1
        ? "Sampul Belakang"
        : `Halaman ${printedNo(page)} dari ${printedTotal}`;
  const progress = wide ? (sheets.length ? (sheet / sheets.length) * 100 : 0) : ((page + 1) / pages.length) * 100;
  const atStart = wide ? sheet <= 0 && !flipW : page <= 0 && !flipN;
  const atEnd = wide ? sheet >= sheets.length && !flipW : page >= pages.length - 1 && !flipN;

  const controls = (
    <div className="mag-controls">
      <button type="button" className="mag-ctrl-btn" onClick={prev} disabled={atStart}>‹ Balik</button>
      <button type="button" className="mag-ctrl-btn mag-ctrl-toc" onClick={() => goToPage(1)}>📑 Daftar Isi</button>
      <span className="mag-indicator">{indicator}</span>
      <button type="button" className="mag-ctrl-btn mag-ctrl-toc" onClick={() => goToPage(0)}>↺ Sampul</button>
      <button type="button" className="mag-ctrl-btn" onClick={next} disabled={atEnd}>Balik ›</button>
    </div>
  );
  const progressBar = (
    <div className="mag-progress" aria-hidden="true"><div className="mag-progress-bar" style={{ width: `${progress}%` }} /></div>
  );

  if (!wide) {
    const underIdx = flipN ? (flipN.dir === "next" ? flipN.from + 1 : flipN.from - 1) : page;
    return (
      <div className="mag-book mag-book-narrow" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="mag-single">
          <div className="mag-under">{renderPage(underIdx, "single")}</div>
          {flipN && (
            <div key={`n${flipN.from}${flipN.dir}`} className={`mag-sheet mag-sheet-narrow ${flipN.dir}`} onAnimationEnd={commitNarrow}>
              <div className="mag-face front">{renderPage(flipN.from, "single")}</div>
              <div className="mag-face back">{renderPage(flipN.dir === "next" ? flipN.from + 1 : flipN.from - 1, "single")}</div>
            </div>
          )}
          <button type="button" className="mag-zone mag-zone-left" onClick={prev} disabled={page <= 0} aria-label="Halaman sebelumnya">‹</button>
          <button type="button" className="mag-zone mag-zone-right" onClick={next} disabled={page >= pages.length - 1} aria-label="Halaman berikutnya">›</button>
        </div>
        {progressBar}
        {controls}
      </div>
    );
  }

  return (
    <div className="mag-book mag-book-wide" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className={`mag-spread${leftIdx == null || rightIdx == null ? " mag-spread-single" : ""}`}>
        {leftIdx != null && (
          <div className="mag-slot mag-slot-left">{renderPage(leftIdx, "left")}</div>
        )}
        {rightIdx != null && (
          <div className="mag-slot mag-slot-right">{renderPage(rightIdx, "right")}</div>
        )}
        {flipW && (
          <div key={`w${flipW.idx}${flipW.dir}`} className={`mag-sheet mag-sheet-wide ${flipW.dir}`} onAnimationEnd={commitWide}>
            <div className="mag-face front">{renderPage(flipW.idx * 2, "right")}</div>
            <div className="mag-face back">{renderPage(flipW.idx * 2 + 1, "left")}</div>
          </div>
        )}
        <button type="button" className="mag-zone mag-zone-left" onClick={prev} disabled={sheet <= 0} aria-label="Halaman sebelumnya">‹</button>
        <button type="button" className="mag-zone mag-zone-right" onClick={next} disabled={sheet >= sheets.length} aria-label="Halaman berikutnya">›</button>
      </div>
      {progressBar}
      {controls}
    </div>
  );
}
