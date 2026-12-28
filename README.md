# SALTO ZERO — wrapper Android (WebView mínimo)

Transforma o jogo HTML5 Canvas/JS puro (offline, sem CDN) em APK Android
instalável: landscape travado, imersivo (sem barras), tela acesa, save em
`localStorage` e sem nenhuma dependência (sem npm, Expo, Capacitor ou
Firebase). A v0.9.1-beta.1 (versionCode 14) pede só 4 permissões:
INTERNET + ACCESS_NETWORK_STATE + CHANGE_WIFI_MULTICAST_STATE para o
multiplayer local Wi-Fi/LAN (sockets na rede local, descoberta automática
de salas; a WebView continua sem rede externa) e VIBRATE.

- Pacote: `com.gabriel.saltozero`
- Repositório sugerido: `i3ieel/salto-zero` (público, como os outros apps)
- APK da release: `Salto-Zero.apk` (nome que a i3-Store espera no catálogo)
- Compilação: GitHub Actions manual (`.github/workflows/build-local.yml`),
  Gradle + assinatura própria nos secrets — mesmo padrão de i3-Store/Lista.
- Análise completa da rota: `../android-rota.md`

## Estrutura

```
settings.gradle / build.gradle / gradle.properties   Gradle (AGP 8.7.3)
gradle/wrapper/gradle-wrapper.properties             Gradle 8.9 (jar via CI)
app/build.gradle                                     versão + assinatura
app/src/main/AndroidManifest.xml                     landscape, LAUNCHER, LAN+VIBRATE
app/src/main/java/com/gabriel/saltozero/MainActivity.java
app/src/main/res/                                    nome, tema, ícone adaptativo
app/src/main/assets/www/                             O JOGO (index.html + arquivos)
.github/workflows/build-local.yml                    compila + confere + artefato
.github/workflows/publish-release.yml                release a partir do artefato
.github/workflows/notify-store.yml                   avisa a i3-Store na release
tools/copy-game.sh                                   copia o jogo p/ assets/www
tools/check-wrapper.py                               conferência estática
CHANGELOG.md                                         1ª seção = notas da release
```

## Como o jogo é servido

`assets/www` é servido em `https://appassets.androidplatform.net/` por
interceptação na WebView (não é rede externa; a permissão INTERNET é só
para os sockets LAN da ponte nativa). Isso faz
módulos ES (`<script type="module">`), `fetch()` de arquivos locais e
`localStorage` funcionarem; `file://` bloquearia módulos por CORS.
Navegação para fora é bloqueada/aberta no navegador, nunca dentro do jogo.

Contrato opcional com o jogo (nada obrigatório):

- `window.__saltoZeroBack = () => true` — botão Voltar tratado (pausa/menu);
  sem isso, Voltar volta no histórico ou sai do jogo.
- `window.SaltoZeroAndroid.vibrate(ms)` / `.haptic()` / `.exitApp()` /
  `.isAndroid()` — só existe dentro do APK; na web, testar antes de chamar.
- Ponte LAN: `lanHost/lanJoin/lanSend/lanPoll/lanClose/lanInfo/
  lanSetRoomInfo/lanDiscoverStart/lanDiscoverStop` (JSON string, nunca
  lança para o JS; host autoritativo, só IP privado, código de 6
  caracteres, descoberta UDP broadcast na mesma Wi-Fi).
- Pausar em `visibilitychange` (hidden), como na web.
- Viewport com `viewport-fit=cover` e controles respeitando a área segura
  (notch) — o wrapper usa a tela inteira, incluindo sob o recorte.

## Rodada de versão (depois da primeira)

1. Copiar o jogo: `bash tools/copy-game.sh` e conferir
   `python3 tools/check-wrapper.py`.
2. Subir `versionCode` (+1) e `versionName` em `app/build.gradle`;
   nova seção no topo do `CHANGELOG.md`.
3. Push no repositório e disparar `build-local.yml` (manual).
4. Conferir no log: SHA-1 da assinatura, pacote/versão, tamanho do APK.
5. Baixar o artefato `Salto-Zero-apk` e mandar para o Gabriel testar
   por cima da versão instalada (mesma chave = atualização, save mantido).
6. Com aprovação dele: `publish-release.yml` com `run_id` + tag
   (`vX.Y.Z` ou `vX.Y.Z-beta.N`, prerelease se beta). O `notify-store.yml`
   avisa a i3-Store, que atualiza o catálogo e notifica.

## Estado

v0.9.0-beta.1 publicada em 2026-12-28: prerelease
https://github.com/i3ieel/salto-zero/releases/tag/v0.9.0-beta.1
(build run 52328346973, 64 s, custo zero em repo público; APK
990.593 bytes, versionCode 13, mesma assinatura da v0.8.3), catálogo
da i3-Store (servidor v53/D1) nos dois endereços e push único pela
rede de segurança do catálogo. Teste no POCO e LAN com dois celulares
ainda pendentes.

## Assinatura

Chave própria do jogo (PKCS12), só nos secrets do repositório, mesmos
4 nomes dos outros apps: `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
Nunca commitar keystore/senha, nunca reutilizar a chave de outro app.
Registrar o SHA-1/SHA-256 público aqui depois da primeira compilação.
Atenção: secrets são a única cópia (mesma pendência dos outros apps) —
decisão de cópia de segurança é do Gabriel.
