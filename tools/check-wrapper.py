#!/usr/bin/env python3
"""Conferência estática do SALTO ZERO oficial (sem Java/Android SDK).

Uso: python3 tools/check-wrapper.py [raiz-do-wrapper]
Sai com código 1 se algo essencial estiver faltando/errado.
Não prova compilação nem comportamento no celular — isso é o teste
CI + POCO.
"""
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
errors, warnings = [], []


def read(rel):
    p = root / rel
    if not p.is_file():
        errors.append(f"faltando: {rel}")
        return ""
    return p.read_text(encoding="utf-8", errors="replace")



manifest = read("app/src/main/AndroidManifest.xml")
if manifest:
    try:
        ET.fromstring(manifest)
    except ET.ParseError as e:
        errors.append(f"AndroidManifest.xml inválido: {e}")
    for needle, msg in [
        ("sensorLandscape", "landscape não travado no manifesto"),
        ("android.intent.category.LAUNCHER", "sem LAUNCHER (não abre pela gaveta)"),
        (".MainActivity", "MainActivity não declarada"),
        ("android.permission.INTERNET", "sem INTERNET (sockets LAN não abrem)"),
        ("android.permission.ACCESS_NETWORK_STATE", "sem ACCESS_NETWORK_STATE"),
        ("android.permission.CHANGE_WIFI_MULTICAST_STATE",
         "sem CHANGE_WIFI_MULTICAST_STATE (descoberta UDP pode não receber broadcast)"),
        ("android.permission.VIBRATE", "sem VIBRATE"),
        ('android:usesCleartextTraffic="false"', "cleartext deveria estar desligado"),
        ('android:allowBackup="true"', "allowBackup oficial deveria estar ligado"),
        ('android:enableOnBackInvokedCallback="true"',
         "enableOnBackInvokedCallback deveria estar true (voltar preditivo)"),
        (".DiagnosticFileProvider", "provider de diagnóstico não declarado"),
        ('android:authorities="com.gabriel.saltozero.diagnostics"',
         "authority do provider de diagnóstico errada"),
        ('android:grantUriPermissions="true"',
         "provider de diagnóstico sem grantUriPermissions"),
    ]:
        if needle not in manifest:
            errors.append(msg)
    if "android.permission.ACCESS_WIFI_STATE" in manifest:
        errors.append("ACCESS_WIFI_STATE presente (não é necessário)")
    for storage_perm in ["WRITE_EXTERNAL_STORAGE", "READ_EXTERNAL_STORAGE",
                         "MANAGE_EXTERNAL_STORAGE", "READ_MEDIA_IMAGES"]:
        if storage_perm in manifest:
            errors.append(f"{storage_perm} presente (diagnóstico usa MediaStore/"
                          "pasta do app, sem permissão de armazenamento)")
    provider_block = re.search(r"<provider\b[^>]*>", manifest, re.DOTALL)
    if provider_block and 'android:exported="false"' not in provider_block.group(0):
        errors.append("provider de diagnóstico deveria ser exported=false")

strings = read("app/src/main/res/values/strings.xml")
if strings:
    try:
        ET.fromstring(strings)
    except ET.ParseError as e:
        errors.append(f"strings.xml inválido: {e}")
    if "SALTO ZERO" not in strings or "Privado" in strings:
        errors.append("app_name não é 'SALTO ZERO'")

for rel in [
    "app/src/main/res/values/themes.xml",
    "app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml",
]:
    txt = read(rel)
    if txt:
        try:
            ET.fromstring(txt)
        except ET.ParseError as e:
            errors.append(f"{rel} inválido: {e}")

gradle = read("app/build.gradle")
for needle in [
    'namespace "com.gabriel.saltozero"',
    'applicationId "com.gabriel.saltozero"',
    "gameVersionCode = 22",
    '"0.9.6-beta.4"',
    "ANDROID_KEYSTORE_PATH",
    "signingConfigs.release",
    "useLegacyPackaging = true",
]:
    if needle not in gradle:
        errors.append(f"app/build.gradle sem {needle!r}")
if "0.9.5-beta.1" in gradle or "gameVersionCode = 18" in gradle:
    errors.append("app/build.gradle ainda na versão v0.9.5")
# JS/CSS/JSON deflated: não podem estar na lista noCompress do Gradle.
no_compress = re.search(r"noCompress([^\n]*)", gradle)
if no_compress and re.search(r'"(js|css|json|html)"', no_compress.group(1)):
    errors.append("app/build.gradle com JS/CSS/JSON/HTML em noCompress "
                  "(devem ir deflated)")
if no_compress and not all(f'"{ext}"' in no_compress.group(1)
                           for ext in ["webp", "png", "jpg"]):
    errors.append("app/build.gradle sem webp/png/jpg em noCompress (atlas stored)")
for forbidden in ["SALTO_PRIVADO_KEYSTORE", "saltozero.privado"]:
    if forbidden in gradle:
        errors.append(f"app/build.gradle com {forbidden!r} (herança da versão privada)")

java_rel = "app/src/main/java/com/gabriel/saltozero/MainActivity.java"
java = read(java_rel)
for needle in [
    "package com.gabriel.saltozero;",
    "appassets.androidplatform.net",
    "FLAG_KEEP_SCREEN_ON",
    "setDomStorageEnabled(true)",
    "SaltoZeroAndroid",
    "__saltoZeroBack",
    # API LAN exata
    "public String lanHost(int port, String code)",
    "public String lanJoin(String host, int port, String code)",
    "public String lanSend(String jsonString)",
    "public String lanPoll()",
    "public String lanClose()",
    "public String lanInfo()",
    "public String lanSetRoomInfo(String map, String mode)",
    "public String lanDiscoverStart()",
    "public String lanDiscoverStop()",
    # Mecanismos LAN
    "ServerSocket",
    "setDaemon(true)",
    "MAX_MESSAGE_BYTES",
    "MAX_EVENT_QUEUE",
    "MAX_OUTBOUND_QUEUE",
    # Descoberta automática UDP (anúncio + escuta + validação)
    '"0.9.6-beta.4"',
    "VERSION_CODE = 22",
    # Diagnóstico (privado.3): ponte, validação e destinos seguros
    "public String diagnosticInfo()",
    "public String saveDiagnostic(String filename, String content, String mime)",
    "public String shareDiagnostic(String filename, String content, String mime)",
    "MAX_DIAGNOSTIC_BYTES",
    "isValidDiagnosticFilename",
    "MediaStore.Downloads.EXTERNAL_CONTENT_URI",
    "Intent.ACTION_SEND",
    "Intent.createChooser",
    "FLAG_GRANT_READ_URI_PERMISSION",
    "getCurrentWebViewPackage",
    "getCurrentThermalStatus",
    "isSustainedPerformanceModeSupported",
    "EXTRA_TEMPERATURE",
    "SUPPORTED_ABIS",
    # Refresh: maior taxa na mesma resolução, só como preferência
    "preferredDisplayModeId",
    "getSupportedModes()",
    "getPhysicalWidth()",
    # Cache/MIME/Content-Length dos assets (atlas versionado imutável)
    '"/atlas/"',
    "max-age=31536000, immutable",
    '"Content-Length"',
    '"image/webp"',
    '"image/png"',
    '"application/json"',
    "setOffscreenPreRaster(false)",
    "DatagramSocket",
    "255.255.255.255",
    "DISCOVERY_UDP_PORT",
    "MAX_DISCOVERY_BYTES",
    '"room_found"',
    '"requiresCode"',
    '"salto-zero"',
    "createMulticastLock",
    "has(\"code\")",  # anúncio com código é recusado na descoberta
    "[a-z0-9_-]{1,32}",
    # Erros de conexão distintos e compreensíveis
    '"auth_failed"',
    '"room_full"',
    '"connect_timeout"',
    '"host_unreachable"',
    '"connection_refused"',
    '"host_closed"',
]:
    if needle not in java:
        errors.append(f"MainActivity.java sem {needle!r}")
if "0.9.5-beta.1" in java or "saltozero.privado" in java:
    errors.append("MainActivity.java ainda com identidade/versão antiga")
# Sem camada hardware extra na WebView e sem identificador pessoal no
# diagnóstico (conta/localização/IP/serial/Android ID não entram).
for forbidden in ["LAYER_TYPE_HARDWARE", "setLayerType", "ANDROID_ID",
                  "getSerial", "getDeviceId", "getSubscriberId",
                  "ACCESS_FINE_LOCATION", "getLastKnownLocation",
                  "WRITE_EXTERNAL_STORAGE"]:
    if forbidden in java:
        errors.append(f"MainActivity.java com {forbidden!r} (proibido no wrapper)")
# Cache imutável só pode aparecer junto da regra do atlas versionado.
if java.count("immutable") != 1 or "isVersionedAtlasRequest" not in java:
    errors.append("cache immutable fora da regra /atlas/* versionado")
# O anúncio da sala nunca pode carregar o código (nem o campo, nem o valor).
announce = re.search(
    r"buildRoomAnnouncement\(\) \{(.*?)\n    \}\n", java, re.DOTALL)
if not announce:
    errors.append("MainActivity.java sem buildRoomAnnouncement()")
elif 'put("code"' in announce.group(1) or "roomCode" in announce.group(1):
    errors.append("anúncio UDP da sala vazando o código da sala")
if "ACTION_VIEW" in java:
    errors.append("MainActivity.java com 'ACTION_VIEW' (navegação externa proibida)")
# startActivity só pode abrir o chooser de compartilhamento do diagnóstico.
for line in java.splitlines():
    if "startActivity" in line and "Intent.createChooser" not in line:
        errors.append("MainActivity.java com startActivity fora do chooser "
                      f"de diagnóstico: {line.strip()!r}")
if java.count("{") != java.count("}"):
    errors.append("MainActivity.java: chaves desbalanceadas")
if (root / "app/src/main/java/com/gabriel/saltozero/privado/MainActivity.java").exists():
    errors.append("MainActivity privado ainda presente")

provider = read("app/src/main/java/com/gabriel/saltozero/"
                "DiagnosticFileProvider.java")
for needle in ["extends ContentProvider", "MODE_READ_ONLY",
               "isValidDiagnosticFilename", "getCanonicalFile",
               '"com.gabriel.saltozero.diagnostics"']:
    if needle not in provider:
        errors.append(f"DiagnosticFileProvider.java sem {needle!r}")
for forbidden in ["MODE_WRITE_ONLY", "MODE_READ_WRITE", "ACTION_VIEW"]:
    if forbidden in provider:
        errors.append(f"DiagnosticFileProvider.java com {forbidden!r}")

readme = read("README.md")
for needle in ["com.gabriel.saltozero", "versionCode 22", "0.9.6-beta.4",
               "lanHost", "lanPoll", "lanSetRoomInfo", "lanDiscoverStart",
               "lanDiscoverStop", "diagnosticInfo", "saveDiagnostic",
               "shareDiagnostic", "preferredDisplayModeId"]:
    if needle not in readme:
        errors.append(f"README.md sem {needle!r}")

changelog = read("CHANGELOG.md")
if not changelog.startswith("# Changelog\n\n## v0.9.6-beta.4"):
    errors.append("CHANGELOG.md sem a seção oficial v0.9.6-beta.4 no topo")

copy_game = read("tools/copy-game.sh")
for needle in ["'*.md'", "'tests/'", "'screenshots/'", "'*.apk'", "atlas"]:
    if needle not in copy_game:
        errors.append(f"tools/copy-game.sh sem {needle!r}")
if "--exclude 'atlas" in copy_game or '--exclude "atlas' in copy_game:
    errors.append("tools/copy-game.sh exclui atlas/ (deve permitir)")

index = read("app/src/main/assets/www/index.html")
if "SALTO-ZERO-WRAPPER-PLACEHOLDER" in index:
    warnings.append("assets/www ainda é o PLACEHOLDER (jogo não copiado)")
if "0.9.6-beta.4" not in index:
    errors.append("assets/www/index.html sem a versão 0.9.6-beta.4 "
                  "(jogo ainda não atualizado/copiado)")
if re.search(r'(src|href)=["\']https?://', index):
    errors.append("index.html com recurso externo (CDN)")

# Nenhum segredo óbvio nos arquivos do wrapper oficial.
for p in root.rglob("*"):
    if p.is_file() and p.suffix in {".yml", ".gradle", ".java", ".md", ".sh", ".py", ".xml"}:
        t = p.read_text(encoding="utf-8", errors="replace")
        if p.name == "check-wrapper.py":
            continue
        if re.search(r"(ghp_|github_pat_|-----BEGIN [A-Z ]*PRIVATE KEY-----)", t):
            errors.append(f"possível segredo em {p.relative_to(root)}")

for w in warnings:
    print("AVISO:", w)
for e in errors:
    print("ERRO:", e)
print(f"{'FALHOU' if errors else 'OK'}: {len(errors)} erro(s), {len(warnings)} aviso(s) em {root}")
sys.exit(1 if errors else 0)
