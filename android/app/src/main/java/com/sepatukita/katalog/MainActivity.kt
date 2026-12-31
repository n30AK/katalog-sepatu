package com.sepatukita.katalog

import android.Manifest
import android.content.Intent
import android.content.res.Configuration
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import org.json.JSONObject

/**
 * SEPATUKITA — shell Android (WebView) untuk situs katalog yang sama persis:
 * https://n30ak.github.io/katalog-sepatu/
 *
 * Tampilan APK dengan demikian 100% sama dengan web, selalu versi terbaru,
 * dan adaptif mengikuti lebar layar gadget (ponsel kecil sampai tablet).
 *
 * Kunci Gemini: bila GEMINI_API_KEY disetel saat build (GitHub secret /
 * local.properties), kunci disuntikkan sekali ke penyimpanan lokal web agar
 * penerima APK tidak perlu memasukkannya manual. Tanpa kunci pun aplikasi
 * tetap berfungsi penuh (generator gambar memakai latar studio otomatis).
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var progress: ProgressBar
    private lateinit var errorBox: LinearLayout
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var voiceRecognizer: SpeechRecognizer? = null
    private var voiceStartPending = false

    private val fileLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = parseFileChooserResult(result.resultCode, result.data)
            if (uris.isNullOrEmpty() && result.resultCode == RESULT_OK) {
                Toast.makeText(this, "Pemilih tidak mengembalikan foto — coba pilih lagi ya", Toast.LENGTH_SHORT).show()
            }
            fileCallback?.onReceiveValue(uris)
            fileCallback = null
        }

    private val audioPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (voiceStartPending) {
                voiceStartPending = false
                if (granted) startVoiceRecognizer() else evalVoiceError("not-allowed")
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        progress = ProgressBar(this).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        errorBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            setPadding(56, 120, 56, 56)
        }
        val errTitle = TextView(this).apply {
            text = "Tidak bisa membuka SEPATUKITA"
            textSize = 20f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
        }
        val errMsg = TextView(this).apply {
            text = "Periksa koneksi internet kamu, lalu coba lagi."
            textSize = 15f
        }
        val retry = Button(this).apply {
            text = "Coba Lagi"
            setOnClickListener {
                errorBox.visibility = View.GONE
                webView.visibility = View.VISIBLE
                progress.visibility = View.VISIBLE
                webView.reload()
            }
        }
        errorBox.addView(errTitle)
        errorBox.addView(errMsg)
        errorBox.addView(retry)

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
        }
        root.addView(progress)
        root.addView(webView)
        root.addView(errorBox)
        setContentView(root)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            // Adaptif akurat di semua layar: hormati meta viewport
            // width=device-width halaman (CSS px = lebar layar perangkat),
            // JANGAN paksa mode overview desktop yang membuat tampilan
            // mengecil di ponsel/tablet kecil tertentu.
            useWideViewPort = true
            loadWithOverviewMode = false
            layoutAlgorithm = WebSettings.LayoutAlgorithm.NORMAL
            textZoom = 100
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            javaScriptCanOpenWindowsAutomatically = true
            allowFileAccess = false
            cacheMode = android.webkit.WebSettings.LOAD_NO_CACHE
            allowContentAccess = true
        }

        webView.setInitialScale(0)

        webView.addJavascriptInterface(VoiceBridge(), "SEPATUKITA_VOICE")

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                destroyVoiceRecognizer()
                progress.visibility = View.VISIBLE
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                if (request?.isForMainFrame != true) return false
                val scheme = uri.scheme?.lowercase() ?: return false
                val host = uri.host?.lowercase()
                return when {
                    scheme == "tel" || scheme == "mailto" || scheme == "sms" || scheme == "whatsapp" -> {
                        openExternal(uri); true
                    }
                    scheme == "intent" -> {
                        try {
                            startActivity(Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME))
                        } catch (e: Exception) {
                            openExternal(uri)
                        }
                        true
                    }
                    (scheme == "http" || scheme == "https") && host != SITE_HOST -> {
                        openExternal(uri); true
                    }
                    else -> false
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                progress.visibility = View.GONE
                injectVoicePolyfill(view, url)
                injectBuiltInGeminiKey(view, url)
            }

            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                if (request?.isForMainFrame == true) {
                    progress.visibility = View.GONE
                    webView.visibility = View.GONE
                    errorBox.visibility = View.VISIBLE
                }
                super.onReceivedError(view, request, error)
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (callback == null || fileChooserParams == null) return false
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                try {
                    if (fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        // Utama: intent bawaan WebView (di HP Samsung membuka
                        // Galeri/My Files yang mendukung centang banyak foto),
                        // ditambah izin multi + tipe MIME + izin baca URI.
                        val acceptTypes = fileChooserParams.acceptTypes
                        try {
                            val intent = fileChooserParams.createIntent()
                            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                            if (acceptTypes.isNotEmpty()) intent.putExtra(Intent.EXTRA_MIME_TYPES, acceptTypes)
                            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            fileLauncher.launch(intent)
                        } catch (e: Exception) {
                            // Cadangan: pemilih dokumen OPEN_DOCUMENT yang baru.
                            val docs = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = acceptTypes.firstOrNull { it.isNotBlank() } ?: "*/*"
                                if (acceptTypes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, acceptTypes)
                                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                            fileLauncher.launch(docs)
                        }
                    } else {
                        fileLauncher.launch(fileChooserParams.createIntent())
                    }
                } catch (e: Exception) {
                    fileCallback = null
                    return false
                }
                return true
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else finish()
            }
        })

        webView.loadUrl(SITE_URL)
    }

    /** Baca hasil pemilih berkas: semua URI dari ClipData (multi-pilih) atau satu URI data. */
    private fun parseFileChooserResult(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != RESULT_OK || data == null) return null
        val uris = mutableListOf<Uri>()
        data.clipData?.let { clip ->
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        }
        if (uris.isEmpty()) data.data?.let { uris.add(it) }
        if (uris.isNotEmpty()) return uris.toTypedArray()
        return try {
            WebChromeClient.FileChooserParams.parseResult(resultCode, data)
        } catch (e: Exception) {
            null
        }
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (e: Exception) {
            // Tidak ada aplikasi tujuan — abaikan saja.
        }
    }

    /** Jembatan suara: WebView Android tidak menyediakan Web Speech API,
     *  jadi pencarian suara web ditenagai SpeechRecognizer sistem. */
    inner class VoiceBridge {
        @JavascriptInterface
        fun startRecognition() {
            runOnUiThread {
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    startVoiceRecognizer()
                } else {
                    voiceStartPending = true
                    audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
            }
        }

        @JavascriptInterface
        fun stopRecognition() {
            runOnUiThread { destroyVoiceRecognizer() }
        }
    }

    private fun startVoiceRecognizer() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            evalVoiceError("audio-capture")
            return
        }
        destroyVoiceRecognizer()
        val recognizer = SpeechRecognizer.createSpeechRecognizer(this)
        voiceRecognizer = recognizer
        recognizer.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onError(error: Int) {
                val name = when (error) {
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
                    SpeechRecognizer.ERROR_SPEECH_TIMEOUT, SpeechRecognizer.ERROR_NO_MATCH -> "no-speech"
                    SpeechRecognizer.ERROR_AUDIO -> "audio-capture"
                    else -> "network"
                }
                evalVoiceError(name)
                destroyVoiceRecognizer()
            }
            override fun onResults(results: Bundle?) {
                val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                evalVoiceResult(text, false)
                destroyVoiceRecognizer()
            }
            override fun onPartialResults(partialResults: Bundle?) {
                val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                if (text.isNotBlank()) evalVoiceResult(text, true)
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "id-ID")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
        }
        try {
            recognizer.startListening(intent)
        } catch (e: Exception) {
            evalVoiceError("audio-capture")
            destroyVoiceRecognizer()
        }
    }

    private fun destroyVoiceRecognizer() {
        try { voiceRecognizer?.cancel() } catch (e: Exception) {}
        try { voiceRecognizer?.destroy() } catch (e: Exception) {}
        voiceRecognizer = null
    }

    private fun evalVoiceResult(text: String, partial: Boolean) {
        if (!::webView.isInitialized) return
        val js = "window.__skVoiceResult && window.__skVoiceResult(" + JSONObject.quote(text) + "," + partial + ")"
        runOnUiThread { webView.evaluateJavascript(js, null) }
    }

    private fun evalVoiceError(error: String) {
        if (!::webView.isInitialized) return
        val js = "window.__skVoiceError && window.__skVoiceError(" + JSONObject.quote(error) + ")"
        runOnUiThread { webView.evaluateJavascript(js, null) }
    }

    /** Pasang SpeechRecognition palsu di atas jembatan native (hanya bila
     *  WebView tidak menyediakannya) agar tombol 🎤 di web tetap berfungsi. */
    private fun injectVoicePolyfill(view: WebView?, url: String?) {
        if (view == null || url == null || !url.contains(SITE_HOST)) return
        val js = """
(function(){
  if(window.webkitSpeechRecognition||window.SpeechRecognition) return;
  function NativeSpeechRecognition(){
    this.lang='id-ID'; this.interimResults=false; this.continuous=false; this.maxAlternatives=1;
  }
  NativeSpeechRecognition.prototype.start=function(){
    window.__skRec=this;
    if(window.SEPATUKITA_VOICE) window.SEPATUKITA_VOICE.startRecognition();
  };
  NativeSpeechRecognition.prototype.stop=function(){
    var r=window.__skRec; window.__skRec=null;
    if(window.SEPATUKITA_VOICE) window.SEPATUKITA_VOICE.stopRecognition();
    if(r&&r.onend) r.onend();
  };
  NativeSpeechRecognition.prototype.abort=function(){ this.stop(); };
  window.__skVoiceResult=function(text,partial){
    var rec=window.__skRec; if(!rec||!rec.onresult) return;
    var item=[{transcript:String(text||'')}]; item.isFinal=!partial;
    rec.onresult({resultIndex:0,results:[item]});
    if(!partial){ window.__skRec=null; if(rec.onend) rec.onend(); }
  };
  window.__skVoiceError=function(err){
    var rec=window.__skRec; window.__skRec=null;
    if(rec&&rec.onerror) rec.onerror({error:String(err||'network')});
    if(rec&&rec.onend) rec.onend();
  };
  window.webkitSpeechRecognition=NativeSpeechRecognition;
  window.SpeechRecognition=NativeSpeechRecognition;
})();
"""
        view.evaluateJavascript(js, null)
    }

    /**
     * Suntikkan kunci Gemini bawaan build (bila ada) ke penyimpanan lokal web,
     * sekali saja, agar pengguna APK tidak perlu memasukkan kunci manual.
     * Pengaturan Toko di web tetap bisa menimpa kunci ini kapan pun.
     */
    private fun injectBuiltInGeminiKey(view: WebView?, url: String?) {
        val key = BuildConfig.GEMINI_API_KEY
        if (key.isBlank() || view == null || url == null || !url.contains(SITE_HOST)) return
        val js = "(function(){try{" +
            "if(localStorage.getItem('sk-gemini-injected')==='1')return;" +
            "var cfg={};try{cfg=JSON.parse(localStorage.getItem('sk-config')||'{}')}catch(e){cfg={}}" +
            "if(cfg.geminiKey)return;" +
            "cfg.geminiKey='" + key + "';" +
            "localStorage.setItem('sk-config',JSON.stringify(cfg));" +
            "localStorage.setItem('sk-gemini-injected','1');" +
            "location.reload();" +
            "}catch(e){}})();"
        view.evaluateJavascript(js, null)
    }

    /**
     * Rotasi / ubah ukuran layar (termasuk split-screen & layar lipat):
     * aktivitas TIDAK dibuat ulang (lihat configChanges di manifest), jadi
     * halaman web tidak di-reload dan posisi baca tidak hilang. Di sini kita
     * tegaskan ulang meta viewport agar WebView menghitung ulang skala dan
     * lebar CSS mengikuti layar baru, lalu picu resize agar layout web
     * (termasuk deteksi lebar/sempit majalah) menyesuaikan seketika.
     */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (!::webView.isInitialized) return
        val js = "(function(){try{" +
            "var m=document.querySelector('meta[name=viewport]');" +
            "if(m){m.setAttribute('content','width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content');}" +
            "window.dispatchEvent(new Event('resize'));" +
            "window.dispatchEvent(new Event('orientationchange'));" +
            "}catch(e){}})();"
        webView.evaluateJavascript(js, null)
    }

    override fun onDestroy() {
        destroyVoiceRecognizer()
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("SEPATUKITA_VOICE")
            webView.destroy()
        }
        super.onDestroy()
    }

    companion object {
        private const val SITE_HOST = "n30ak.github.io"
        private const val SITE_URL = "https://n30ak.github.io/katalog-sepatu/"
    }
}
