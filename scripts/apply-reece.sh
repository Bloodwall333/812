#!/usr/bin/env bash
set -euo pipefail
ROOT="\${1:?usage: apply-reece.sh <square-source-dir>}"
ROOT="$(cd "$ROOT" && pwd)"
BRANDING_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOGO="$BRANDING_ROOT/reece-logo.png"
for required in "$ROOT/app/src/main/res/values/strings.xml" "$ROOT/app/src/main/java/dev/lelonio/square/ui/settings/SettingsScreen.kt" "$ROOT/app/src/main/java/dev/lelonio/square/update/Updater.kt" "$LOGO"; do
  test -s "$required" || { echo "::error::Required input missing: $required"; exit 1; }
done
python3 -m pip install --quiet Pillow
file "$LOGO"
python3 - "$ROOT" "$LOGO" <<'PY'
from pathlib import Path
from PIL import Image
import re, sys
root, logo = Path(sys.argv[1]), Path(sys.argv[2])
img = Image.open(logo); img.verify()
img = Image.open(logo).convert("RGBA")
if img.size != (256, 256):
    raise SystemExit(f"Logo must be 256x256; got {img.size}")
string_files = list((root / "app/src/main/res").glob("values*/strings.xml"))
changed = 0
for path in string_files:
    text = path.read_text(encoding="utf-8")
    updated, count = re.subn(r'(<string\\s+name="app_name">).*?(</string>)', r'\\1reece\\2', text, count=1)
    if count > 1:
        raise SystemExit(f"Multiple app_name entries in {path}")
    if count == 1:
        path.write_text(updated, encoding="utf-8"); changed += 1
if changed == 0:
    raise SystemExit("No app_name string found")
settings = root / "app/src/main/java/dev/lelonio/square/ui/settings/SettingsScreen.kt"
text = settings.read_text(encoding="utf-8")
replacements = {
 'private const val GITHUB_USER = "Lelonio"': 'private const val GITHUB_USER = "Bloodwall333"',
 'private const val GITHUB_URL = "https://github.com/Lelonio"': 'private const val GITHUB_URL = "https://github.com/Bloodwall333/812"',
 'private const val KOFI_URL = "https://ko-fi.com/lelonio"': 'private const val KOFI_URL = "https://github.com/Bloodwall333/812"',
 'private const val DISCUSSIONS_URL = "https://github.com/Lelonio/Square/discussions"': 'private const val DISCUSSIONS_URL = "https://github.com/Bloodwall333/812/discussions"',
 'private const val NEW_ISSUE_URL = "https://github.com/Lelonio/Square/issues/new/choose"': 'private const val NEW_ISSUE_URL = "https://github.com/Bloodwall333/812/issues/new"',
}
for old, new in replacements.items():
    count = text.count(old)
    if count != 1: raise SystemExit(f"Expected one settings entry {old!r}; found {count}")
    text = text.replace(old, new)
settings.write_text(text, encoding="utf-8")
updater = root / "app/src/main/java/dev/lelonio/square/update/Updater.kt"
text = updater.read_text(encoding="utf-8")
old = 'const val REPO = "Lelonio/Square"'
if text.count(old) != 1: raise SystemExit(f"Expected one updater repository constant; found {text.count(old)}")
updater.write_text(text.replace(old, 'const val REPO = "Bloodwall333/812"'), encoding="utf-8")
densities = {"mdpi":48, "hdpi":72, "xhdpi":96, "xxhdpi":144, "xxxhdpi":192}
for density, size in densities.items():
    folder = root / "app/src/main/res" / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    icon = img.resize((size, size), Image.Resampling.LANCZOS)
    for name in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"):
        icon.save(folder / name, format="PNG", optimize=True)
PY
mkdir -p "$ROOT/app/src/main/res/mipmap-anydpi-v26"
cat > "$ROOT/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml" <<'XML'
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/black"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
XML
cat > "$ROOT/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml" <<'XML'
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/black"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
XML
if grep -nE 'github\\.com/Lelonio|ko-fi\\.com/lelonio|const val REPO = "Lelonio/Square"' "$ROOT/app/src/main/java/dev/lelonio/square/ui/settings/SettingsScreen.kt" "$ROOT/app/src/main/java/dev/lelonio/square/update/Updater.kt"; then
  echo "::error::Original developer links remain"; exit 1
fi
grep -q '<string name="app_name">reece</string>' "$ROOT/app/src/main/res/values/strings.xml"
echo "REECE_PREFLIGHT_OK"
