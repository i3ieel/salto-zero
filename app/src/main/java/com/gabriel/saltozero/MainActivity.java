package com.gabriel.saltozero;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.HapticFeedbackConstants;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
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

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ConnectException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.NoRouteToHostException;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * SALTO ZERO — versão oficial beta.
 *
 * Wrapper Android mínimo (WebView) do SALTO ZERO oficial:
 * applicationId com.gabriel.saltozero. O jogo é HTML5 Canvas/JS em
 * assets/www, servido por interceptação em https://appassets.androidplatform.net/
 * (origem local, sem rede) para módulos ES, fetch local e localStorage
 * funcionarem. Navegação externa é BLOQUEADA (não abre navegador).
 *
 * Além da ponte original (vibrate/haptic/exitApp/isAndroid e
 * window.__saltoZeroBack), esta variante expõe multiplayer local Wi-Fi/LAN
 * por TCP com JSON por linha, via window.SaltoZeroAndroid:
 *   lanHost(port, code)   -> JSON string (code vazio/null gera código)
 *   lanJoin(host, port, code) -> JSON string (conexão assíncrona)
 *   lanSend(jsonString)   -> JSON string (objeto JSON; broadcast no host)
 *   lanPoll()             -> JSON string {"ok":true,"events":[...]}
 *   lanClose()            -> JSON string (para sala, anúncio e descoberta)
 *   lanInfo()             -> JSON string (IPs locais, papel, limites...)
 *   lanSetRoomInfo(map, mode) -> JSON string (host informa mapa/modo;
 *                                jogadores são contados no nativo)
 *   lanDiscoverStart()    -> JSON string (convidado ouve salas na LAN)
 *   lanDiscoverStop()     -> JSON string
 *
 * Descoberta automática (UDP broadcast, mesma LAN):
 *  - o host anuncia a sala a cada 1s (255.255.255.255 + broadcast das
 *    interfaces) com JSON pequeno {__sz,type:"room",app,version,ip,port,
 *    map,mode,players,requiresCode:true,roomId} — o CÓDIGO da sala nunca
 *    é anunciado; entrar continua exigindo o código no handshake TCP;
 *  - o convidado recebe eventos {type:"room_found",ip,port,map,mode,
 *    players,requiresCode:true,roomId,version,at} via lanPoll(), já
 *    validados e deduplicados/limitados no nativo.
 *
 * Segurança da ponte LAN:
 *  - só IPv4 literal privado/link-local/loopback (sem DNS, sem internet);
 *  - host escuta só no IP LAN escolhido e só aceita origem privada;
 *  - código de sala validado no handshake (primeira linha, com timeout);
 *  - anúncio UDP só é aceito de origem privada/link-local, com tamanho/
 *    campos/strings validados e ip anunciado igual ao ip de origem;
 *  - mensagens são objetos JSON validados, com limite de tamanho/fila/
 *    taxa; conteúdo recebido NUNCA é executado, só entregue ao JS como
 *    dado via lanPoll() (fila com polling, sem chamadas Java->JS).
 *  - nenhum SSID/BSSID é lido e ACCESS_WIFI_STATE não é pedido; o
 *    MulticastLock (CHANGE_WIFI_MULTICAST_STATE) só fica ativo durante
 *    a descoberta e é liberado ao parar/fechar/destruir.
 */
public class MainActivity extends Activity {

    private static final String LOCAL_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + LOCAL_HOST + "/index.html";
    private static final String ASSET_ROOT = "www";

    // ---- Limites da ponte LAN ----
    private static final int MAX_MESSAGE_BYTES = 64 * 1024;
    private static final int MAX_HANDSHAKE_BYTES = 1024;
    private static final int MAX_PEERS = 7;          // host + 7 = 8 jogadores
    private static final int MAX_PENDING_HANDSHAKES = 4;
    private static final int MAX_EVENT_QUEUE = 256;
    private static final int MAX_OUTBOUND_QUEUE = 128;
    private static final int MAX_MESSAGES_PER_SECOND = 240;
    private static final int MAX_INVALID_MESSAGES = 5;
    private static final int CONNECT_TIMEOUT_MS = 5000;
    private static final int HANDSHAKE_TIMEOUT_MS = 5000;
    private static final int MIN_PORT = 1024;
    private static final int MAX_PORT = 65535;
    private static final String CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final String VERSION_NAME = "0.9.4-beta.1";

    // ---- Descoberta automática de salas (UDP broadcast na LAN) ----
    private static final int DISCOVERY_UDP_PORT = 47811;
    private static final int ANNOUNCE_INTERVAL_MS = 1000;
    private static final int MAX_DISCOVERY_BYTES = 512;
    private static final long DISCOVERY_DEDUPE_MS = 2500;
    private static final int MAX_DISCOVERY_ROOMS = 64;
    private static final int MAX_DISCOVERY_EVENTS_PER_SECOND = 10;

    private WebView webView;
    private OnBackInvokedCallback backCallback;
    private long lastBackAtMs;

    // ---- Estado LAN (tudo sob lanLock, exceto filas próprias) ----
    private final Object lanLock = new Object();
    private String lanRole = "idle";        // idle | host | client
    private String lanState = "idle";       // idle | hosting | connecting | connected
    private ServerSocket serverSocket;
    private String roomCode;
    private int lanPort;
    private String bindIp;
    private String ownPeerId;
    private Peer clientPeer;
    private final LinkedHashMap<String, Peer> peers = new LinkedHashMap<>();
    private int nextPeerSeq = 1;
    private int lanGeneration = 0;
    private int pendingHandshakes = 0;
    private Socket connectingSocket;        // cliente ainda conectando/handshake

    // ---- Sala anunciada (host) ----
    private String roomId;                  // aleatório por sala, sem relação com o código
    private String roomMap = "desconhecido";
    private String roomMode = "desconhecido";
    private DatagramSocket announceSocket;
    private boolean announcing = false;
    private int announceFailures = 0;

    // ---- Descoberta (convidado), sob discoveryLock ----
    private final Object discoveryLock = new Object();
    private boolean discovering = false;
    private DatagramSocket discoverySocket;
    private WifiManager.MulticastLock multicastLock;
    private boolean multicastLockHeld = false;
    private int discoveryGeneration = 0;
    private long discoveryRoomEvents = 0;

    private final ArrayDeque<JSONObject> eventQueue = new ArrayDeque<>();
    private long droppedEvents = 0;

    // =====================================================================
    // Ciclo de vida / WebView (preservado do wrapper original)
    // =====================================================================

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
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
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
        registerBackCallback();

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
        // LAN continua aberta em pausa curta; o jogo deve chamar lanClose()
        // ao sair do lobby/partida. Fechamento garantido em onDestroy.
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
        unregisterBackCallback();
        closeLan("destroy");
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    // Voltar do Android (gesto e botão): NUNCA fecha direto. O jogo trata
    // em window.__saltoZeroBack() — partida abre pausa, fora volta à tela
    // anterior, menu principal abre card perguntando se quer sair. Sair
    // de verdade só pelo botão SAIR do card, que chama Bridge.exitApp().
    // Se o JS ainda não carregou, o voltar é ignorado (não fecha).
    private void handleBackFromSystem() {
        if (webView == null) return;
        long now = System.currentTimeMillis();
        if (now - lastBackAtMs < 350) return; // voltar duplo não empilha
        lastBackAtMs = now;
        webView.evaluateJavascript(
                "(()=>{try{return window.__saltoZeroBack&&window.__saltoZeroBack()===true"
                        + "?'handled':'ignored'}catch(e){return 'handled'}})()",
                value -> {
                    // handled ou ignored: nos dois casos NÃO fecha o jogo.
                });
    }

    private void registerBackCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        backCallback = this::handleBackFromSystem;
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
    }

    private void unregisterBackCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        if (backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
            backCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        handleBackFromSystem();
    }

    // =====================================================================
    // Ponte JS
    // =====================================================================

    /** Ponte JS. Só assets locais carregam, então é superfície controlada. */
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

        // ---- LAN: todas retornam JSON string, nunca lançam para o JS ----

        /** Hospeda sala. port 0 = porta efêmera; code vazio/null = gera código. */
        @JavascriptInterface
        public String lanHost(int port, String code) {
            try {
                return lanHostInternal(port, code);
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao hospedar.");
            }
        }

        /** Entra numa sala. Conexão assíncrona: resultado vem por lanPoll(). */
        @JavascriptInterface
        public String lanJoin(String host, int port, String code) {
            try {
                return lanJoinInternal(host, port, code);
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao entrar na sala.");
            }
        }

        /** Envia um objeto JSON (string). No host, broadcast p/ todos os peers. */
        @JavascriptInterface
        public String lanSend(String jsonString) {
            try {
                return lanSendInternal(jsonString);
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao enviar.");
            }
        }

        /** Drena eventos/mensagens pendentes: {"ok":true,"events":[...]}. */
        @JavascriptInterface
        public String lanPoll() {
            try {
                return lanPollInternal();
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao ler eventos.");
            }
        }

        /** Fecha servidor/cliente e todas as conexões. Idempotente. */
        @JavascriptInterface
        public String lanClose() {
            try {
                boolean wasActive = closeLan("local_close");
                JSONObject out = new JSONObject();
                out.put("ok", true);
                out.put("closed", wasActive);
                out.put("state", "idle");
                return out.toString();
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao fechar.");
            }
        }

        /** IPs IPv4 locais, papel/estado atual, transports e limites. */
        @JavascriptInterface
        public String lanInfo() {
            try {
                return lanInfoInternal();
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao ler informações.");
            }
        }

        /**
         * Host informa mapa/modo da sala para o anúncio de descoberta.
         * Só ids [a-z0-9_-]{1,32}; jogadores são contados no nativo
         * (1 + peers conectados). Pode chamar antes ou durante a hospedagem.
         */
        @JavascriptInterface
        public String lanSetRoomInfo(String map, String mode) {
            try {
                return lanSetRoomInfoInternal(map, mode);
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao informar a sala.");
            }
        }

        /**
         * Convidado: começa a ouvir anúncios de salas na mesma LAN.
         * Salas chegam por lanPoll() como eventos room_found.
         * Idempotente; pare com lanDiscoverStop() ou lanClose().
         */
        @JavascriptInterface
        public String lanDiscoverStart() {
            try {
                return lanDiscoverStartInternal();
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao procurar salas.");
            }
        }

        /** Para a descoberta e libera o MulticastLock. Idempotente. */
        @JavascriptInterface
        public String lanDiscoverStop() {
            try {
                boolean wasDiscovering = stopDiscovery();
                JSONObject out = new JSONObject();
                out.put("ok", true);
                out.put("discovering", false);
                out.put("stopped", wasDiscovering);
                return out.toString();
            } catch (Exception e) {
                return errorJson("internal", "Falha interna ao parar a procura.");
            }
        }
    }

    // =====================================================================
    // LAN — hospedar / entrar / enviar / polling / fechar / info
    // =====================================================================

    private String lanHostInternal(int port, String code) throws JSONException {
        if (port != 0 && (port < MIN_PORT || port > MAX_PORT)) {
            return errorJson("invalid_port",
                    "Porta deve ser 0 (automática) ou " + MIN_PORT + "-" + MAX_PORT + ".");
        }
        String normalizedCode;
        if (code == null || code.trim().isEmpty()) {
            normalizedCode = generateRoomCode();
        } else {
            normalizedCode = normalizeRoomCode(code);
            if (normalizedCode == null) {
                return errorJson("invalid_code",
                        "Código deve ter 4-12 caracteres (letras, números ou hífen).");
            }
        }
        synchronized (lanLock) {
            if (!"idle".equals(lanRole)) {
                return errorJson("already_active",
                        "Já há uma sala ativa; chame lanClose() antes.");
            }
        }
        List<LanAddress> addresses = localLanAddresses();
        if (addresses.isEmpty()) {
            return errorJson("no_lan_ip",
                    "Nenhum IP IPv4 local encontrado. Conecte no Wi-Fi ou ative o hotspot.");
        }
        String chosenIp = addresses.get(0).ip;
        ServerSocket server = null;
        try {
            server = new ServerSocket();
            server.setReuseAddress(true);
            // Escuta SÓ no IP LAN escolhido (não em todas as interfaces).
            server.bind(new InetSocketAddress(InetAddress.getByName(chosenIp), port), 8);
        } catch (IOException e) {
            closeQuietly(server);
            return errorJson("bind_failed",
                    "Não foi possível abrir a porta " + port + " neste aparelho "
                            + "(pode já estar em uso). Tente a porta automática (0).");
        }
        final int generation;
        synchronized (lanLock) {
            if (!"idle".equals(lanRole)) {   // corrida com outra chamada
                closeQuietly(server);
                return errorJson("already_active",
                        "Já há uma sala ativa; chame lanClose() antes.");
            }
            lanGeneration++;
            generation = lanGeneration;
            lanRole = "host";
            lanState = "hosting";
            serverSocket = server;
            roomCode = normalizedCode;
            roomId = generateRoomId();
            lanPort = server.getLocalPort();
            bindIp = chosenIp;
            ownPeerId = "host";
            nextPeerSeq = 1;
        }
        final ServerSocket acceptServer = server;
        startDaemon("sz-lan-accept", () -> acceptLoop(acceptServer, generation));
        // Anúncio UDP p/ descoberta automática (sem o código da sala).
        // Se falhar, a sala continua valendo pelo IP/porta/código manuais.
        boolean isAnnouncing = startAnnouncer(generation, chosenIp);
        String currentRoomId;
        String currentMap;
        String currentMode;
        synchronized (lanLock) {
            currentRoomId = roomId;
            currentMap = roomMap;
            currentMode = roomMode;
        }
        JSONObject event = newEvent("hosting");
        event.put("ip", chosenIp);
        event.put("port", lanPort);
        event.put("code", normalizedCode);
        event.put("roomId", currentRoomId);
        event.put("announcing", isAnnouncing);
        enqueueEvent(event);

        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("role", "host");
        out.put("state", "hosting");
        out.put("ip", chosenIp);
        out.put("ips", ipArray(addresses));
        out.put("port", lanPort);
        out.put("code", normalizedCode);
        out.put("roomId", currentRoomId);
        out.put("map", currentMap);
        out.put("mode", currentMode);
        out.put("players", 1);
        out.put("announcing", isAnnouncing);
        out.put("discoveryUdpPort", DISCOVERY_UDP_PORT);
        return out.toString();
    }

    private String lanJoinInternal(String host, int port, String code) throws JSONException {
        String normalizedHost = validateLanHost(host);
        if (normalizedHost == null) {
            return errorJson("invalid_host",
                    "Host deve ser um IPv4 privado da rede local (ex.: 192.168.0.10).");
        }
        if (port < MIN_PORT || port > MAX_PORT) {
            return errorJson("invalid_port",
                    "Porta deve ser " + MIN_PORT + "-" + MAX_PORT + ".");
        }
        String normalizedCode = normalizeRoomCode(code);
        if (normalizedCode == null) {
            return errorJson("invalid_code",
                    "Código deve ter 4-12 caracteres (letras, números ou hífen).");
        }
        final int generation;
        synchronized (lanLock) {
            if (!"idle".equals(lanRole)) {
                return errorJson("already_active",
                        "Já há uma sala ativa; chame lanClose() antes.");
            }
            lanGeneration++;
            generation = lanGeneration;
            lanRole = "client";
            lanState = "connecting";
            roomCode = normalizedCode;
            lanPort = port;
            bindIp = normalizedHost;
            ownPeerId = null;
        }
        startDaemon("sz-lan-client",
                () -> clientLoop(normalizedHost, port, normalizedCode, generation));
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("role", "client");
        out.put("state", "connecting");
        out.put("host", normalizedHost);
        out.put("port", port);
        return out.toString();
    }

    private String lanSendInternal(String jsonString) throws JSONException {
        if (jsonString == null || jsonString.trim().isEmpty()) {
            return errorJson("invalid_message", "Mensagem vazia.");
        }
        if (jsonString.length() > MAX_MESSAGE_BYTES * 2) {
            return errorJson("message_too_large",
                    "Mensagem acima de " + MAX_MESSAGE_BYTES + " bytes.");
        }
        JSONObject parsed;
        try {
            parsed = new JSONObject(jsonString);
        } catch (JSONException e) {
            return errorJson("invalid_message", "Mensagem deve ser um objeto JSON válido.");
        }
        if (parsed.has("__sz")) {
            return errorJson("invalid_message", "Campo __sz é reservado do protocolo.");
        }
        // Re-serializa em uma linha só (sem quebras) antes de enfileirar.
        String line = parsed.toString();
        int bytes = line.getBytes(StandardCharsets.UTF_8).length;
        if (bytes > MAX_MESSAGE_BYTES) {
            return errorJson("message_too_large",
                    "Mensagem acima de " + MAX_MESSAGE_BYTES + " bytes.");
        }
        List<Peer> targets = new ArrayList<>();
        synchronized (lanLock) {
            if ("host".equals(lanRole)) {
                targets.addAll(peers.values());
            } else if ("client".equals(lanRole) && "connected".equals(lanState)
                    && clientPeer != null) {
                targets.add(clientPeer);
            }
        }
        if (targets.isEmpty()) {
            synchronized (lanLock) {
                if ("host".equals(lanRole)) {
                    return errorJson("no_peers", "Nenhum jogador conectado ainda.");
                }
            }
            return errorJson("not_connected", "Sem conexão LAN ativa.");
        }
        int queued = 0;
        for (Peer peer : targets) {
            if (peer.enqueueOutbound(line)) queued++;
        }
        JSONObject out = new JSONObject();
        out.put("ok", queued > 0);
        out.put("queuedTo", queued);
        out.put("bytes", bytes);
        if (queued == 0) out.put("error", "not_connected");
        return out.toString();
    }

    private String lanPollInternal() throws JSONException {
        List<JSONObject> drained;
        long dropped;
        synchronized (eventQueue) {
            drained = new ArrayList<>(eventQueue);
            eventQueue.clear();
            dropped = droppedEvents;
            droppedEvents = 0;
        }
        JSONArray events = new JSONArray();
        if (dropped > 0) {
            JSONObject overflow = newEvent("overflow");
            overflow.put("dropped", dropped);
            events.put(overflow);
        }
        for (JSONObject event : drained) events.put(event);
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("events", events);
        return out.toString();
    }

    private String lanInfoInternal() throws JSONException {
        List<LanAddress> addresses = localLanAddresses();
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("privateVariant", true);
        out.put("applicationId", "com.gabriel.saltozero");
        out.put("versionName", VERSION_NAME);
        out.put("ips", ipArray(addresses));
        JSONArray ifaces = new JSONArray();
        for (LanAddress a : addresses) {
            JSONObject item = new JSONObject();
            item.put("ip", a.ip);
            item.put("interface", a.iface);
            if (a.broadcast != null) item.put("broadcast", a.broadcast);
            ifaces.put(item);
        }
        out.put("interfaces", ifaces);
        out.put("transports", networkTransports());
        boolean discoveryActive;
        boolean lockHeld;
        long roomEvents;
        synchronized (discoveryLock) {
            discoveryActive = discovering;
            lockHeld = multicastLockHeld;
            roomEvents = discoveryRoomEvents;
        }
        JSONObject discovery = new JSONObject();
        discovery.put("active", discoveryActive);
        discovery.put("udpPort", DISCOVERY_UDP_PORT);
        discovery.put("multicastLock", lockHeld);
        discovery.put("roomEvents", roomEvents);
        out.put("discovery", discovery);
        out.put("discoveryActive", discoveryActive);
        out.put("discoveryUdpPort", DISCOVERY_UDP_PORT);
        synchronized (lanLock) {
            boolean hosting = "host".equals(lanRole);
            out.put("role", lanRole);
            out.put("state", lanState);
            out.put("hosting", hosting);
            out.put("announcing", hosting && announcing);
            out.put("announceFailures", announceFailures);
            out.put("port", lanPort);
            if (hosting) {
                out.put("ip", bindIp);
                out.put("code", roomCode);
                out.put("roomId", roomId);
            } else if ("client".equals(lanRole)) {
                out.put("host", bindIp);
            }
            out.put("roomMap", roomMap);
            out.put("roomMode", roomMode);
            // players só é conhecido no host (1 + peers); fora dele, 0.
            out.put("players", hosting ? 1 + peers.size() : 0);
            out.put("ownPeerId", ownPeerId == null ? JSONObject.NULL : ownPeerId);
            JSONArray peerIds = new JSONArray();
            for (String id : peers.keySet()) peerIds.put(id);
            out.put("peerIds", peerIds);
            out.put("peers", hosting ? peers.size()
                    : (clientPeer != null ? 1 : 0));
        }
        JSONObject limits = new JSONObject();
        limits.put("maxMessageBytes", MAX_MESSAGE_BYTES);
        limits.put("maxPeers", MAX_PEERS);
        limits.put("eventQueue", MAX_EVENT_QUEUE);
        limits.put("outboundQueuePerPeer", MAX_OUTBOUND_QUEUE);
        limits.put("minPort", MIN_PORT);
        limits.put("maxPort", MAX_PORT);
        limits.put("discoveryUdpPort", DISCOVERY_UDP_PORT);
        out.put("limits", limits);
        return out.toString();
    }

    // =====================================================================
    // LAN — descoberta automática de salas (UDP broadcast)
    // =====================================================================

    private String lanSetRoomInfoInternal(String map, String mode) throws JSONException {
        String cleanMap = validateRoomLabel(map);
        String cleanMode = validateRoomLabel(mode);
        if (cleanMap == null || cleanMode == null) {
            return errorJson("invalid_room_info",
                    "Mapa e modo devem ser ids de 1-32 caracteres: "
                            + "letras minúsculas, números, hífen ou sublinhado.");
        }
        JSONObject out = new JSONObject();
        synchronized (lanLock) {
            roomMap = cleanMap;
            roomMode = cleanMode;
            boolean hosting = "host".equals(lanRole);
            out.put("ok", true);
            out.put("map", roomMap);
            out.put("mode", roomMode);
            out.put("hosting", hosting);
            out.put("announcing", hosting && announcing);
            out.put("players", hosting ? 1 + peers.size() : 0);
        }
        return out.toString();
    }

    /** Só ids curtos e seguros para anunciar/aceitar: [a-z0-9_-]{1,32}. */
    private String validateRoomLabel(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.matches("[a-z0-9_-]{1,32}") ? trimmed : null;
    }

    private String lanDiscoverStartInternal() throws JSONException {
        synchronized (discoveryLock) {
            if (discovering) {
                JSONObject already = new JSONObject();
                already.put("ok", true);
                already.put("discovering", true);
                already.put("already", true);
                already.put("udpPort", DISCOVERY_UDP_PORT);
                already.put("multicastLock", multicastLockHeld);
                return already.toString();
            }
            DatagramSocket socket = null;
            try {
                socket = new DatagramSocket(null);
                socket.setReuseAddress(true);
                socket.setBroadcast(true);
                // Escuta broadcast em todas as interfaces; a origem de cada
                // pacote é validada (privada/link-local) antes de virar evento.
                socket.bind(new InetSocketAddress(DISCOVERY_UDP_PORT));
                socket.setSoTimeout(1000);
            } catch (IOException e) {
                closeQuietly(socket);
                return errorJson("discovery_failed",
                        "Não foi possível procurar salas automaticamente nesta rede. "
                                + "Você ainda pode entrar pelo IP, porta e código.");
            }
            discoveryGeneration++;
            final int generation = discoveryGeneration;
            discovering = true;
            discoverySocket = socket;
            acquireMulticastLockLocked();
            final DatagramSocket listenSocket = socket;
            startDaemon("sz-lan-discovery", () -> discoveryLoop(listenSocket, generation));
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("discovering", true);
            out.put("already", false);
            out.put("udpPort", DISCOVERY_UDP_PORT);
            out.put("multicastLock", multicastLockHeld);
            return out.toString();
        }
    }

    /** Para a descoberta e libera o MulticastLock. Retorna true se estava ativa. */
    private boolean stopDiscovery() {
        DatagramSocket socket;
        boolean wasDiscovering;
        synchronized (discoveryLock) {
            wasDiscovering = discovering;
            discovering = false;
            discoveryGeneration++;   // invalida a thread de escuta antiga
            socket = discoverySocket;
            discoverySocket = null;
            releaseMulticastLockLocked();
        }
        closeQuietly(socket);
        return wasDiscovering;
    }

    /**
     * Alguns aparelhos só entregam broadcast/multicast ao app com o
     * MulticastLock ativo. Só durante a descoberta; sem ler SSID/BSSID.
     * Se falhar, a descoberta continua sem ele (multicastLock:false).
     */
    private void acquireMulticastLockLocked() {
        try {
            WifiManager wifi = (WifiManager) getApplicationContext()
                    .getSystemService(Context.WIFI_SERVICE);
            if (wifi == null) return;
            if (multicastLock == null) {
                multicastLock = wifi.createMulticastLock(
                        "salto-zero-lan-discovery");
                multicastLock.setReferenceCounted(false);
            }
            if (!multicastLock.isHeld()) multicastLock.acquire();
            multicastLockHeld = multicastLock.isHeld();
        } catch (Exception e) {
            multicastLockHeld = false;
        }
    }

    private void releaseMulticastLockLocked() {
        try {
            if (multicastLock != null && multicastLock.isHeld()) {
                multicastLock.release();
            }
        } catch (Exception ignored) {
            // liberação é best-effort; o lock morre com o processo
        }
        multicastLockHeld = false;
    }

    /** Começa a anunciar a sala (host). Falha aqui não derruba a sala TCP. */
    private boolean startAnnouncer(int generation, String ip) {
        DatagramSocket socket = null;
        try {
            socket = new DatagramSocket(null);
            socket.setReuseAddress(true);
            socket.setBroadcast(true);
            // Origem = IP LAN da sala, para o ip anunciado bater com a origem.
            socket.bind(new InetSocketAddress(InetAddress.getByName(ip), 0));
        } catch (IOException e) {
            closeQuietly(socket);
            enqueueError("discovery_unavailable",
                    "Não foi possível anunciar a sala automaticamente. "
                            + "Passe o IP, a porta e o código manualmente.", null);
            return false;
        }
        synchronized (lanLock) {
            if (generation != lanGeneration || !"host".equals(lanRole)) {
                closeQuietly(socket);
                return false;
            }
            announceSocket = socket;
            announcing = true;
            announceFailures = 0;
        }
        final DatagramSocket announce = socket;
        startDaemon("sz-lan-announce", () -> announceLoop(generation, announce));
        return true;
    }

    private void announceLoop(int generation, DatagramSocket socket) {
        while (isCurrent(generation)) {
            synchronized (lanLock) {
                if (!"host".equals(lanRole)) return;
            }
            sendAnnouncement(socket);
            try {
                Thread.sleep(ANNOUNCE_INTERVAL_MS);
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    /**
     * Monta o anúncio da sala. NUNCA inclui o código: quem descobre a sala
     * ainda precisa digitar o código mostrado no aparelho do host.
     */
    private byte[] buildRoomAnnouncement() {
        synchronized (lanLock) {
            if (!"host".equals(lanRole) || roomId == null || bindIp == null) {
                return null;
            }
            try {
                JSONObject announcement = new JSONObject();
                announcement.put("__sz", 1);
                announcement.put("type", "room");
                announcement.put("app", "salto-zero");
                announcement.put("version", VERSION_NAME);
                announcement.put("ip", bindIp);
                announcement.put("port", lanPort);
                announcement.put("map", roomMap);
                announcement.put("mode", roomMode);
                announcement.put("players", 1 + peers.size());
                announcement.put("requiresCode", true);
                announcement.put("roomId", roomId);
                return announcement.toString().getBytes(StandardCharsets.UTF_8);
            } catch (JSONException e) {
                return null;
            }
        }
    }

    private void sendAnnouncement(DatagramSocket socket) {
        byte[] payload = buildRoomAnnouncement();
        if (payload == null) return;
        LinkedHashSet<String> destinations = new LinkedHashSet<>();
        destinations.add("255.255.255.255");
        for (LanAddress address : localLanAddresses()) {
            if (address.broadcast != null) destinations.add(address.broadcast);
        }
        int sent = 0;
        for (String destination : destinations) {
            try {
                // Destinos são IPs literais validados (sem DNS/internet).
                socket.send(new DatagramPacket(payload, payload.length,
                        InetAddress.getByName(destination), DISCOVERY_UDP_PORT));
                sent++;
            } catch (IOException ignored) {
                // Interface pode ter caído; o próximo ciclo tenta de novo.
            }
        }
        synchronized (lanLock) {
            if (socket == announceSocket) {
                announcing = sent > 0;
                if (sent > 0) announceFailures = 0;
                else announceFailures++;
            }
        }
    }

    private static class SeenRoom {
        String signature;
        long lastEmitAt;
        long lastSeenAt;
    }

    private void discoveryLoop(DatagramSocket socket, int generation) {
        LinkedHashMap<String, SeenRoom> seen = new LinkedHashMap<>();
        byte[] buffer = new byte[1024];
        long rateWindowStart = 0;
        int rateWindowCount = 0;
        while (true) {
            synchronized (discoveryLock) {
                if (generation != discoveryGeneration || !discovering) return;
            }
            DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
            try {
                socket.receive(packet);
            } catch (SocketTimeoutException e) {
                continue;
            } catch (IOException e) {
                synchronized (discoveryLock) {
                    if (generation != discoveryGeneration || !discovering) return;
                }
                enqueueError("discovery_failed",
                        "A procura automática de salas foi interrompida. "
                                + "Você ainda pode entrar pelo IP, porta e código.", null);
                stopDiscovery();
                return;
            }
            JSONObject event = parseRoomAnnouncement(packet);
            if (event == null) continue;
            long now = System.currentTimeMillis();
            String roomId = event.optString("roomId");
            String signature = event.optString("ip") + ":" + event.optInt("port")
                    + "|" + event.optString("map") + "|" + event.optString("mode")
                    + "|" + event.optInt("players");
            SeenRoom previous = seen.get(roomId);
            boolean changed = previous == null || !signature.equals(previous.signature);
            if (previous == null) {
                // Teto de salas acompanhadas: poda as que sumiram há >10s.
                seen.values().removeIf(room -> now - room.lastSeenAt > 10000);
                if (seen.size() >= MAX_DISCOVERY_ROOMS) continue;
                previous = new SeenRoom();
                previous.lastEmitAt = 0;
                seen.put(roomId, previous);
            }
            previous.lastSeenAt = now;
            // Dedupe: mesmo anúncio só repete a cada ~2,5s (ou se mudar),
            // para não inundar a fila de eventos do JS.
            if (!changed && now - previous.lastEmitAt < DISCOVERY_DEDUPE_MS) continue;
            if (now - rateWindowStart >= 1000) {
                rateWindowStart = now;
                rateWindowCount = 0;
            }
            if (rateWindowCount >= MAX_DISCOVERY_EVENTS_PER_SECOND) continue;
            rateWindowCount++;
            previous.signature = signature;
            previous.lastEmitAt = now;
            synchronized (discoveryLock) {
                discoveryRoomEvents++;
            }
            enqueueEvent(event);
        }
    }

    /**
     * Valida um anúncio UDP e devolve o evento room_found, ou null.
     * Conteúdo recebido é só dado validado — nunca executado.
     */
    private JSONObject parseRoomAnnouncement(DatagramPacket packet) {
        if (packet.getLength() == 0 || packet.getLength() > MAX_DISCOVERY_BYTES) {
            return null;
        }
        InetAddress source = packet.getAddress();
        if (source == null) return null;
        String sourceIp = source.getHostAddress();
        if (!isPrivateOrLinkLocalIpv4(sourceIp)) return null;
        String text;
        try {
            text = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(packet.getData(),
                            packet.getOffset(), packet.getLength())).toString();
        } catch (CharacterCodingException e) {
            return null;
        }
        JSONObject announcement;
        try {
            announcement = new JSONObject(text);
        } catch (JSONException e) {
            return null;
        }
        if (announcement.has("code")) return null;   // código nunca viaja no anúncio
        Integer marker = strictJsonInt(announcement.opt("__sz"));
        if (marker == null || marker != 1) return null;
        if (!"room".equals(strictJsonString(announcement, "type"))) return null;
        if (!"salto-zero".equals(strictJsonString(announcement, "app"))) {
            return null;
        }
        String version = strictJsonString(announcement, "version");
        if (version == null || !version.matches(
                "[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}-beta\\.[0-9]{1,3}")) {
            return null;
        }
        String ip = strictJsonString(announcement, "ip");
        // O ip anunciado tem que ser o da origem do pacote (sem redirecionar
        // o convidado para um terceiro) e privado/link-local.
        if (ip == null || !ip.equals(sourceIp) || !isPrivateOrLinkLocalIpv4(ip)) {
            return null;
        }
        Integer port = strictJsonInt(announcement.opt("port"));
        if (port == null || port < MIN_PORT || port > MAX_PORT) return null;
        String map = validateRoomLabel(strictJsonString(announcement, "map"));
        String mode = validateRoomLabel(strictJsonString(announcement, "mode"));
        if (map == null || mode == null) return null;
        Integer players = strictJsonInt(announcement.opt("players"));
        if (players == null || players < 1 || players > MAX_PEERS + 1) return null;
        if (announcement.opt("requiresCode") != Boolean.TRUE) return null;
        String announcedRoomId = strictJsonString(announcement, "roomId");
        if (announcedRoomId == null
                || !announcedRoomId.matches("[a-f0-9]{8,32}")) {
            return null;
        }
        synchronized (lanLock) {
            // Não reporta a própria sala para quem está hospedando.
            if ("host".equals(lanRole) && announcedRoomId.equals(roomId)) return null;
        }
        try {
            JSONObject event = newEvent("room_found");
            event.put("ip", ip);
            event.put("port", port.intValue());
            event.put("map", map);
            event.put("mode", mode);
            event.put("players", players.intValue());
            event.put("requiresCode", true);
            event.put("roomId", announcedRoomId);
            event.put("version", version);
            return event;
        } catch (JSONException e) {
            return null;
        }
    }

    /** String de verdade no JSON (sem coerção de número/bool para texto). */
    private String strictJsonString(JSONObject object, String key) {
        Object value = object.opt(key);
        return value instanceof String ? (String) value : null;
    }

    /** Inteiro de verdade no JSON (sem coerção de string, sem fração). */
    private Integer strictJsonInt(Object value) {
        if (!(value instanceof Number)) return null;
        double number = ((Number) value).doubleValue();
        if (number != Math.floor(number)
                || number < Integer.MIN_VALUE || number > Integer.MAX_VALUE) {
            return null;
        }
        return (int) number;
    }

    private String generateRoomId() {
        byte[] bytes = new byte[8];
        new SecureRandom().nextBytes(bytes);
        StringBuilder id = new StringBuilder(16);
        for (byte b : bytes) id.append(String.format(Locale.ROOT, "%02x", b));
        return id.toString();
    }

    private void closeQuietly(DatagramSocket socket) {
        if (socket != null) socket.close();
    }

    /**
     * Fecha tudo de forma limpa: sala TCP, anúncio UDP e descoberta
     * (com liberação do MulticastLock). Retorna true se havia algo ativo.
     * Mapa/modo informados são mantidos para a próxima sala.
     */
    private boolean closeLan(String reason) {
        ServerSocket server;
        DatagramSocket announce;
        Socket connecting;
        List<Peer> toClose = new ArrayList<>();
        boolean wasRoleActive;
        synchronized (lanLock) {
            wasRoleActive = !"idle".equals(lanRole);
            server = serverSocket;
            announce = announceSocket;
            connecting = connectingSocket;
            toClose.addAll(peers.values());
            if (clientPeer != null) toClose.add(clientPeer);
            lanGeneration++;   // invalida threads antigas (sem eventos duplicados)
            lanRole = "idle";
            lanState = "idle";
            serverSocket = null;
            announceSocket = null;
            announcing = false;
            announceFailures = 0;
            connectingSocket = null;
            clientPeer = null;
            peers.clear();
            roomCode = null;
            roomId = null;
            lanPort = 0;
            bindIp = null;
            ownPeerId = null;
        }
        closeQuietly(server);
        closeQuietly(announce);
        closeQuietly(connecting);
        for (Peer peer : toClose) peer.closeSocket();
        boolean wasDiscovering = stopDiscovery();
        if (wasRoleActive) {
            try {
                JSONObject event = newEvent("closed");
                event.put("reason", reason);
                enqueueEvent(event);
            } catch (JSONException ignored) {
                // evento é best-effort no fechamento
            }
        }
        return wasRoleActive || wasDiscovering;
    }

    // =====================================================================
    // LAN — servidor
    // =====================================================================

    private void acceptLoop(ServerSocket server, int generation) {
        while (true) {
            Socket socket;
            try {
                socket = server.accept();
            } catch (IOException e) {
                if (isCurrent(generation) && !server.isClosed()) {
                    enqueueError("accept_failed", "Servidor LAN interrompido.", null);
                    closeLan("server_failed");
                }
                return;
            }
            String remoteIp = remoteIp(socket);
            if (!isPrivateOrLinkLocalIpv4(remoteIp) && !"127.0.0.1".equals(remoteIp)) {
                closeQuietly(socket);
                enqueueError("peer_rejected",
                        "Conexão de fora da rede local recusada.", null, "not_lan");
                continue;
            }
            synchronized (lanLock) {
                if (generation != lanGeneration || !"host".equals(lanRole)) {
                    closeQuietly(socket);
                    return;
                }
                if (peers.size() >= MAX_PEERS
                        || pendingHandshakes >= MAX_PENDING_HANDSHAKES) {
                    // Responde room_full antes de fechar, para o convidado
                    // ver "sala cheia" em vez de uma queda sem explicação.
                    rejectWithRoomFull(socket);
                    enqueueError("peer_rejected",
                            "Sala cheia: nova entrada recusada.", null, "room_full");
                    continue;
                }
                pendingHandshakes++;
            }
            startDaemon("sz-lan-peer", () -> hostHandshake(socket, generation));
        }
    }

    private void hostHandshake(Socket socket, int generation) {
        Peer peer = null;
        boolean pendingReleased = false;
        try {
            peer = new Peer(socket);
            socket.setSoTimeout(HANDSHAKE_TIMEOUT_MS);
            String line = readLineBounded(peer.input, MAX_HANDSHAKE_BYTES);
            String expectedCode;
            synchronized (lanLock) {
                expectedCode = roomCode;
            }
            if (!isValidHello(line, expectedCode)) {
                sendControlErrorAndClose(peer, "auth_failed");
                enqueueError("peer_rejected",
                        "Um aparelho tentou entrar com o código incorreto.",
                        null, "auth_failed");
                return;
            }
            boolean roomFull = false;
            synchronized (lanLock) {
                if (generation != lanGeneration || !"host".equals(lanRole)) return;
                if (peers.size() >= MAX_PEERS) {
                    roomFull = true;
                } else {
                    peer.id = "p" + nextPeerSeq++;
                    peer.authenticated = true;
                    peers.put(peer.id, peer);
                }
            }
            if (roomFull) {
                sendControlErrorAndClose(peer, "room_full");
                enqueueError("peer_rejected",
                        "Sala cheia: nova entrada recusada.", null, "room_full");
                return;
            }
            // Handshake terminou: libera a vaga de handshake já, senão o
            // limite de handshakes viraria teto de jogadores conectados.
            synchronized (lanLock) {
                if (pendingHandshakes > 0) pendingHandshakes--;
            }
            pendingReleased = true;
            socket.setSoTimeout(0);
            JSONObject welcome = new JSONObject();
            welcome.put("__sz", 1);
            welcome.put("type", "welcome");
            welcome.put("peerId", peer.id);
            peer.enqueueOutbound(welcome.toString());
            peer.startWriter();
            JSONObject joined = newEvent("peer_joined");
            joined.put("peerId", peer.id);
            joined.put("from", peer.remoteIp);
            enqueueEvent(joined);
            readerLoop(peer, generation, true);
        } catch (Exception e) {
            // Handshake falhou/timeout: fecha sem vazar detalhe ao cliente.
            if (peer != null && peer.authenticated) {
                disconnectPeer(peer, generation, true, "error");
            }
        } finally {
            if (!pendingReleased) {
                synchronized (lanLock) {
                    if (pendingHandshakes > 0) pendingHandshakes--;
                }
            }
            if (peer != null && !peer.authenticated) peer.closeSocket();
            closeQuietly(socket);
        }
    }

    /**
     * Envia o erro de controle e fecha sem RST: shutdownOutput + dreno
     * curto da entrada, para o convidado realmente receber o
     * auth_failed/room_full em vez de só ver a conexão cair.
     */
    private void sendControlErrorAndClose(Peer peer, String error) {
        sendDirectQuietly(peer, controlError(error));
        try {
            peer.socket.shutdownOutput();
            peer.socket.setSoTimeout(700);
            byte[] drain = new byte[1024];
            int total = 0;
            int read;
            while (total < 8192 && (read = peer.input.read(drain)) != -1) {
                total += read;
            }
        } catch (IOException ignored) {
            // convidado já fechou ou demorou: fecha mesmo assim
        }
        peer.closeSocket();
    }

    /** Sala cheia já no accept: responde room_full e fecha com dreno. */
    private void rejectWithRoomFull(Socket socket) {
        startDaemon("sz-lan-reject", () -> {
            try {
                socket.setSoTimeout(700);
                OutputStream out = socket.getOutputStream();
                out.write((controlError("room_full") + "\n")
                        .getBytes(StandardCharsets.UTF_8));
                out.flush();
                socket.shutdownOutput();
                InputStream in = socket.getInputStream();
                byte[] drain = new byte[1024];
                int total = 0;
                int read;
                while (total < 8192 && (read = in.read(drain)) != -1) {
                    total += read;
                }
            } catch (IOException ignored) {
                // convidado já fechou ou demorou: fecha mesmo assim
            } finally {
                closeQuietly(socket);
            }
        });
    }

    private boolean isValidHello(String line, String expectedCode) {
        if (line == null || expectedCode == null) return false;
        try {
            JSONObject hello = new JSONObject(line);
            if (hello.optInt("__sz", 0) != 1) return false;
            if (!"hello".equals(hello.optString("type"))) return false;
            String code = normalizeRoomCode(hello.optString("code", ""));
            if (code == null) return false;
            return MessageDigest.isEqual(
                    code.getBytes(StandardCharsets.UTF_8),
                    expectedCode.getBytes(StandardCharsets.UTF_8));
        } catch (JSONException e) {
            return false;
        }
    }

    // =====================================================================
    // LAN — cliente
    // =====================================================================

    private void clientLoop(String host, int port, String code, int generation) {
        Socket socket = null;
        Peer peer = null;
        boolean connected = false;
        String phase = "connect";   // connect | handshake (p/ classificar o erro)
        try {
            socket = new Socket();
            synchronized (lanLock) {
                if (generation != lanGeneration) {
                    closeQuietly(socket);
                    return;
                }
                connectingSocket = socket;   // lanClose() interrompe a espera
            }
            socket.connect(new InetSocketAddress(InetAddress.getByName(host), port),
                    CONNECT_TIMEOUT_MS);
            phase = "handshake";
            peer = new Peer(socket);
            peer.id = "host";
            socket.setSoTimeout(HANDSHAKE_TIMEOUT_MS);
            JSONObject hello = new JSONObject();
            hello.put("__sz", 1);
            hello.put("type", "hello");
            hello.put("code", code);
            sendDirect(peer, hello.toString());
            String line = readLineBounded(peer.input, MAX_HANDSHAKE_BYTES);
            if (line == null) {
                failJoin(generation, "host_closed",
                        "A sala foi fechada pelo outro aparelho antes de você entrar.");
                return;
            }
            JSONObject reply;
            try {
                reply = new JSONObject(line);
            } catch (JSONException e) {
                failJoin(generation, "join_failed",
                        "O outro aparelho respondeu de forma inesperada. Confira se "
                                + "é uma sala do SALTO ZERO nesse IP e porta.");
                return;
            }
            Integer marker = strictJsonInt(reply.opt("__sz"));
            if (marker == null || marker != 1) {
                failJoin(generation, "join_failed",
                        "O outro aparelho respondeu de forma inesperada. Confira se "
                                + "é uma sala do SALTO ZERO nesse IP e porta.");
                return;
            }
            if ("error".equals(reply.optString("type"))) {
                String serverError = reply.optString("error", "");
                if ("auth_failed".equals(serverError)) {
                    failJoin(generation, "auth_failed",
                            "Código da sala incorreto. Confira o código mostrado "
                                    + "no aparelho que criou a sala.");
                } else if ("room_full".equals(serverError)) {
                    failJoin(generation, "room_full",
                            "Sala cheia: já atingiu o limite de jogadores.");
                } else {
                    failJoin(generation, "join_failed",
                            "O aparelho que criou a sala recusou a entrada.");
                }
                return;
            }
            if (!"welcome".equals(reply.optString("type"))) {
                failJoin(generation, "join_failed",
                        "O outro aparelho respondeu de forma inesperada. Confira se "
                                + "é uma sala do SALTO ZERO nesse IP e porta.");
                return;
            }
            String assignedId = reply.optString("peerId", "");
            if (!assignedId.matches("p[0-9]{1,6}")) assignedId = "p?";
            synchronized (lanLock) {
                if (generation != lanGeneration || !"client".equals(lanRole)) return;
                peer.authenticated = true;
                clientPeer = peer;
                ownPeerId = assignedId;
                lanState = "connected";
            }
            connected = true;
            socket.setSoTimeout(0);
            peer.startWriter();
            JSONObject event = newEvent("connected");
            event.put("peerId", "host");
            event.put("ownPeerId", assignedId);
            event.put("host", host);
            event.put("port", port);
            enqueueEvent(event);
            readerLoop(peer, generation, false);
        } catch (Exception e) {
            if (!connected) {
                // Erro distinto por causa, sem vazar detalhe técnico.
                if (e instanceof SocketTimeoutException) {
                    failJoin(generation, "connect_timeout",
                            "connect".equals(phase)
                                    ? "Tempo esgotado ao conectar. Confira se os dois "
                                            + "aparelhos estão no mesmo Wi-Fi/hotspot e se o "
                                            + "roteador não está isolando os aparelhos "
                                            + "(isolamento de clientes/AP)."
                                    : "O outro aparelho não respondeu ao entrar na sala. "
                                            + "Confira o mesmo Wi-Fi/hotspot e tente de novo.");
                } else if (e instanceof ConnectException) {
                    failJoin(generation, "connection_refused",
                            "Conexão recusada: confira o IP e a porta e se a sala já "
                                    + "foi criada no outro aparelho.");
                } else if (e instanceof NoRouteToHostException
                        || e instanceof UnknownHostException) {
                    failJoin(generation, "host_unreachable",
                            "Aparelho não encontrado nesta rede: confira o IP e se os "
                                    + "dois estão no mesmo Wi-Fi/hotspot.");
                } else if ("connect".equals(phase)) {
                    failJoin(generation, "host_unreachable",
                            "Não foi possível alcançar o outro aparelho: confira o IP, "
                                    + "a porta e o mesmo Wi-Fi/hotspot.");
                } else {
                    failJoin(generation, "host_closed",
                            "A sala foi fechada pelo outro aparelho antes de você entrar.");
                }
            }
        } finally {
            synchronized (lanLock) {
                if (connectingSocket == socket) connectingSocket = null;
            }
            if (peer != null && !connected) peer.closeSocket();
            closeQuietly(socket);
        }
    }

    private void failJoin(int generation, String error, String message) {
        synchronized (lanLock) {
            if (generation != lanGeneration) return;
            lanRole = "idle";
            lanState = "idle";
            clientPeer = null;
            roomCode = null;
            lanPort = 0;
            bindIp = null;
            ownPeerId = null;
        }
        enqueueError(error, message, null);
    }

    // =====================================================================
    // LAN — leitura/escrita por peer
    // =====================================================================

    private void readerLoop(Peer peer, int generation, boolean asHost) {
        String reason = "remote_closed";
        try {
            while (peer.open && isCurrent(generation)) {
                String line = readLineBounded(peer.input, MAX_MESSAGE_BYTES);
                if (line == null) break;
                if (line.trim().isEmpty()) continue;
                if (!peer.allowMessage()) {
                    enqueueError("rate_limited", "Peer enviando rápido demais.", peer.id);
                    reason = "rate_limited";
                    break;
                }
                JSONObject data;
                try {
                    data = new JSONObject(line);
                } catch (JSONException e) {
                    if (registerInvalid(peer)) { reason = "invalid_messages"; break; }
                    continue;
                }
                if (data.has("__sz")) {   // controle só no handshake
                    if (registerInvalid(peer)) { reason = "invalid_messages"; break; }
                    continue;
                }
                JSONObject event = newEvent("message");
                event.put("peerId", peer.id);
                event.put("from", peer.remoteIp);
                event.put("data", data);   // dado puro: nunca executado
                enqueueEvent(event);
            }
        } catch (LineTooLargeException e) {
            enqueueError("message_too_large", "Peer enviou mensagem grande demais.", peer.id);
            reason = "message_too_large";
        } catch (Exception e) {
            reason = "error";
        } finally {
            disconnectPeer(peer, generation, asHost, reason);
        }
    }

    private boolean registerInvalid(Peer peer) {
        peer.invalidCount++;
        if (peer.invalidCount == 1) {
            enqueueError("invalid_message", "Peer enviou JSON inválido (ignorado).", peer.id);
        }
        return peer.invalidCount >= MAX_INVALID_MESSAGES;
    }

    private void disconnectPeer(Peer peer, int generation, boolean asHost, String reason) {
        boolean notify = false;
        synchronized (lanLock) {
            if (generation == lanGeneration) {
                if (asHost) {
                    notify = peers.remove(peer.id) != null;
                } else if (clientPeer == peer) {
                    clientPeer = null;
                    lanRole = "idle";
                    lanState = "idle";
                    roomCode = null;
                    lanPort = 0;
                    bindIp = null;
                    ownPeerId = null;
                    notify = true;
                }
            }
        }
        peer.closeSocket();
        if (notify) {
            try {
                JSONObject event = newEvent(asHost ? "peer_left" : "closed");
                event.put("peerId", peer.id);
                event.put("from", peer.remoteIp);
                event.put("reason", reason);
                if (!asHost) {
                    // Queda do lado do host tem código próprio e claro.
                    if ("remote_closed".equals(reason) || "error".equals(reason)) {
                        event.put("error", "host_closed");
                        event.put("message",
                                "O aparelho que criou a sala encerrou a conexão.");
                    } else {
                        event.put("error", reason);
                    }
                }
                enqueueEvent(event);
            } catch (JSONException ignored) {
                // best-effort
            }
        }
    }

    /** Uma conexão TCP. Escrita por fila limitada em thread daemon própria. */
    private class Peer {
        String id;
        final Socket socket;
        final String remoteIp;
        final BufferedInputStream input;
        final OutputStream output;
        final Object writeLock = new Object();
        final ArrayDeque<String> outbound = new ArrayDeque<>();
        volatile boolean open = true;
        boolean authenticated = false;
        int invalidCount = 0;
        private long rateWindowStart = 0;
        private int rateCount = 0;

        Peer(Socket socket) throws IOException {
            this.socket = socket;
            this.remoteIp = remoteIp(socket);
            socket.setTcpNoDelay(true);
            socket.setKeepAlive(true);
            this.input = new BufferedInputStream(socket.getInputStream());
            this.output = socket.getOutputStream();
        }

        boolean enqueueOutbound(String line) {
            synchronized (outbound) {
                if (!open) return false;
                while (outbound.size() >= MAX_OUTBOUND_QUEUE) {
                    outbound.pollFirst();   // descarta a mais antiga (estado velho)
                }
                outbound.addLast(line);
                outbound.notifyAll();
                return true;
            }
        }

        void startWriter() {
            startDaemon("sz-lan-writer", () -> {
                while (open) {
                    String line;
                    synchronized (outbound) {
                        while (open && outbound.isEmpty()) {
                            try {
                                outbound.wait(1000);
                            } catch (InterruptedException e) {
                                return;
                            }
                        }
                        if (!open) return;
                        line = outbound.pollFirst();
                    }
                    if (line == null) continue;
                    try {
                        synchronized (writeLock) {
                            output.write(line.getBytes(StandardCharsets.UTF_8));
                            output.write('\n');
                            output.flush();
                        }
                    } catch (IOException e) {
                        closeSocket();   // reader percebe e gera o evento de saída
                        return;
                    }
                }
            });
        }

        synchronized boolean allowMessage() {
            long now = System.currentTimeMillis();
            if (now - rateWindowStart >= 1000) {
                rateWindowStart = now;
                rateCount = 0;
            }
            rateCount++;
            return rateCount <= MAX_MESSAGES_PER_SECOND;
        }

        void closeSocket() {
            open = false;
            synchronized (outbound) {
                outbound.notifyAll();
            }
            closeQuietly(socket);
        }
    }

    // =====================================================================
    // LAN — utilidades (validação, IPs locais, eventos, JSON)
    // =====================================================================

    private boolean isCurrent(int generation) {
        synchronized (lanLock) {
            return generation == lanGeneration;
        }
    }

    private void enqueueEvent(JSONObject event) {
        synchronized (eventQueue) {
            while (eventQueue.size() >= MAX_EVENT_QUEUE) {
                eventQueue.pollFirst();   // descarta o mais antigo
                droppedEvents++;
            }
            eventQueue.addLast(event);
        }
    }

    private void enqueueError(String error, String message, String peerId) {
        enqueueError(error, message, peerId, null);
    }

    private void enqueueError(String error, String message, String peerId,
                              String reason) {
        try {
            JSONObject event = newEvent("error");
            event.put("error", error);
            event.put("message", message);
            if (peerId != null) event.put("peerId", peerId);
            if (reason != null) event.put("reason", reason);
            enqueueEvent(event);
        } catch (JSONException ignored) {
            // best-effort
        }
    }

    private JSONObject newEvent(String type) throws JSONException {
        JSONObject event = new JSONObject();
        event.put("type", type);
        event.put("at", System.currentTimeMillis());
        return event;
    }

    private String errorJson(String error, String message) {
        try {
            JSONObject out = new JSONObject();
            out.put("ok", false);
            out.put("error", error);
            out.put("message", message);
            return out.toString();
        } catch (JSONException e) {
            return "{\"ok\":false,\"error\":\"internal\"}";
        }
    }

    private String controlError(String error) {
        return "{\"__sz\":1,\"type\":\"error\",\"error\":\"" + error + "\"}";
    }

    private void sendDirect(Peer peer, String line) throws IOException {
        synchronized (peer.writeLock) {
            peer.output.write(line.getBytes(StandardCharsets.UTF_8));
            peer.output.write('\n');
            peer.output.flush();
        }
    }

    private void sendDirectQuietly(Peer peer, String line) {
        try {
            sendDirect(peer, line);
        } catch (IOException ignored) {
            // peer já caiu
        }
    }

    private static class LineTooLargeException extends IOException {
    }

    /** Lê uma linha com teto de bytes (nunca aloca sem limite) e UTF-8 estrito. */
    private String readLineBounded(InputStream in, int maxBytes) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') {
                byte[] bytes = buffer.toByteArray();
                int length = bytes.length;
                if (length > 0 && bytes[length - 1] == '\r') length--;
                try {
                    return StandardCharsets.UTF_8.newDecoder()
                            .onMalformedInput(CodingErrorAction.REPORT)
                            .onUnmappableCharacter(CodingErrorAction.REPORT)
                            .decode(ByteBuffer.wrap(bytes, 0, length)).toString();
                } catch (CharacterCodingException e) {
                    throw new IOException("UTF-8 inválido");
                }
            }
            buffer.write(b);
            if (buffer.size() > maxBytes) throw new LineTooLargeException();
        }
        return null;   // EOF (linha parcial é descartada)
    }

    private String normalizeRoomCode(String code) {
        if (code == null) return null;
        String normalized = code.trim().toUpperCase(Locale.ROOT);
        if (normalized.length() < 4 || normalized.length() > 12) return null;
        if (!normalized.matches("[A-Z0-9][A-Z0-9-]{2,10}[A-Z0-9]")) return null;
        return normalized;
    }

    private String generateRoomCode() {
        SecureRandom random = new SecureRandom();
        StringBuilder code = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
            code.append(CODE_ALPHABET.charAt(random.nextInt(CODE_ALPHABET.length())));
        }
        return code.toString();
    }

    /** Só IPv4 literal privado/link-local/loopback; hostname/DNS é recusado. */
    private String validateLanHost(String host) {
        if (host == null) return null;
        String trimmed = host.trim();
        int[] octets = parseIpv4(trimmed);
        if (octets == null) return null;
        if ("127.0.0.1".equals(trimmed)) return trimmed;
        return isPrivateOrLinkLocal(octets) ? trimmed : null;
    }

    private boolean isPrivateOrLinkLocalIpv4(String ip) {
        int[] octets = ip == null ? null : parseIpv4(ip);
        return octets != null && isPrivateOrLinkLocal(octets);
    }

    private boolean isPrivateOrLinkLocal(int[] o) {
        if (o[0] == 10) return true;
        if (o[0] == 172 && o[1] >= 16 && o[1] <= 31) return true;
        if (o[0] == 192 && o[1] == 168) return true;
        return o[0] == 169 && o[1] == 254;
    }

    private int[] parseIpv4(String ip) {
        String[] parts = ip.split("\\.", -1);
        if (parts.length != 4) return null;
        int[] octets = new int[4];
        for (int i = 0; i < 4; i++) {
            String part = parts[i];
            if (part.isEmpty() || part.length() > 3) return null;
            if (part.length() > 1 && part.charAt(0) == '0') return null; // sem octal ambíguo
            for (int j = 0; j < part.length(); j++) {
                if (!Character.isDigit(part.charAt(j))) return null;
            }
            octets[i] = Integer.parseInt(part);
            if (octets[i] > 255) return null;
        }
        return octets;
    }

    private String remoteIp(Socket socket) {
        InetAddress address = socket.getInetAddress();
        return address == null ? "" : address.getHostAddress();
    }

    private static class LanAddress {
        final String ip;
        final String iface;
        final String broadcast;   // broadcast da sub-rede, ou null
        final int score;

        LanAddress(String ip, String iface, String broadcast, int score) {
            this.ip = ip;
            this.iface = iface;
            this.broadcast = broadcast;
            this.score = score;
        }
    }

    /**
     * IPv4 locais privados, melhores primeiro (wlan/hotspot/ethernet).
     * Não precisa de ACCESS_WIFI_STATE: não lê SSID/BSSID, só interfaces.
     */
    private List<LanAddress> localLanAddresses() {
        List<LanAddress> result = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces == null) return result;
            while (ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                if (!iface.isUp() || iface.isLoopback() || iface.isVirtual()) continue;
                String name = iface.getName() == null ? ""
                        : iface.getName().toLowerCase(Locale.ROOT);
                if (name.contains("rmnet") || name.contains("ccmni")
                        || name.contains("tun") || name.contains("ppp")) {
                    continue;   // celular/VPN não é LAN do jogo
                }
                int score = 10;
                if (name.startsWith("wlan") || name.contains("wifi")) score = 100;
                else if (name.startsWith("ap") || name.startsWith("swlan")) score = 90;
                else if (name.startsWith("eth")) score = 80;
                else if (name.contains("rndis") || name.startsWith("usb")) score = 70;
                for (InterfaceAddress interfaceAddress : iface.getInterfaceAddresses()) {
                    InetAddress address = interfaceAddress.getAddress();
                    if (!(address instanceof Inet4Address)) continue;
                    String ip = address.getHostAddress();
                    if (ip == null || !isPrivateOrLinkLocalIpv4(ip)) continue;
                    InetAddress broadcastAddress = interfaceAddress.getBroadcast();
                    String broadcast = broadcastAddress == null
                            ? null : broadcastAddress.getHostAddress();
                    if (broadcast != null && parseIpv4(broadcast) == null) {
                        broadcast = null;
                    }
                    int adjusted = score - (ip.startsWith("169.254.") ? 20 : 0);
                    boolean duplicate = false;
                    for (LanAddress existing : result) {
                        if (existing.ip.equals(ip)) { duplicate = true; break; }
                    }
                    if (!duplicate) {
                        result.add(new LanAddress(ip, iface.getName(), broadcast, adjusted));
                    }
                }
            }
        } catch (Exception ignored) {
            // Sem interfaces legíveis: lanInfo devolve lista vazia.
        }
        Collections.sort(result, new Comparator<LanAddress>() {
            @Override
            public int compare(LanAddress a, LanAddress b) {
                if (a.score != b.score) return b.score - a.score;
                return a.ip.compareTo(b.ip);
            }
        });
        return result;
    }

    private JSONArray ipArray(List<LanAddress> addresses) {
        JSONArray array = new JSONArray();
        for (LanAddress a : addresses) array.put(a.ip);
        return array;
    }

    /** Transports da rede ativa (ACCESS_NETWORK_STATE; sem SSID). */
    private JSONObject networkTransports() throws JSONException {
        JSONObject transports = new JSONObject();
        transports.put("wifi", false);
        transports.put("ethernet", false);
        transports.put("cellular", false);
        transports.put("vpn", false);
        try {
            ConnectivityManager cm =
                    (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (cm == null) return transports;
            Network active = cm.getActiveNetwork();
            if (active == null) return transports;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            if (caps == null) return transports;
            transports.put("wifi", caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI));
            transports.put("ethernet",
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
            transports.put("cellular",
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR));
            transports.put("vpn", caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN));
        } catch (Exception ignored) {
            // Informação auxiliar apenas.
        }
        return transports;
    }

    private void startDaemon(String name, Runnable task) {
        Thread thread = new Thread(task, name);
        thread.setDaemon(true);
        thread.start();
    }

    private void closeQuietly(ServerSocket socket) {
        if (socket != null) {
            try { socket.close(); } catch (IOException ignored) { }
        }
    }

    private void closeQuietly(Socket socket) {
        if (socket != null) {
            try { socket.close(); } catch (IOException ignored) { }
        }
    }

    // =====================================================================
    // WebView: serve assets/www e bloqueia qualquer navegação externa
    // =====================================================================

    private class LocalAssetClient extends WebViewClient {

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (LOCAL_HOST.equals(url.getHost())) return false;
            // Variante privada: navegação externa é bloqueada, nunca abre
            // navegador nem carrega dentro do jogo.
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(
                WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!LOCAL_HOST.equals(url.getHost())) {
                // Mesmo com permissão INTERNET (só p/ sockets LAN), a WebView
                // não busca nada fora dos assets locais.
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
                headers.put("Cache-Control", "no-cache");
                headers.put("Access-Control-Allow-Origin", "*");
                return new WebResourceResponse(mime, encoding, 200, "OK", headers, in);
            } catch (FileNotFoundException e) {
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
