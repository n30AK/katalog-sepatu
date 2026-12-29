package com.sepatukita.katalog

import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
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
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts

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

    private val fileLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            fileCallback?.onReceiveValue(uris)
            fileCallback = null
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
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            javaScriptCanOpenWindowsAutomatically = true
            allowFileAccess = false
            allowContentAccess = false
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                progress.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                progress.visibility = View.GONE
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
                    fileLauncher.launch(fileChooserParams.createIntent())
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

    override fun onDestroy() {
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val SITE_HOST = "n30ak.github.io"
        private const val SITE_URL = "https://n30ak.github.io/katalog-sepatu/"
    }
}
