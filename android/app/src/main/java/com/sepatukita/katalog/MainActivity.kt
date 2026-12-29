package com.sepatukita.katalog

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.app.Activity
import android.os.Bundle
import android.speech.RecognizerIntent
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import android.content.ContentValues
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.provider.MediaStore
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.input.PasswordVisualTransformation
import kotlinx.coroutines.launch
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

// ─────────────────────────────────────────────────────────────────────────────
// SEPATUKITA — Aplikasi Android Majalah Katalog Sepatu (Kotlin + Jetpack Compose)
// Fitur: katalog ala majalah, grup merk, pencarian realtime + riwayat,
// detail produk dengan galeri, pilihan ukuran, FAVORIT, SHARE, pesan WhatsApp,
// dan VIDEO REVIEW per produk (thumbnail YouTube → buka di YouTube).
// Data: assets/products.json (bawaan) — otomatis diganti data live Supabase
// bila SUPABASE_URL + SUPABASE_ANON_KEY diisi di android/local.properties.
// ─────────────────────────────────────────────────────────────────────────────

private val Paper = Color(0xFFFFF7E8)
private val Paper2 = Color(0xFFFFEFCF)
private val Ink = Color(0xFF17120B)
private val InkSoft = Color(0xFF5C5548)
private val Accent = Color(0xFFE8490F)
private val Accent2 = Color(0xFFFFC531)

private const val WA_NUMBER = "6281234567890" // ← ganti nomor WhatsApp toko Anda

private data class BrandInfo(val slug: String, val name: String, val tagline: String, val colorHex: String)

private data class Product(
    val id: String,
    val slug: String = "",
    val brand: String,
    val brandSlug: String = "",
    val name: String,
    val category: String = "Lifestyle",
    val price: Long,
    val originalPrice: Long = 0,
    val rating: Double = 5.0,
    val sold: Int = 0,
    val badge: String = "",
    val isFeatured: Boolean = false,
    val isNew: Boolean = false,
    val imageUrl: String,
    val gallery: List<String> = emptyList(),
    val description: String = "",
    val material: String = "",
    val colorway: String = "",
    val videoUrl: String = "",
    val videoTitle: String = "",
    val sizes: List<Int> = listOf(38, 39, 40, 41, 42, 43, 44, 45),
) {
    val discountPct: Int get() = if (originalPrice > price && originalPrice > 0) ((1.0 - price.toDouble() / originalPrice) * 100).toInt() else 0
    val displayBadge: String get() = badge.ifBlank { if (discountPct > 0) "-$discountPct%" else "" }
}

private fun formatRupiah(v: Long): String {
    val symbols = DecimalFormatSymbols(Locale("id", "ID"))
    return "Rp" + DecimalFormat("#,##0", symbols).format(v)
}

private fun imageModel(url: String): String =
    if (url.startsWith("http")) url else "file:///android_asset/images/${url.substringAfterLast('/')}"

private fun youtubeId(url: String): String? =
    Regex("""(?:watch\?v=|youtu\.be/|shorts/)([\w-]{6,})""").find(url)?.groupValues?.get(1)

private fun toast(ctx: Context, msg: String) = Toast.makeText(ctx, msg, Toast.LENGTH_SHORT).show()

private fun openUrl(ctx: Context, url: String) {
    try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    catch (e: Exception) { toast(ctx, "Tidak bisa membuka link") }
}

private fun shareProduct(ctx: Context, p: Product) {
    val text = "${p.name} (${p.brand}) — ${formatRupiah(p.price)} di aplikasi SEPATUKITA"
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, p.name)
        putExtra(Intent.EXTRA_TEXT, text)
    }
    ctx.startActivity(Intent.createChooser(intent, "Bagikan produk"))
}

// ── Parsing data bawaan (assets/products.json) ───────────────────────────────
private fun parseBundled(ctx: Context): Pair<List<BrandInfo>, List<Product>> {
    val brands = mutableListOf<BrandInfo>()
    val products = mutableListOf<Product>()
    try {
        val raw = ctx.assets.open("products.json").bufferedReader().use { it.readText() }
        val root = JSONObject(raw)
        val bArr: JSONArray = root.optJSONArray("brands") ?: JSONArray()
        for (i in 0 until bArr.length()) {
            val b = bArr.optJSONObject(i) ?: continue
            brands.add(BrandInfo(b.optString("slug"), b.optString("name"), b.optString("tagline"), b.optString("color", "#111111")))
        }
        val pArr: JSONArray = root.optJSONArray("products") ?: JSONArray()
        for (i in 0 until pArr.length()) products.add(parseProductJson(pArr.optJSONObject(i) ?: continue))
    } catch (e: Exception) { /* biarkan kosong */ }
    return brands to products
}

private fun jsonStringList(arr: JSONArray?): List<String> {
    if (arr == null) return emptyList()
    return (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
}

private fun jsonIntList(arr: JSONArray?): List<Int> {
    if (arr == null) return emptyList()
    return (0 until arr.length()).map { arr.optInt(it) }.filter { it > 0 }
}

private fun parseProductJson(o: JSONObject): Product {
    val brandObj = o.optJSONObject("brands")
    return Product(
        id = o.optString("id"),
        slug = o.optString("slug"),
        brand = brandObj?.optString("name") ?: o.optString("brand_name", o.optString("brand", "Lainnya")),
        brandSlug = brandObj?.optString("slug") ?: o.optString("brand_slug"),
        name = o.optString("name"),
        category = o.optString("category", "Lifestyle"),
        price = o.optLong("price"),
        originalPrice = o.optLong("original_price"),
        rating = o.optDouble("rating", 5.0),
        sold = o.optInt("sold"),
        badge = o.optString("badge"),
        isFeatured = o.optBoolean("is_featured"),
        isNew = o.optBoolean("is_new"),
        imageUrl = o.optString("image_url"),
        gallery = jsonStringList(o.optJSONArray("gallery")),
        description = o.optString("description"),
        material = o.optString("material"),
        colorway = o.optString("colorway"),
        videoUrl = o.optString("video_url"),
        videoTitle = o.optString("video_title"),
        sizes = jsonIntList(o.optJSONArray("sizes")).ifEmpty { listOf(38, 39, 40, 41, 42, 43, 44, 45) },
    )
}

// ── Ambil katalog live dari Supabase (REST API) ──────────────────────────────
private suspend fun fetchSupabaseProducts(url: String, anonKey: String): List<Product>? = withContext(Dispatchers.IO) {
    try {
        val conn = (URL("$url/rest/v1/products?select=*,brands:brand_id(name,slug)&is_active=eq.true&order=created_at.desc&limit=200").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            setRequestProperty("apikey", anonKey)
            setRequestProperty("Authorization", "Bearer $anonKey")
            connectTimeout = 8000
            readTimeout = 12000
        }
        if (conn.responseCode !in 200..299) return@withContext null
        val text = conn.inputStream.bufferedReader().use { it.readText() }
        val arr = JSONArray(text)
        if (arr.length() == 0) return@withContext null
        (0 until arr.length()).mapNotNull { parseProductJson(arr.optJSONObject(it) ?: return@mapNotNull null).takeIf { p -> p.name.isNotBlank() } }
    } catch (e: Exception) { null }
}

// ── Theme ────────────────────────────────────────────────────────────────────
@Composable
private fun SepatuKitaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(primary = Ink, secondary = Accent, background = Paper, surface = Color.White),
        content = content,
    )
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { SepatuKitaTheme { SepatuApp() } }
    }
}

// ── Komponen kartu produk ────────────────────────────────────────────────────
@Composable
private fun ProductCard(p: Product, isFav: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit, onFav: () -> Unit) {
    Card(
        modifier = modifier.clickable { onClick() },
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(2.5.dp, Ink),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
    ) {
        Column {
            Box {
                AsyncImage(
                    model = imageModel(p.imageUrl), contentDescription = p.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxWidth().aspectRatio(1f).background(Paper2),
                )
                if (p.displayBadge.isNotBlank()) {
                    Box(
                        Modifier.padding(10.dp).clip(RoundedCornerShape(999.dp)).background(Accent)
                            .border(2.dp, Ink, RoundedCornerShape(999.dp)).padding(horizontal = 10.dp, vertical = 3.dp)
                    ) { Text(p.displayBadge, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Black) }
                }
                Box(
                    Modifier.align(Alignment.TopEnd).padding(10.dp).size(38.dp).clip(CircleShape)
                        .background(if (isFav) Accent else Color.White).border(2.dp, Ink, CircleShape)
                        .clickable { onFav() },
                    contentAlignment = Alignment.Center,
                ) { Text("♥", color = if (isFav) Color.White else Color(0xFF999999), fontSize = 17.sp, fontWeight = FontWeight.Bold) }
                if (p.videoUrl.isNotBlank()) {
                    Box(
                        Modifier.align(Alignment.BottomStart).padding(10.dp).clip(RoundedCornerShape(999.dp))
                            .background(Color(0xD9000000)).padding(horizontal = 10.dp, vertical = 4.dp)
                    ) { Text("▶ Video", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                }
            }
            Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text("${p.brand} · ${p.category}", color = Accent, fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 1.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(p.name, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Bold, fontSize = 16.sp, lineHeight = 19.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text("★ ${"%.1f".format(Locale.US, p.rating)} · Terjual ${p.sold}", color = InkSoft, fontSize = 11.sp)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(formatRupiah(p.price), fontWeight = FontWeight.Black, fontSize = 15.sp)
                    if (p.discountPct > 0) Text(formatRupiah(p.originalPrice), color = Color(0xFFA2937A), fontSize = 11.sp)
                }
            }
        }
    }
}

@Composable
private fun ChipPill(text: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.clip(RoundedCornerShape(999.dp))
            .background(if (selected) Ink else Color.White)
            .border(2.dp, Ink, RoundedCornerShape(999.dp))
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 8.dp)
    ) {
        Text(text, color = if (selected) Paper else Ink, fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

// ── Aplikasi utama ───────────────────────────────────────────────────────────
@Composable
private fun SepatuApp() {
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences("sepatukita", Context.MODE_PRIVATE) }

    var brands by remember { mutableStateOf<List<BrandInfo>>(emptyList()) }
    var products by remember { mutableStateOf<List<Product>>(emptyList()) }
    var source by remember { mutableStateOf("Memuat…") }

    var tab by remember { mutableStateOf(0) } // 0 Beranda · 1 Cari · 2 Favorit · 3 Tentang
    var query by remember { mutableStateOf("") }
    var brandFilter by remember { mutableStateOf("Semua") }
    var catFilter by remember { mutableStateOf("Semua") }
    var priceFilter by remember { mutableStateOf("Semua Harga") }
    var sort by remember { mutableStateOf("Pilihan Editor") }
    var selected by remember { mutableStateOf<Product?>(null) }
    var favorites by remember { mutableStateOf(prefs.getStringSet("fav_ids", emptySet())?.toSet() ?: emptySet()) }
    var history by remember { mutableStateOf(prefs.getString("history", "")?.split("\n")?.filter { it.isNotBlank() } ?: emptyList()) }

    LaunchedEffect(Unit) {
        val (b, p) = withContext(Dispatchers.IO) { parseBundled(ctx) }
        brands = b; products = p; source = "Data Bawaan"
        val anon = BuildConfig.SUPABASE_ANON_KEY
        if (anon.isNotBlank() && !anon.contains("ISI_")) {
            val live = fetchSupabaseProducts(BuildConfig.SUPABASE_URL, anon)
            if (!live.isNullOrEmpty()) { products = live; source = "Supabase Live" }
        }
    }

    fun toggleFav(id: String) {
        favorites = if (favorites.contains(id)) favorites - id else favorites + id
        prefs.edit().putStringSet("fav_ids", favorites).apply()
        toast(ctx, if (favorites.contains(id)) "Disimpan ke favorit ♥" else "Dihapus dari favorit")
    }

    fun submitSearch(q: String = query) {
        val v = q.trim(); if (v.isBlank()) return
        history = (listOf(v) + history.filter { !it.equals(v, ignoreCase = true) }).take(8)
        prefs.edit().putString("history", history.joinToString("\n")).apply()
    }


    // Pencarian suara via dialog bawaan Android (Speech ... RecognizerIntent)
    val speechLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val texts = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            texts?.firstOrNull()?.let { query = it; submitSearch(it) }
        }
    }
    fun startVoiceSearch() {
        try {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "id-ID")
                putExtra(RecognizerIntent.EXTRA_PROMPT, "Sebutkan sepatu yang dicari…\ncth: Nike Dunk Panda")
            }
            speechLauncher.launch(intent)
        } catch (e: Exception) {
            toast(ctx, "Pencarian suara tidak tersedia di perangkat ini")
        }
    }

    fun openProduct(p: Product) { selected = p }

    val brandNames = remember(products) { products.map { it.brand }.distinct().sorted() }
    val filtered = remember(products, query, brandFilter, catFilter, priceFilter, sort) {
        val q = query.trim().lowercase()
        var list = products.filter { p ->
            if (brandFilter != "Semua" && p.brand != brandFilter) return@filter false
            if (catFilter != "Semua" && p.category != catFilter) return@filter false
            val priceOk = when (priceFilter) {
                "‹ Rp500rb" -> p.price < 500_000
                "Rp500rb–1,5jt" -> p.price in 500_000..1_500_000
                "› Rp1,5jt" -> p.price > 1_500_000
                else -> true
            }
            if (!priceOk) return@filter false
            if (q.isNotBlank()) {
                val hay = "${p.name} ${p.brand} ${p.category} ${p.colorway} ${p.description}".lowercase()
                if (!q.split(Regex("\\s+")).all { hay.contains(it) }) return@filter false
            }
            true
        }
        list = when (sort) {
            "Terlaris" -> list.sortedByDescending { it.sold }
            "Rating" -> list.sortedByDescending { it.rating }
            "Harga Terendah" -> list.sortedBy { it.price }
            "Harga Tertinggi" -> list.sortedByDescending { it.price }
            "Paling Baru" -> list.sortedByDescending { it.isNew }
            else -> list.sortedWith(compareByDescending<Product> { it.isFeatured }.thenByDescending { it.sold })
        }
        list
    }

    val featured = products.filter { it.isFeatured }
    val etalasePreview = products.sortedWith(compareByDescending<Product> { it.isNew }.thenByDescending { it.isFeatured }.thenByDescending { it.sold }).take(10)
    val hero = featured.firstOrNull() ?: products.firstOrNull()
    val favProducts = products.filter { favorites.contains(it.id) }
    val categories = listOf("Semua") + products.map { it.category }.distinct()

    BackHandler(enabled = selected != null) { selected = null }

    Surface(Modifier.fillMaxSize(), color = Paper) {
        val detail = selected
        if (detail != null) {
            DetailScreen(
                p = detail,
                isFav = favorites.contains(detail.id),
                related = products.filter { it.id != detail.id && (it.brand == detail.brand || it.category == detail.category) }.take(6),
                onBack = { selected = null },
                onFav = { toggleFav(detail.id) },
                onOpen = { openProduct(it) },
            )
            return@Surface
        }
        Column(Modifier.fillMaxSize()) {
            // ── Masthead ──
            Column(
                Modifier.fillMaxWidth().background(Paper).border(BorderStroke(0.dp, Color.Transparent))
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("EDISI №29 · ${java.text.SimpleDateFormat("d MMM yyyy", Locale("id", "ID")).format(java.util.Date())}", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = InkSoft, letterSpacing = 1.sp)
                    Box(Modifier.clip(RoundedCornerShape(999.dp)).background(Ink).padding(horizontal = 10.dp, vertical = 3.dp)) {
                        Text(if (source == "Supabase Live") "● Supabase Live" else "● $source", color = Paper, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    }
                }
                Text("SEPATU", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 44.sp, color = Ink, modifier = Modifier.clickable { tab = 0 })
                Text("KITA", fontFamily = FontFamily.Serif, fontStyle = FontStyle.Italic, fontWeight = FontWeight.Black, fontSize = 20.sp, color = Accent, modifier = Modifier.offset(y = (-6).dp).clickable { tab = 0 })
                Text("MAJALAH KATALOG SEPATU DIGITAL", fontSize = 9.sp, fontWeight = FontWeight.Black, color = Accent, letterSpacing = 3.sp)
            }
            Box(Modifier.fillMaxWidth().background(Ink).padding(vertical = 6.dp)) {
                Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 8.dp)) {
                    Text("🔥 PROMO — diskon hingga 30%  ·  Compass & Ventela: karya anak negeri 🇮🇩  ·  Setiap produk ada video review-nya  ·  ", color = Accent2, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                }
            }

            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 14.dp)) {
                when (tab) {
                    1 -> { // ───── CARI ─────
                        Text("Pencarian Produk", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 30.sp)
                        Text("${filtered.size} hasil untuk “${query.ifBlank { "semua" }}”", color = Accent, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Spacer(Modifier.height(12.dp))
                        OutlinedTextField(
                            value = query, onValueChange = { query = it }, singleLine = true,
                            placeholder = { Text("Cari sepatu, merk, kategori…") },
                            shape = RoundedCornerShape(999.dp),
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                            keyboardActions = KeyboardActions(onSearch = { submitSearch() }),
                            modifier = Modifier.fillMaxWidth(),
                            trailingIcon = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("🎤", Modifier.clickable { startVoiceSearch() }.padding(horizontal = 8.dp), fontSize = 20.sp, color = Accent)
                                    Text("⌕ Cari", Modifier.clickable { submitSearch() }.padding(end = 8.dp), color = Accent, fontWeight = FontWeight.Black)
                                }
                            },
                        )
                        if (history.isNotEmpty()) {
                            Spacer(Modifier.height(12.dp))
                            Text("TERAKHIR DICARI", fontSize = 11.sp, fontWeight = FontWeight.Black, color = InkSoft, letterSpacing = 1.sp)
                            Spacer(Modifier.height(6.dp))
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                history.forEach { h -> ChipPill(h, false) { query = h; submitSearch(h) } }
                                ChipPill("Hapus riwayat", false) { history = emptyList(); prefs.edit().putString("history", "").apply() }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Text("POPULER 🔥", fontSize = 11.sp, fontWeight = FontWeight.Black, color = InkSoft, letterSpacing = 1.sp)
                        Spacer(Modifier.height(6.dp))
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Nike Dunk", "Samba", "Compass", "New Balance 530", "Chuck 70", "Vans", "sepatu lokal").forEach { h ->
                                ChipPill(h, false) { query = h; submitSearch(h) }
                            }
                        }
                        Spacer(Modifier.height(14.dp))
                        BrandChips(brandNames, brandFilter) { brandFilter = it }
                        Spacer(Modifier.height(16.dp))
                        if (filtered.isEmpty()) {
                            EmptyBox("👟", "Produk tidak ditemukan", "Coba kata kunci atau reset filter di Beranda.") { brandFilter = "Semua"; catFilter = "Semua"; priceFilter = "Semua Harga"; query = "" }
                        } else {
                            filtered.chunked(2).forEach { row ->
                                Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    row.forEach { p -> ProductCard(p, favorites.contains(p.id), Modifier.weight(1f), { openProduct(p) }) { toggleFav(p.id) } }
                                    if (row.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                        }
                    }
                    2 -> { // ───── FAVORIT ─────
                        Text("Favorit Saya", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 30.sp)
                        Text("${favProducts.size} sepatu tersimpan", color = Accent, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Spacer(Modifier.height(14.dp))
                        if (favProducts.isEmpty()) {
                            EmptyBox("♥", "Belum ada favorit", "Tekan tombol ♥ pada produk untuk menyimpannya di sini.") { tab = 0 }
                        } else {
                            favProducts.chunked(2).forEach { row ->
                                Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    row.forEach { p -> ProductCard(p, true, Modifier.weight(1f), { openProduct(p) }) { toggleFav(p.id) } }
                                    if (row.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                        }
                    }
                    4 -> { // ───── AI STUDIO ─────
                        AiStudioScreen(prefs)
                    }
                    3 -> { // ───── TENTANG ─────
                        Text("Tentang SEPATUKITA", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 30.sp)
                        Spacer(Modifier.height(10.dp))
                        Card(shape = RoundedCornerShape(18.dp), border = BorderStroke(2.5.dp, Ink), colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                InfoRow("Sumber data katalog", source)
                                InfoRow("Jumlah produk", "${products.size} sepatu")
                                InfoRow("Jumlah merk", "${brandNames.size} merk")
                                InfoRow("Video review", "${products.count { it.videoUrl.isNotBlank() }} produk")
                                InfoRow("Pengiriman", "Ke seluruh Indonesia")
                                InfoRow("Versi aplikasi", "1.0.0 · Edisi №29")
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                        Text("Belanja & bantuan", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Bold, fontSize = 22.sp)
                        Text(
                            "Semua produk dilengkapi foto, harga Rupiah, dan video review yang bisa langsung diputar.\n" +
                            "Tekan ♥ pada produk untuk menyimpannya ke favorit.\n" +
                            "Butuh bantuan memilih ukuran atau memesan? Sapa kami lewat WhatsApp dari halaman produk — kami siap membantu.",
                            color = InkSoft, lineHeight = 22.sp, fontSize = 14.sp,
                        )
                        Spacer(Modifier.height(16.dp))
                        Text("Merk dalam katalog ini", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Bold, fontSize = 22.sp)
                        Spacer(Modifier.height(8.dp))
                        brands.forEach { b ->
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 4.dp)) {
                                Box(Modifier.size(36.dp).clip(CircleShape).background(parseColorSafe(b.colorHex)).border(2.dp, Ink, CircleShape), contentAlignment = Alignment.Center) {
                                    Text(b.name.filter { it.isLetter() }.take(2).uppercase(), color = Color.White, fontWeight = FontWeight.Black, fontSize = 12.sp)
                                }
                                Spacer(Modifier.width(10.dp))
                                Column { Text(b.name, fontWeight = FontWeight.Black); Text(b.tagline, color = InkSoft, fontSize = 12.sp) }
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                        Text("Belanja sepatu favoritmu dengan aman dan nyaman — pengiriman ke seluruh Indonesia.", color = InkSoft, fontSize = 12.sp)
                    }
                    else -> { // ───── BERANDA ─────
                        // Hero / sampul majalah
                        if (hero != null) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.clip(RoundedCornerShape(999.dp)).background(Accent2).border(2.dp, Ink, RoundedCornerShape(999.dp)).padding(horizontal = 10.dp, vertical = 4.dp)) {
                                    Text("EDISI KHUSUS · SNEAKERS", fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 1.sp)
                                }
                            }
                            Spacer(Modifier.height(10.dp))
                            Text("Langkah Pertama\nMenuju Gaya №1", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 38.sp, lineHeight = 40.sp)
                            Spacer(Modifier.height(8.dp))
                            Text("Foto produk jernih, harga Rupiah, grup merk lengkap — dan video review untuk SETIAP produk. Ketuk produk untuk menonton videonya!", color = InkSoft, fontSize = 14.sp, lineHeight = 20.sp)
                            Spacer(Modifier.height(12.dp))
                            OutlinedTextField(
                                value = query, onValueChange = { query = it; tab = 1 }, singleLine = true,
                                placeholder = { Text("Cari sepatu… mis. “Nike Dunk”") },
                                shape = RoundedCornerShape(999.dp), modifier = Modifier.fillMaxWidth(),
                                trailingIcon = {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text("🎤", Modifier.clickable { startVoiceSearch() }.padding(horizontal = 8.dp), fontSize = 20.sp, color = Accent)
                                        Text("⌕", Modifier.padding(end = 10.dp), color = Accent, fontSize = 20.sp, fontWeight = FontWeight.Black)
                                    }
                                },
                            )
                            Spacer(Modifier.height(14.dp))
                            // Sampul
                            Card(
                                Modifier.fillMaxWidth().clickable { openProduct(hero) },
                                shape = RoundedCornerShape(6.dp), border = BorderStroke(3.dp, Ink),
                                elevation = CardDefaults.cardElevation(defaultElevation = 8.dp),
                            ) {
                                Box {
                                    AsyncImage(imageModel(hero.imageUrl), hero.name, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxWidth().height(360.dp).background(Paper2))
                                    Box(Modifier.align(Alignment.BottomStart).fillMaxWidth().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xE6000000)))).padding(16.dp)) {
                                        Column {
                                            Text("SAMPUL EDISI INI", color = Accent2, fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 3.sp)
                                            Text("${hero.brand} ${hero.name}", fontFamily = FontFamily.Serif, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 22.sp)
                                            Text(formatRupiah(hero.price), color = Accent2, fontWeight = FontWeight.Black, fontSize = 16.sp)
                                        }
                                    }
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("${products.size} produk · ${brandNames.size} merk · ${products.count { it.videoUrl.isNotBlank() }} video", color = InkSoft, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                Text("||||| || |||| |", fontSize = 11.sp, color = InkSoft)
                            }
                        }

                        // Pilihan editor
                        if (featured.isNotEmpty()) {
                            Spacer(Modifier.height(22.dp))
                            SectionTitle("Pilihan Editor", "kurasi minggu ini")
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                                items(featured) { p ->
                                    Card(
                                        Modifier.width(260.dp).clickable { openProduct(p) },
                                        shape = RoundedCornerShape(18.dp), border = BorderStroke(2.5.dp, Ink),
                                        colors = CardDefaults.cardColors(containerColor = Color.White),
                                        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                                    ) {
                                        Column {
                                            AsyncImage(imageModel(p.imageUrl), p.name, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxWidth().height(160.dp).background(Paper2))
                                            Column(Modifier.padding(12.dp)) {
                                                Text("${p.brand} · ${formatRupiah(p.price)}", color = Accent, fontSize = 11.sp, fontWeight = FontWeight.Black)
                                                Text(p.name, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Bold, fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                Text("▶ Tonton videonya", color = Accent, fontWeight = FontWeight.Black, fontSize = 13.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Etalase: produk terbaru (termasuk yang baru ditambahkan via Supabase) otomatis mejeng di sini
                        if (etalasePreview.isNotEmpty()) {
                            Spacer(Modifier.height(22.dp))
                            SectionTitle("Etalase Produk", "terbaru")
                            Text("Produk terbaru — termasuk yang baru di-upload admin — otomatis tampil di etalase ini.", color = InkSoft, fontSize = 12.sp)
                            Spacer(Modifier.height(8.dp))
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                                items(etalasePreview) { p ->
                                    ProductCard(p, favorites.contains(p.id), Modifier.width(190.dp), { openProduct(p) }) { toggleFav(p.id) }
                                }
                            }
                        }

                        // Merk + kategori + harga + urutan
                        Spacer(Modifier.height(18.dp))
                        SectionTitle("Jelajahi Berdasarkan Merk", "semua merk")
                        BrandChips(brandNames, brandFilter) { brandFilter = it }
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            categories.forEach { c -> ChipPill(c, catFilter == c) { catFilter = c } }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Semua Harga", "‹ Rp500rb", "Rp500rb–1,5jt", "› Rp1,5jt").forEach { pf -> ChipPill(pf, priceFilter == pf) { priceFilter = pf } }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Pilihan Editor", "Paling Baru", "Terlaris", "Rating", "Harga Terendah", "Harga Tertinggi").forEach { s -> ChipPill(s, sort == s) { sort = s } }
                        }

                        Spacer(Modifier.height(20.dp))
                        SectionTitle("Katalog Produk", "${filtered.size} sepatu")
                        Spacer(Modifier.height(8.dp))
                        if (products.isEmpty()) {
                            Text("Memuat katalog…", color = InkSoft, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(80.dp))
                        } else if (filtered.isEmpty()) {
                            EmptyBox("🔍", "Tidak ada produk cocok", "Ubah filter merk / kategori / harga.") { brandFilter = "Semua"; catFilter = "Semua"; priceFilter = "Semua Harga"; query = "" }
                        } else {
                            filtered.chunked(2).forEach { row ->
                                Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    row.forEach { p -> ProductCard(p, favorites.contains(p.id), Modifier.weight(1f), { openProduct(p) }) { toggleFav(p.id) } }
                                    if (row.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                        }

                        // Galeri merk
                        if (brands.isNotEmpty()) {
                            Spacer(Modifier.height(18.dp))
                            SectionTitle("Galeri Merk", "ketuk untuk memfilter")
                            Spacer(Modifier.height(8.dp))
                            brands.forEach { b ->
                                val count = products.count { it.brand == b.name }
                                if (count > 0) {
                                    Card(
                                        Modifier.fillMaxWidth().padding(bottom = 10.dp).clickable { brandFilter = b.name },
                                        shape = RoundedCornerShape(16.dp), border = BorderStroke(2.dp, Ink),
                                        colors = CardDefaults.cardColors(containerColor = Color.White),
                                    ) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                            Box(Modifier.size(48.dp).clip(CircleShape).background(parseColorSafe(b.colorHex)).border(2.dp, Ink, CircleShape), contentAlignment = Alignment.Center) {
                                                Text(b.name.filter { it.isLetter() }.take(2).uppercase(), color = Color.White, fontWeight = FontWeight.Black)
                                            }
                                            Spacer(Modifier.width(12.dp))
                                            Column(Modifier.weight(1f)) {
                                                Text(b.name, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                                                Text(b.tagline, color = InkSoft, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                            Text("$count produk →", color = Accent, fontWeight = FontWeight.Black, fontSize = 13.sp)
                                        }
                                    }
                                }
                            }
                        }

                        Spacer(Modifier.height(22.dp))
                        Card(shape = RoundedCornerShape(20.dp), border = BorderStroke(2.5.dp, Ink), colors = CardDefaults.cardColors(containerColor = Ink), modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(20.dp)) {
                                Text("RUBRIK · KOLEKTOR'S CORNER", color = Accent2, fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 2.sp)
                                Text("Koleksi itu bukan sekadar sepatu — ia cerita yang kamu pakai.", fontFamily = FontFamily.Serif, color = Paper, fontWeight = FontWeight.Bold, fontSize = 24.sp, lineHeight = 28.sp)
                                Spacer(Modifier.height(8.dp))
                                Text("Setiap pasang dilengkapi video review agar kamu bisa menilai kualitas, fitting, dan gayanya sebelum membeli. Selamat berburu, Sneakerhead!", color = Color(0xFFD9CFBA), fontSize = 14.sp, lineHeight = 20.sp)
                            }
                        }
                        Spacer(Modifier.height(26.dp))
                        Text("SEPATUKITA Indonesia 🇮🇩", fontWeight = FontWeight.Bold, color = InkSoft, fontSize = 12.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
                        Spacer(Modifier.height(10.dp))
                    }
                }
            }

            // ── Navigasi bawah ala Android ──
            NavigationBar(containerColor = Ink) {
                val items = listOf(Triple(0, "🏠", "Beranda"), Triple(1, "⌕", "Cari"), Triple(2, "♥", "Favorit"), Triple(3, "ℹ", "Tentang"), Triple(4, "🤖", "AI Studio"))
                items.forEach { (idx, icon, label) ->
                    NavigationBarItem(
                        selected = tab == idx,
                        onClick = { tab = idx },
                        icon = { Text(icon, fontSize = 20.sp) },
                        label = { Text(if (idx == 2 && favorites.isNotEmpty()) "$label (${favorites.size})" else label, fontSize = 11.sp, fontWeight = FontWeight.Bold) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Accent2, selectedTextColor = Accent2,
                            unselectedIconColor = Color(0xFFCBBFA5), unselectedTextColor = Color(0xFFCBBFA5),
                            indicatorColor = Color.Transparent,
                        ),
                    )
                }
            }
        }
    }
}

@Composable
private fun BrandChips(names: List<String>, selected: String, onSelect: (String) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        ChipPill("🌐 Semua Merk", selected == "Semua") { onSelect("Semua") }
        names.forEach { n -> ChipPill(n, selected == n) { onSelect(n) } }
    }
}

@Composable
private fun SectionTitle(title: String, sub: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 26.sp)
        Box(Modifier.clip(RoundedCornerShape(999.dp)).background(Accent2).border(1.5.dp, Ink, RoundedCornerShape(999.dp)).padding(horizontal = 8.dp, vertical = 2.dp)) {
            Text(sub, fontSize = 10.sp, fontWeight = FontWeight.Black, color = Accent)
        }
    }
}

@Composable
private fun EmptyBox(emoji: String, title: String, msg: String, onAction: (() -> Unit)? = null) {
    Card(shape = RoundedCornerShape(20.dp), border = BorderStroke(2.5.dp, Ink), colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(28.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(emoji, fontSize = 48.sp, color = Accent)
            Text(title, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 24.sp)
            Text(msg, color = InkSoft, fontSize = 14.sp)
            if (onAction != null) {
                Spacer(Modifier.height(12.dp))
                Button(onClick = onAction, colors = ButtonDefaults.buttonColors(containerColor = Accent), shape = RoundedCornerShape(999.dp)) {
                    Text("Reset / Jelajahi", fontWeight = FontWeight.Black)
                }
            }
        }
    }
}

@Composable
private fun InfoRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = InkSoft, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        Text(value, fontWeight = FontWeight.Black, fontSize = 13.sp)
    }
}

private fun parseColorSafe(hex: String): Color = try {
    val v = android.graphics.Color.parseColor(hex)
    Color(v)
} catch (e: Exception) { Ink }

// ── Layar Detail Produk + Video ──────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// 🤖 AI STUDIO (Android): kunci Gemini sendiri + buat gambar etalase baru dari
// foto upload dengan AI Gemini. Produk diminta tetap persis sama; hanya
// adegan/latar yang baru. Kunci tersimpan hanya di perangkat (SharedPreferences).
// ─────────────────────────────────────────────────────────────────────────────

private fun decodeScaledImage(ctx: Context, uri: Uri): Bitmap? {
    return try {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
        if (opts.outWidth <= 0 || opts.outHeight <= 0) return null
        var sample = 1
        while (opts.outWidth / (sample * 2) >= 1024 || opts.outHeight / (sample * 2) >= 1024) sample *= 2
        val o2 = BitmapFactory.Options().apply { inSampleSize = sample }
        ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, o2) }
    } catch (e: Exception) { null }
}

private fun googleErrorMessage(body: String): String {
    return try {
        JSONObject(body).optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() } ?: body.take(180)
    } catch (e: Exception) { body.take(180) }
}

private fun geminiPostRaw(model: String, key: String, body: JSONObject): Pair<Int, String> {
    val url = URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent")
    val conn = url.openConnection() as HttpURLConnection
    conn.requestMethod = "POST"
    conn.doOutput = true
    conn.connectTimeout = 30000
    conn.readTimeout = 180000
    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
    conn.setRequestProperty("x-goog-api-key", key)
    conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
    val code = conn.responseCode
    val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.readText() ?: ""
    conn.disconnect()
    return code to text
}

private fun geminiEditImage(key: String, b64: String, mime: String, prompt: String): Bitmap {
    val models = listOf("gemini-nano-banana-3", "gemini-nano-banana-2.1", "gemini-3.1-flash-image", "gemini-3-pro-image", "gemini-2.5-flash-image", "gemini-2.5-flash-image-preview")
    var lastError = "Semua model gambar Gemini gagal"
    var firstError: String? = null
    for (model in models) {
        val body = JSONObject().put("contents", JSONArray().put(JSONObject().put("parts", JSONArray()
            .put(JSONObject().put("text", prompt))
            .put(JSONObject().put("inline_data", JSONObject().put("mime_type", mime).put("data", b64))))))
            .put("generationConfig", JSONObject().put("responseModalities", JSONArray().put("TEXT").put("IMAGE")))
        val (code, text) = geminiPostRaw(model, key, body)
        if (code == 404 || code == 403) {
            val msg = "HTTP $code: " + googleErrorMessage(text)
            if (firstError == null) firstError = msg
            lastError = msg
            continue
        }
        if (code !in 200..299) throw IllegalStateException("HTTP $code: " + googleErrorMessage(text))
        val parts = JSONObject(text).getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts")
        for (i in 0 until parts.length()) {
            val p = parts.getJSONObject(i)
            val inline = when {
                p.has("inlineData") -> p.getJSONObject("inlineData")
                p.has("inline_data") -> p.getJSONObject("inline_data")
                else -> null
            }
            val d = inline?.optString("data") ?: ""
            if (d.isNotEmpty()) {
                val bytes = Base64.decode(d, Base64.DEFAULT)
                val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                if (bmp != null) return bmp
            }
        }
        val txt = StringBuilder()
        for (i in 0 until parts.length()) txt.append(parts.getJSONObject(i).optString("text"))
        throw IllegalStateException(if (txt.isNotBlank()) "AI hanya menjawab teks: " + txt.toString().take(160) else "Balasan AI tidak berisi gambar — coba lagi")
    }
    throw IllegalStateException(firstError ?: lastError)
}

private fun testGeminiKey(key: String): String {
    val textModels = listOf("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-2.5-flash")
    var lastError = "Semua model teks tidak tersedia untuk kunci ini"
    var firstError: String? = null
    for (model in textModels) {
        val body = JSONObject().put("contents", JSONArray().put(JSONObject().put("parts", JSONArray().put(JSONObject().put("text", "Reply only: OK")))))
        val (code, text) = geminiPostRaw(model, key, body)
        if (code == 404 || code == 403) {
            val msg = "HTTP $code: " + googleErrorMessage(text)
            if (firstError == null) firstError = msg
            lastError = msg
            continue
        }
        if (code !in 200..299) throw IllegalStateException("HTTP $code: " + googleErrorMessage(text))
        val parts = JSONObject(text).getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts")
        val sb = StringBuilder()
        for (i in 0 until parts.length()) sb.append(parts.getJSONObject(i).optString("text"))
        return sb.toString().trim().ifBlank { "(balasan kosong)" }
    }
    throw IllegalStateException(firstError ?: lastError)
}

private fun saveBitmapToGallery(ctx: Context, bmp: Bitmap): Boolean {
    return try {
        val name = "sepatukita-" + System.currentTimeMillis() + ".jpg"
        if (Build.VERSION.SDK_INT >= 29) {
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, name)
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/SEPATUKITA")
            }
            val uri = ctx.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return false
            ctx.contentResolver.openOutputStream(uri)?.use { bmp.compress(Bitmap.CompressFormat.JPEG, 92, it) } ?: return false
            true
        } else {
            val dir = File(ctx.getExternalFilesDir(android.os.Environment.DIRECTORY_PICTURES), "SEPATUKITA")
            dir.mkdirs()
            FileOutputStream(File(dir, name)).use { bmp.compress(Bitmap.CompressFormat.JPEG, 92, it) }
        }
    } catch (e: Exception) { false }
}

private fun buildImagePrompt(productName: String, scene: String, strength: String = "studio"): String {
    val identity = productName.trim().ifBlank { "the shoe in the reference photo" }
    val level = when (strength) {
        "subtle" -> "Keep the scene very close to the original photograph; only tidy and clean up the background slightly. Change as little as possible."
        "cinematic" -> "COMPLETELY REPLACE the background and re-light the whole scene dramatically: a brand-new cinematic environment with depth, atmosphere, a visible floor/horizon and softly blurred surroundings; the original background must not remain visible anywhere. The result must clearly look like a different, high-end photo shoot of exactly the same product."
        else -> "COMPLETELY REPLACE the background — the original background must not remain visible anywhere. Build a brand-new studio scene from scratch around the unchanged product, with a visible floor surface, a horizon line and softly blurred environmental depth behind the product. The result must clearly look like a different photo shoot of exactly the same product."
    }
    return "Create a NEW professional etalase (catalog) product photograph of $identity, using the uploaded reference photo as the exact product.\n" +
        "PRESERVE THE PRODUCT EXACTLY: identical shape, silhouette, proportions, colors, materials, logo, printed text, stitching, sole pattern and every small detail. It must be the same physical shoe photographed again — not redrawn, not redesigned, not beautified, not recolored.\n" +
        "MATCH THE REFERENCE PHOTO: keep the same camera angle, shooting distance, perspective and lens feel as the uploaded photo so the product proportions stay natural and unchanged.\n" +
        "TRANSFORMATION LEVEL: $level\n" +
        "NEW SCENE (background and presentation only): $scene.\n" +
        "LIGHTING: soft diffused studio lighting, overall mood soft and even, true-to-life colors.\n" +
        "COMPOSITION: square 1:1 frame, product centered and filling about 80% of the frame, fully visible with a comfortable margin, one soft natural contact shadow under the sole.\n" +
        "QUALITY: photorealistic professional product photography, tack-sharp focus on the product, true colors, high-resolution advertising quality.\n" +
        "DO NOT: change the product design, colors or proportions; add, remove or invent parts, logos or text; add extra shoes, people, props, packaging or watermarks; no illustration, cartoon or CGI look; never blur the product."
}

private fun bgSignature(bmp: Bitmap): List<IntArray>? {
    return try {
        val small = Bitmap.createScaledBitmap(bmp, 48, 48, true)
        val corners = listOf(0 to 0, 42 to 0, 0 to 42, 42 to 42)
        corners.map { (x0, y0) ->
            var r = 0; var g = 0; var b = 0; var n = 0
            for (yy in y0 until y0 + 6) for (xx in x0 until x0 + 6) {
                val px = small.getPixel(xx, yy)
                r += android.graphics.Color.red(px); g += android.graphics.Color.green(px); b += android.graphics.Color.blue(px); n++
            }
            intArrayOf(r / n, g / n, b / n)
        }
    } catch (e: Exception) { null }
}

@Composable
private fun AiStudioScreen(prefs: SharedPreferences) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var key by remember { mutableStateOf(prefs.getString("gemini_key", "") ?: "") }
    var style by remember { mutableStateOf("Studio Catalog") }
    var productName by remember { mutableStateOf("") }
    var strength by remember { mutableStateOf("studio") }
    var srcBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var srcB64 by remember { mutableStateOf("") }
    var srcMime by remember { mutableStateOf("image/jpeg") }
    var outBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    val scenes = mapOf(
        "Studio Catalog" to "clean seamless studio background, soft shadow, centered product photography",
        "Street Editorial" to "worn by a young model with street style outfit, urban city background, natural light, editorial magazine photo",
        "Lifestyle Action" to "dynamic action shot on a city street, vibrant colors, motion energy",
        "Marketplace White" to "pure white background, e-commerce marketplace product photo, sharp focus, no props",
    )
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) {
            status = "Membaca foto…"
            scope.launch {
                val bmp = withContext(Dispatchers.IO) { decodeScaledImage(ctx, uri) }
                if (bmp != null) {
                    val baos = ByteArrayOutputStream()
                    bmp.compress(Bitmap.CompressFormat.JPEG, 88, baos)
                    srcBitmap = bmp
                    srcB64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
                    srcMime = "image/jpeg"
                    outBitmap = null
                    status = "Foto terpilih ✓ — sekarang buat gambar etalasenya"
                } else status = "Gagal membaca foto, coba gambar lain"
            }
        }
    }
    Text("🤖 AI Studio", fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 28.sp)
    Text("Buat gambar etalase baru dari foto produk dengan AI Gemini — produknya tetap sama persis, hanya adegan & latarnya yang baru.", color = Accent, fontWeight = FontWeight.Bold, fontSize = 13.sp)
    Spacer(Modifier.height(14.dp))
    Card(shape = RoundedCornerShape(18.dp), border = BorderStroke(2.5.dp, Ink), colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Kunci AI Gemini", fontWeight = FontWeight.Black, fontSize = 17.sp)
            OutlinedTextField(
                value = key, onValueChange = { key = it }, singleLine = true,
                placeholder = { Text("AIza… — gratis dari Google AI Studio") },
                visualTransformation = PasswordVisualTransformation(),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            )
            Text("Dapatkan gratis di aistudio.google.com → “Get API key”. Kunci tersimpan hanya di perangkat ini.", color = InkSoft, fontSize = 12.sp, lineHeight = 17.sp)
            Button(
                onClick = { prefs.edit().putString("gemini_key", key.trim()).apply(); status = "✓ Kunci Gemini tersimpan di perangkat ini" },
                colors = ButtonDefaults.buttonColors(containerColor = Ink),
                shape = RoundedCornerShape(12.dp),
            ) { Text("Simpan Kunci", fontWeight = FontWeight.Bold) }
            OutlinedButton(
                onClick = {
                    val kk = key.trim()
                    if (kk.isEmpty()) { status = "Isi kolom Kunci AI Gemini dulu ya"; return@OutlinedButton }
                    busy = true
                    status = "🔑 Menguji kunci ke Google AI…"
                    scope.launch {
                        try {
                            val r = withContext(Dispatchers.IO) { testGeminiKey(kk) }
                            status = "✓ Kunci valid — Google menjawab: $r"
                        } catch (e: Exception) {
                            status = "✗ Kunci bermasalah: ${e.message}"
                        }
                        busy = false
                    }
                },
                shape = RoundedCornerShape(12.dp),
            ) { Text("🔑 Tes Kunci Gemini", fontWeight = FontWeight.Bold, color = Ink) }
        }
    }
    Spacer(Modifier.height(14.dp))
    Card(shape = RoundedCornerShape(18.dp), border = BorderStroke(2.5.dp, Ink), colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Foto Produk", fontWeight = FontWeight.Black, fontSize = 17.sp)
            OutlinedButton(onClick = { picker.launch("image/*") }, shape = RoundedCornerShape(12.dp)) {
                Text("📸 Pilih Foto dari Galeri", fontWeight = FontWeight.Bold, color = Ink)
            }
            srcBitmap?.let { bmp ->
                Image(bmp.asImageBitmap(), contentDescription = "Foto produk", modifier = Modifier.fillMaxWidth().height(230.dp).clip(RoundedCornerShape(14.dp)), contentScale = ContentScale.Crop)
            }
            Text("Gaya gambar", fontWeight = FontWeight.Black, fontSize = 14.sp)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                scenes.keys.forEach { sk -> ChipPill(sk, style == sk) { style = sk } }
            }
            OutlinedTextField(
                value = productName, onValueChange = { productName = it }, singleLine = true,
                placeholder = { Text("Merk & model (opsional) — cth. Nike Air Force 1 Triple White") },
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            )
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("subtle" to "🌫️ Latar Rapi", "studio" to "🏪 Studio Baru Total", "cinematic" to "🎬 Sinematik Penuh").forEach { (v, l) ->
                    ChipPill(l, strength == v) { strength = v }
                }
            }
            Text("Prompt yang dipakai AI Studio:\n" + buildImagePrompt(productName, scenes[style] ?: "", strength), color = InkSoft, fontSize = 11.sp, lineHeight = 16.sp)
            Button(
                onClick = {
                    val k = key.trim()
                    if (k.isEmpty()) { status = "Isi kunci Gemini dulu ya (gratis di aistudio.google.com)"; return@Button }
                    if (srcB64.isEmpty()) { status = "Pilih foto produk dulu ya 📸"; return@Button }
                    busy = true
                    status = "🤖 AI Gemini sedang membuat gambar etalase baru dari foto Anda…"
                    val prompt = buildImagePrompt(productName, scenes[style] ?: scenes["Studio Catalog"] ?: "", strength)
                    val b64 = srcB64; val mime = srcMime
                    val srcBmp = srcBitmap
                    scope.launch {
                        try {
                            var bmp = withContext(Dispatchers.IO) { geminiEditImage(k, b64, mime, prompt) }
                            try {
                                val before = withContext(Dispatchers.IO) { srcBmp?.let { bgSignature(it) } }
                                val after = withContext(Dispatchers.IO) { bgSignature(bmp) }
                                val sameBg = before != null && after != null && before.indices.all { idx ->
                                    val a = before[idx]; val b = after[idx]
                                    val dr = (a[0] - b[0]).toDouble(); val dg = (a[1] - b[1]).toDouble(); val db = (a[2] - b[2]).toDouble()
                                    kotlin.math.sqrt(dr * dr + dg * dg + db * db) < 26.0
                                }
                                if (sameBg) {
                                    status = "🔍 Latar hasil AI masih mirip foto asli — diulang dengan perintah ganti latar total…"
                                    val stronger = prompt + "\nCRITICAL: The previous attempt kept the original background. This time you MUST completely replace the entire background with a brand-new scene; no part of the original backdrop, wall or floor may remain visible. Keep only the product itself pixel-faithful."
                                    bmp = withContext(Dispatchers.IO) { geminiEditImage(k, b64, mime, stronger) }
                                }
                            } catch (e2: Exception) { }
                            outBitmap = bmp
                            status = "📸 Gambar etalase baru selesai — periksa baik-baik: produk harus tetap sama persis dengan foto asli sebelum dipakai"
                        } catch (e: Exception) {
                            status = "⚠️ Gagal membuat gambar: ${e.message}"
                        }
                        busy = false
                    }
                },
                enabled = !busy,
                colors = ButtonDefaults.buttonColors(containerColor = Accent),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (busy) {
                    CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text("Sedang membuat…", fontWeight = FontWeight.Bold)
                } else Text("🏪 Buat Gambar Etalase dari Foto Ini", fontWeight = FontWeight.Bold)
            }
            if (status.isNotBlank()) Text(status, color = InkSoft, fontSize = 13.sp, lineHeight = 19.sp)
            outBitmap?.let { bmp ->
                Image(bmp.asImageBitmap(), contentDescription = "Hasil gambar etalase AI", modifier = Modifier.fillMaxWidth().height(260.dp).clip(RoundedCornerShape(14.dp)), contentScale = ContentScale.Crop)
                Button(
                    onClick = {
                        scope.launch {
                            val ok = withContext(Dispatchers.IO) { saveBitmapToGallery(ctx, bmp) }
                            status = if (ok) "✓ Tersimpan ke galeri (Pictures/SEPATUKITA)" else "⚠️ Gagal menyimpan ke galeri"
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Ink),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("💾 Simpan Hasil ke Galeri", fontWeight = FontWeight.Bold) }
            }
        }
    }
    Spacer(Modifier.height(10.dp))
    Text("Tanpa kunci / tanpa internet, buat gambar etalase lewat aplikasi web SEPATUKITA (tab Kelola → AI Studio).", color = InkSoft, fontSize = 12.sp)
}

@Composable
private fun DetailScreen(
    p: Product,
    isFav: Boolean,
    related: List<Product>,
    onBack: () -> Unit,
    onFav: () -> Unit,
    onOpen: (Product) -> Unit,
) {
    val ctx = LocalContext.current
    var size by remember(p.id) { mutableStateOf<Int?>(null) }
    var galleryIdx by remember(p.id) { mutableStateOf(0) }
    val gallery = p.gallery.ifEmpty { listOf(p.imageUrl) }
    val vid = youtubeId(p.videoUrl)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Button(
            onClick = onBack,
            shape = RoundedCornerShape(999.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Ink),
            border = BorderStroke(2.dp, Ink),
        ) { Text("← Kembali ke Katalog", fontWeight = FontWeight.Black) }

        Spacer(Modifier.height(14.dp))
        Box {
            AsyncImage(
                model = imageModel(gallery[galleryIdx.coerceIn(0, gallery.lastIndex)]),
                contentDescription = p.name, contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(22.dp)).background(Paper2).border(3.dp, Ink, RoundedCornerShape(22.dp)),
            )
            if (p.displayBadge.isNotBlank()) {
                Box(Modifier.padding(14.dp).clip(RoundedCornerShape(999.dp)).background(Accent).border(2.dp, Ink, RoundedCornerShape(999.dp)).padding(horizontal = 14.dp, vertical = 5.dp)) {
                    Text(p.displayBadge, color = Color.White, fontWeight = FontWeight.Black, fontSize = 13.sp)
                }
            }
        }
        if (gallery.size > 1) {
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                gallery.forEachIndexed { i, g ->
                    AsyncImage(
                        model = imageModel(g), contentDescription = null, contentScale = ContentScale.Crop,
                        modifier = Modifier.size(76.dp).clip(RoundedCornerShape(14.dp))
                            .border(if (i == galleryIdx) 3.dp else 2.dp, if (i == galleryIdx) Accent else Ink, RoundedCornerShape(14.dp))
                            .clickable { galleryIdx = i },
                    )
                }
            }
        }

        Spacer(Modifier.height(16.dp))
        Text("${p.brand} · ${p.category}", color = Accent, fontWeight = FontWeight.Black, fontSize = 12.sp, letterSpacing = 1.sp)
        Text(p.name, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Black, fontSize = 34.sp, lineHeight = 36.sp)
        Text("★ ${"%.1f".format(Locale.US, p.rating)} · Terjual ${DecimalFormat("#,##0", DecimalFormatSymbols(Locale("id", "ID"))).format(p.sold)}", color = InkSoft, fontSize = 14.sp)
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
            Text(formatRupiah(p.price), fontSize = 30.sp, fontWeight = FontWeight.Black)
            if (p.discountPct > 0) {
                Text(formatRupiah(p.originalPrice), color = Color(0xFFA2937A), fontSize = 16.sp)
                Box(Modifier.clip(RoundedCornerShape(999.dp)).background(Accent).border(2.dp, Ink, RoundedCornerShape(999.dp)).padding(horizontal = 10.dp, vertical = 3.dp)) {
                    Text("HEMAT ${p.discountPct}%", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Black)
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        Text(p.description, color = Color(0xFF3D372C), fontSize = 15.sp, lineHeight = 23.sp)

        Spacer(Modifier.height(16.dp))
        SpecRow("Material", p.material.ifBlank { "—" })
        SpecRow("Colorway", p.colorway.ifBlank { "—" })
        SpecRow("Kategori", p.category)
        SpecRow("Merk", p.brand)

        Spacer(Modifier.height(18.dp))
        Text(if (size == null) "Pilih Ukuran (EU)" else "Ukuran dipilih: EU $size ✓", fontWeight = FontWeight.Black, fontSize = 16.sp)
        Spacer(Modifier.height(10.dp))
        p.sizes.chunked(8).forEach { chunk ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                chunk.forEach { s ->
                    val on = size == s
                    Box(
                        Modifier.size(50.dp).clip(RoundedCornerShape(14.dp)).background(if (on) Ink else Color.White)
                            .border(2.5.dp, Ink, RoundedCornerShape(14.dp)).clickable { size = s },
                        contentAlignment = Alignment.Center,
                    ) { Text("$s", color = if (on) Accent2 else Ink, fontWeight = FontWeight.Black, fontSize = 15.sp) }
                }
            }
        }

        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Button(
                onClick = {
                    val sz = size
                    if (sz == null) toast(ctx, "Pilih ukuran sepatu dulu ya 👟")
                    else {
                        val msg = "Halo SEPATUKITA! Saya mau pesan:\n\n• ${p.name} (${p.brand})\n• Ukuran EU $sz\n• Harga ${formatRupiah(p.price)}\n\nMohon info stok & pembayaran. Terima kasih!"
                        openUrl(ctx, "https://wa.me/$WA_NUMBER?text=${Uri.encode(msg)}")
                    }
                },
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Accent),
                modifier = Modifier.weight(1f).height(54.dp),
            ) { Text("🟢 Pesan via WhatsApp", fontWeight = FontWeight.Black, fontSize = 15.sp) }
            Box(
                Modifier.size(54.dp).clip(CircleShape).background(if (isFav) Accent else Color.White).border(2.5.dp, Ink, CircleShape).clickable { onFav() },
                contentAlignment = Alignment.Center,
            ) { Text("♥", color = if (isFav) Color.White else InkSoft, fontSize = 22.sp, fontWeight = FontWeight.Bold) }
            Box(
                Modifier.size(54.dp).clip(CircleShape).background(Color.White).border(2.5.dp, Ink, CircleShape).clickable { shareProduct(ctx, p) },
                contentAlignment = Alignment.Center,
            ) { Text("↗", color = Ink, fontSize = 22.sp, fontWeight = FontWeight.Black) }
        }
        if (size == null) Text("Pilih ukuran dulu sebelum pesan via WhatsApp.", color = InkSoft, fontSize = 13.sp)

        // ── VIDEO PRODUK ──
        Spacer(Modifier.height(28.dp))
        Card(shape = RoundedCornerShape(22.dp), border = BorderStroke(3.dp, Ink), colors = CardDefaults.cardColors(containerColor = Ink), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(18.dp)) {
                Text("🎬 Video: ${p.videoTitle.ifBlank { "Review ${p.name}" }}", fontFamily = FontFamily.Serif, color = Paper, fontWeight = FontWeight.Bold, fontSize = 21.sp, lineHeight = 25.sp)
                Spacer(Modifier.height(14.dp))
                if (p.videoUrl.isBlank()) {
                    Text("Video untuk produk ini belum tersedia.", color = Color(0xFFD9CFBA))
                } else {
                    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).clickable { openUrl(ctx, p.videoUrl) }) {
                        AsyncImage(
                            model = vid?.let { "https://img.youtube.com/vi/$it/hqdefault.jpg" } ?: imageModel(p.imageUrl),
                            contentDescription = "Video ${p.name}", contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxWidth().height(210.dp).background(Color.Black),
                        )
                        Box(Modifier.align(Alignment.Center).size(64.dp).clip(CircleShape).background(Color(0xFFFF0000)).border(3.dp, Color.White, CircleShape), contentAlignment = Alignment.Center) {
                            Text("▶", color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Black)
                        }
                        Box(Modifier.align(Alignment.Center).padding(top = 92.dp)) {
                            Text("KETUK UNTUK MENONTON", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Black, letterSpacing = 2.sp)
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Button(
                        onClick = { openUrl(ctx, p.videoUrl) },
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFF0000)),
                        border = BorderStroke(2.dp, Color.White),
                    ) { Text("▶ Buka di YouTube", fontWeight = FontWeight.Black) }
                }
            }
        }

        if (related.isNotEmpty()) {
            Spacer(Modifier.height(28.dp))
            SectionTitle("Kamu Mungkin Juga Suka", "rekomendasi")
            Spacer(Modifier.height(10.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                items(related) { r ->
                    // Kartu kecil terkait: fav di layar ini tidak diubah langsung (ketuk kartu untuk detail)
                    ProductCard(r, false, Modifier.width(200.dp), { onOpen(r) }) { toast(ctx, "Buka detail produk untuk favorit ♥") }
                }
            }
        }
        Spacer(Modifier.height(30.dp))
    }
}

@Composable
private fun SpecRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label.uppercase(), color = Accent, fontSize = 11.sp, fontWeight = FontWeight.Black, letterSpacing = 1.sp)
        Text(value, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f).padding(start = 16.dp))
    }
}
