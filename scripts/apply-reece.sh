#!/usr/bin/env bash
set -euo pipefail
ROOT="${1:?usage: apply-reece.sh <square-source-dir>}"
ROOT="$(cd "$ROOT" && pwd)"
python3 - "$ROOT" <<'PY'
from pathlib import Path
import re, sys
root = Path(sys.argv[1])
# Keep the original application ID so reece can update an installed Square 2.7.0.
for path in (root / "app/src/main/res").glob("values*/strings.xml"):
    text = path.read_text(encoding="utf-8")
    text, count = re.subn(r'(<string\s+name="app_name">).*?(</string>)', r'\1reece\2', text, count=1)
    if count != 1:
        raise SystemExit(f"Expected app_name exactly once in {path}; found {count}")
    path.write_text(text, encoding="utf-8")
settings = root / "app/src/main/java/dev/lelonio/square/ui/settings/SettingsScreen.kt"
text = settings.read_text(encoding="utf-8")
text = text.replace('private const val GITHUB_USER = "Lelonio"', 'private const val GITHUB_USER = "Bloodwall333"')
text = text.replace('private const val GITHUB_URL = "https://github.com/Lelonio"', 'private const val GITHUB_URL = "https://github.com/Bloodwall333/812"')
text = text.replace('private const val KOFI_URL = "https://ko-fi.com/lelonio"', 'private const val KOFI_URL = "https://github.com/Bloodwall333/812"')
text = text.replace('private const val DISCUSSIONS_URL = "https://github.com/Lelonio/Square/discussions"', 'private const val DISCUSSIONS_URL = "https://github.com/Bloodwall333/812/discussions"')
text = text.replace('private const val NEW_ISSUE_URL = "https://github.com/Lelonio/Square/issues/new/choose"', 'private const val NEW_ISSUE_URL = "https://github.com/Bloodwall333/812/issues/new"')
expected = {
    'private const val GITHUB_USER = "Lelonio"': 'private const val GITHUB_USER = "Bloodwall333"',
    'private const val GITHUB_URL = "https://github.com/Lelonio"': 'private const val GITHUB_URL = "https://github.com/Bloodwall333/812"',
    'private const val KOFI_URL = "https://ko-fi.com/lelonio"': 'private const val KOFI_URL = "https://github.com/Bloodwall333/812"',
    'private const val DISCUSSIONS_URL = "https://github.com/Lelonio/Square/discussions"': 'private const val DISCUSSIONS_URL = "https://github.com/Bloodwall333/812/discussions"',
    'private const val NEW_ISSUE_URL = "https://github.com/Lelonio/Square/issues/new/choose"': 'private const val NEW_ISSUE_URL = "https://github.com/Bloodwall333/812/issues/new"',
}
for old, new in expected.items():
    if text.count(old) != 1:
        raise SystemExit(f"Expected one settings link {old!r}; found {text.count(old)}")
    text = text.replace(old, new)
settings.write_text(text, encoding="utf-8")
updater = root / "app/src/main/java/dev/lelonio/square/update/Updater.kt"
text = updater.read_text(encoding="utf-8").replace('const val REPO = "Lelonio/Square"', 'const val REPO = "Bloodwall333/812"')
updater.write_text(text, encoding="utf-8")
PY
# Use the exact supplied reece mark at every launcher density.
LOGO="$(cd "$(dirname "$0")/.." && pwd)/reece-logo.png"
python3 -m pip install --quiet Pillow
test -s "$LOGO" || { echo "::error::Logo file missing: $LOGO"; exit 1; }
file "$LOGO"
python3 - "$ROOT" "$LOGO" <<'PY'
from pathlib import Path
from PIL import Image
import sys
root, logo = Path(sys.argv[1]), Path(sys.argv[2])
check = Image.open(logo)
check.verify()
source = Image.open(logo).convert("RGBA")
if source.size != (256, 256):
    raise SystemExit(f"Unexpected logo dimensions: {source.size}; expected 256x256")
densities = {"mdpi":48, "hdpi":72, "xhdpi":96, "xxhdpi":144, "xxxhdpi":192}
for density, size in densities.items():
    folder = root / "app/src/main/res" / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    icon = source.resize((size, size), Image.Resampling.LANCZOS)
    for name in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"):
        icon.save(folder / name, format="PNG", optimize=True)
PY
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
echo "Applied reece branding to $ROOT"
