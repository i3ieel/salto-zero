# SALTO ZERO — wrapper Android (WebView mínimo)

Transforma o jogo HTML5 Canvas/JS puro (offline, sem CDN) em APK Android
instalável: landscape travado, imersivo (sem barras), tela acesa, save em
`localStorage` e sem nenhuma dependência (sem npm, Expo, Capacitor ou
Firebase). A v0.9.6-beta.4 (versionCode 22) pede só 4 permissões:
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
- Diagnóstico opcional: `diagnosticInfo/saveDiagnostic/shareDiagnostic`
  (só sob chamada do jogo, sem dados pessoais, sem envio automático;
  provider próprio não exportado para compartilhar o arquivo).
- Refresh: pede maior taxa na mesma resolução física como preferência
  ao sistema (`preferredDisplayModeId`), sem forçar.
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

v0.9.6-beta.1 (versionCode 19): código aprovado na privado.8 promovido ao oficial — preload/WebGL, animação/auras, menu limpo, loading %/Cancelar, pedestais, destroços, armadilhas/barril, plataformas sólidas e diagnóstico simplificado. Publicada em 2026-12-29 após aprovação da privado.8 no POCO: prerelease https://github.com/i3ieel/salto-zero/releases/tag/v0.9.6-beta.1 (commit b51ac22886, build run 52638529867 em 59 s, publish run 52640553130 em 15 s, custo zero; APK 1.181.943 bytes, versionCode 19, mesma assinatura da v0.9.5, SHA-256 8da970ccd46f7d366b98964c5430a3b50c379dc38c5cf1cf6dea8b384b8eca75). Galeria v13 + catálogo 0.9.6-beta.1 BETA na i3-Store (servidor v59/D1, dois endereços, deploy 29,1 s) e notificação única (pushed 2, failed 0). Detalhes no documento SALTO-ZERO-v0.9.6-beta.1.md do objetivo.

Histórico: v0.9.4-beta.1: LAN suave (snapshot 30/24/20/s, interpolação,
previsão+reconciliação) com equipes ALIADO/OPONENTE escolhidas pelo
anfitrião sem fogo amigo, personalização filtrada por gênero com
loadouts separados, mapas legíveis nos 8 cenários e zoom de câmera
contínuo por pinça de dois dedos (920–1920, suave com inércia leve,
indicador discreto, preferência salva, presets sincronizados, zoom só
local). Publicada em 2026-12-28/29 após prévias aprovadas, pinça
pedida antes de compilar e liberação de Gabriel: prerelease
https://github.com/i3ieel/salto-zero/releases/tag/v0.9.4-beta.1
(commit ea8c9f6b17, build run 52428565439 em 68 s, publish run
52428783171, custo zero; APK 1.065.989 bytes, versionCode 17, mesma
assinatura da v0.9.3). Galeria v11 + catálogo 0.9.4-beta.1 BETA na
i3-Store (servidor v57/D1, dois endereços) e push único sem duplicar.
Detalhes no documento `SALTO-ZERO-v0.9.4-beta.1.md` do objetivo.
Teste no POCO (pinça real) e LAN com dois celulares reais pendentes.

Histórico: v0.9.3-beta.1: LAN corrigido (sala selecionada/IP, código/teclado sem
quebrar layout, sala não some), caixas/coberturas removidas, 10
personalizações femininas novas, 24 armadilhas (3 por mapa, 9 tipos,
aviso antes de ativar, bots desviam, LAN sincronizado), tutorial em
duas partes (Como jogar 11 seções + overlay na pausa com 15 passos) e
tutorial com a partida totalmente parada (solo/campanha congelam; LAN
com pausa compartilhada). Publicada em 2026-12-28/29 após prévias
aprovadas e liberação de Gabriel ("Ótimo, pode fazer a versão
então"): prerelease
https://github.com/i3ieel/salto-zero/releases/tag/v0.9.3-beta.1
(commit f1c18d2c45, build run 52415811171 em 82 s, publish run
52416134265, custo zero; APK 1.042.173 bytes, versionCode 16, mesma
assinatura da v0.9.2). Galeria v10 + catálogo 0.9.3-beta.1 BETA na
i3-Store (servidor v56/D1, dois endereços) e push único sem duplicar.
Detalhes no documento `SALTO-ZERO-v0.9.3-beta.1.md` do objetivo.
Teste no POCO e LAN com dois celulares reais ainda pendentes.

Histórico: v0.9.2-beta.1 publicada em 2026-12-28 (prerelease
https://github.com/i3ieel/salto-zero/releases/tag/v0.9.2-beta.1,
commit d529c5dd7b, build run 52402505032 em 60 s, publish run
52402744832, APK 1.017.725 bytes, versionCode 15, mesma assinatura da
v0.9.1; galeria v9, servidor v55/D1, push único aceito para 2
aparelhos).

## Assinatura

Chave própria do jogo (PKCS12), só nos secrets do repositório, mesmos
4 nomes dos outros apps: `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
Nunca commitar keystore/senha, nunca reutilizar a chave de outro app.
Registrar o SHA-1/SHA-256 público aqui depois da primeira compilação.
Atenção: secrets são a única cópia (mesma pendência dos outros apps) —
decisão de cópia de segurança é do Gabriel.
