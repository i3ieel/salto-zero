#!/usr/bin/env python3
"""Conferência estática do wrapper SALTO ZERO (sem Java/Android SDK).

Uso: python3 tools/check-wrapper.py [raiz-do-wrapper]
Sai com código 1 se algo essencial estiver faltando/errado.
Não prova compilação nem comportamento no celular — isso é o CI + POCO.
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
        ("android.intent.category.LAUNCHER", "sem LAUNCHER (loja não detecta/abre)"),
        (".MainActivity", "MainActivity não declarada"),
    ]:
        if needle not in manifest:
            errors.append(msg)
    for perm in ["android.permission.INTERNET",
                 "android.permission.ACCESS_NETWORK_STATE",
                 "android.permission.CHANGE_WIFI_MULTICAST_STATE",
                 "android.permission.VIBRATE"]:
        if perm not in manifest:
            errors.append(f"sem {perm} (multiplayer local LAN)")
    if "android.permission.ACCESS_WIFI_STATE" in manifest:
        errors.append("ACCESS_WIFI_STATE presente (não é necessário)")

for rel in [
    "app/src/main/res/values/strings.xml",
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
for needle in ["com.gabriel.saltozero", "versionCode", "versionName",
               "ANDROID_KEYSTORE_PATH", "PKCS12"]:
    if needle not in gradle:
        errors.append(f"app/build.gradle sem {needle!r}")

java = read("app/src/main/java/com/gabriel/saltozero/MainActivity.java")
for needle in ["appassets.androidplatform.net", "FLAG_KEEP_SCREEN_ON",
               "setDomStorageEnabled(true)", "SaltoZeroAndroid",
               "public String lanHost(int port, String code)",
               "public String lanJoin(String host, int port, String code)",
               "public String lanSend(String jsonString)",
               "public String lanPoll()", "public String lanClose()",
               "public String lanInfo()",
               "public String lanSetRoomInfo(String map, String mode)",
               "public String lanDiscoverStart()",
               "public String lanDiscoverStop()", "DatagramSocket",
               '"salto-zero"', '"room_found"', '"requiresCode"'] :
    if needle not in java:
        errors.append(f"MainActivity.java sem {needle!r}")
if 'VERSION_NAME = "0.9.5-beta.1"' not in java:
    errors.append("VERSION_NAME do MainActivity fora de sincronia com build.gradle")
if "enableOnBackInvokedCallback" not in manifest:
    errors.append("manifesto sem enableOnBackInvokedCallback (voltar preditivo)")
for needle in ["__saltoZeroBack", "OnBackInvokedCallback", "exitApp"]:
    if needle not in java:
        errors.append(f"MainActivity.java sem voltar tratado {needle!r}")
if "else finish();" in java:
    errors.append("voltar Android ainda fecha direto (else finish)")
if java.count("{") != java.count("}"):
    errors.append("MainActivity.java: chaves desbalanceadas")

build_yml = read(".github/workflows/build-local.yml")
for name in ["ANDROID_KEYSTORE_BASE64", "ANDROID_KEYSTORE_PASSWORD",
             "ANDROID_KEY_ALIAS", "ANDROID_KEY_PASSWORD",
             "workflow_dispatch", "Salto-Zero.apk", "apksigner"]:
    if name not in build_yml:
        errors.append(f"build-local.yml sem {name!r}")
read(".github/workflows/publish-release.yml")
notify = read(".github/workflows/notify-store.yml")
if "i3ieel/salto-zero" not in notify:
    errors.append("notify-store.yml sem i3ieel/salto-zero")

# v0.8: sem atlas/mascara/manifest - personagens sao rig em codigo.
if (root / "app/src/main/assets/www/assets").exists():
    errors.append("assets antigos dentro do APK (peso morto da v0.7)")
if "gameVersionCode = 18" not in gradle or '"0.9.5-beta.1"' not in gradle:
    errors.append("versão do wrapper não é 18 / 0.9.5-beta.1")

for rel in ["app/src/main/assets/www/campaign-data.js",
            "app/src/main/assets/www/features.js",
            "app/src/main/assets/www/features.css"]:
    read(rel)
index = read("app/src/main/assets/www/index.html")
if index and "0.9.5-beta.1" not in index:
    errors.append("assets/www/index.html sem a versão 0.9.5-beta.1 (copiar o jogo)")
if "SALTO-ZERO-WRAPPER-PLACEHOLDER" in index:
    warnings.append("assets/www ainda é o PLACEHOLDER (jogo não copiado)")
if re.search(r'(src|href)=["\']https?://', index):
    errors.append("index.html com recurso externo (CDN)")

# Nenhum segredo óbvio nos arquivos do wrapper.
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
