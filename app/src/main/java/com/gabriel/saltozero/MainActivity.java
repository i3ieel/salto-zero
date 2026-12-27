package com.gabriel.saltozero;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * SALTO ZERO — wrapper Android mínimo.
 *
 * O jogo é HTML5 Canvas/JS puro, offline, em assets/www. Esta Activity só:
 *  - trava landscape (manifesto) e esconde as barras do sistema (imersivo);
 *  - mantém a tela acesa durante o jogo;
 *  - serve assets/www numa origem https local (interceptação), para
 *    módulos ES, fetch de arquivos locais e localStorage funcionarem
 *    como num site — file:// bloquearia módulos por CORS;
 *  - bloqueia navegação externa dentro da WebView (jogo offline);
 *  - expõe uma ponte JS mínima e opcional: window.SaltoZeroAndroid.
 *
 * Contrato opcional com o jogo:
 *  - window.__saltoZeroBack = () => true   // botão Voltar tratado (menu/pausa)
 *    retornando false/ausente, Voltar sai do jogo (ou volta no histórico).
 *  - SaltoZeroAndroid.vibrate(ms) / .haptic() / .exitApp() / .isAndroid()
 *  - O jogo deve pausar em visibilitychange (hidden) como na web.
 */
public class MainActivity extends Activity {

    private static final String LOCAL_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + LOCAL_HOST + "/index.html";
    private static final String ASSET_ROOT = "www";

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(0x12, 0x08, 0x26));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage (save do jogo)
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // sons do jogo
        s.setAllowFileAccess(false);           // tudo vem da interceptação
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setOffscreenPreRaster(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.setSafeBrowsingEnabled(true);
        }
        webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new LocalAssetClient());
        webView.addJavascriptInterface(new Bridge(), "SaltoZeroAndroid");

        if (savedInstanceState == null) {
            webView.loadUrl(START_URL);
        } else {
            webView.restoreState(savedInstanceState);
        }
        applyImmersive();
    }

    private void applyImmersive() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController c = window.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            // minSdk 26: caminho legado (API 26-29)
            window.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        applyImmersive();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // O jogo pode tratar Voltar (pausa/menu) via __saltoZeroBack().
        webView.evaluateJavascript(
                "(window.__saltoZeroBack && window.__saltoZeroBack()) ? 'handled' : 'exit'",
                value -> {
                    if (value != null && value.contains("handled")) return;
                    if (webView != null && webView.canGoBack()) webView.goBack();
                    else finish();
                });
    }

    /** Ponte JS mínima. Só assets locais carregam, então é superfície segura. */
    public class Bridge {
        @JavascriptInterface
        public boolean isAndroid() {
            return true;
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            int duration = Math.max(1, Math.min(ms, 500));
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(
                        duration, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(duration);
            }
        }

        @JavascriptInterface
        public void haptic() {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                }
            });
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(MainActivity.this::finish);
        }
    }

    /** Serve assets/www em https://appassets.androidplatform.net/ e bloqueia o resto. */
    private class LocalAssetClient extends WebViewClient {

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (LOCAL_HOST.equals(url.getHost())) return false;
            // Link externo (se um dia existir) abre no navegador, nunca dentro do jogo.
            String scheme = url.getScheme();
            if ("http".equals(scheme) || "https".equals(scheme)) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception ignored) {
                    // Sem navegador: ignora, jogo continua offline.
                }
            }
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(
                WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!LOCAL_HOST.equals(url.getHost())) {
                // Qualquer outro host: sem rede (nem permissão INTERNET existe).
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                        new HashMap<>(), null);
            }
            String path = url.getPath();
            if (path == null || path.equals("/")) path = "/index.html";
            // Anti path-traversal: só dentro de assets/www.
            String assetPath = ASSET_ROOT + path;
            if (assetPath.contains("..")) {
                return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden",
                        new HashMap<>(), null);
            }
            try {
                InputStream in = getAssets().open(assetPath);
                String mime = mimeType(path);
                String encoding = mime.startsWith("text/")
                        || mime.contains("javascript") || mime.contains("json")
                        ? "utf-8" : null;
                Map<String, String> headers = new HashMap<>();
                // Assets vivem no APK: sem cache velho depois de atualizar o app.
                headers.put("Cache-Control", "no-cache");
                headers.put("Access-Control-Allow-Origin", "*");
                return new WebResourceResponse(mime, encoding, 200, "OK", headers, in);
            } catch (FileNotFoundException e) {
                // Rota SPA/desconhecida sem extensão cai no index (se o jogo usar).
                if (!path.contains(".")) {
                    try {
                        InputStream in = getAssets().open(ASSET_ROOT + "/index.html");
                        return new WebResourceResponse(
                                "text/html", "utf-8", 200, "OK", new HashMap<>(), in);
                    } catch (IOException ignored) {
                        // cai no 404 abaixo
                    }
                }
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                        new HashMap<>(), null);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 500, "Error",
                        new HashMap<>(), null);
            }
        }

        private String mimeType(String path) {
            String p = path.toLowerCase(Locale.ROOT);
            if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
            if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".json")) return "application/json";
            if (p.endsWith(".png")) return "image/png";
            if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
            if (p.endsWith(".webp")) return "image/webp";
            if (p.endsWith(".gif")) return "image/gif";
            if (p.endsWith(".svg")) return "image/svg+xml";
            if (p.endsWith(".ico")) return "image/x-icon";
            if (p.endsWith(".mp3")) return "audio/mpeg";
            if (p.endsWith(".ogg")) return "audio/ogg";
            if (p.endsWith(".wav")) return "audio/wav";
            if (p.endsWith(".m4a")) return "audio/mp4";
            if (p.endsWith(".mp4")) return "video/mp4";
            if (p.endsWith(".webm")) return "video/webm";
            if (p.endsWith(".woff2")) return "font/woff2";
            if (p.endsWith(".woff")) return "font/woff";
            if (p.endsWith(".ttf")) return "font/ttf";
            if (p.endsWith(".otf")) return "font/otf";
            if (p.endsWith(".wasm")) return "application/wasm";
            if (p.endsWith(".txt") || p.endsWith(".md")) return "text/plain";
            return "application/octet-stream";
        }
    }
}
