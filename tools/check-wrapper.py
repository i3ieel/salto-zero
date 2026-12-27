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
    if "android.permission.INTERNET" in manifest:
        errors.append("permissão INTERNET presente (jogo é offline)")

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
               "setDomStorageEnabled(true)", "SaltoZeroAndroid"]:
    if needle not in java:
        errors.append(f"MainActivity.java sem {needle!r}")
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

for rel in [
    "app/src/main/assets/www/assets/characters/characters-atlas.png",
    "app/src/main/assets/www/assets/characters/characters-mask.png",
    "app/src/main/assets/www/assets/characters/manifest.json",
]:
    if not (root / rel).is_file():
        errors.append(f"atlas de personagens faltando: {rel}")
for rel in [
    "app/src/main/assets/www/assets/characters/contact-sheet.png",
    "app/src/main/assets/www/assets/characters/build-atlas.py",
    "app/src/main/assets/www/assets/characters/README.md",
]:
    if (root / rel).exists():
        errors.append(f"arquivo de inspeção dentro do APK: {rel}")
if "gameVersionCode = 8" not in gradle or '"0.7.0-beta.1"' not in gradle:
    errors.append("versão do wrapper não é 8 / 0.7.0-beta.1")

index = read("app/src/main/assets/www/index.html")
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
