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
    if count:
        path.write_text(text, encoding="utf-8")
settings = root / "app/src/main/java/dev/lelonio/square/ui/settings/SettingsScreen.kt"
text = settings.read_text(encoding="utf-8")
text = text.replace('private const val GITHUB_USER = "Lelonio"', 'private const val GITHUB_USER = "Bloodwall333"')
text = text.replace('private const val GITHUB_URL = "https://github.com/Lelonio"', 'private const val GITHUB_URL = "https://github.com/Bloodwall333/812"')
text = text.replace('private const val KOFI_URL = "https://ko-fi.com/lelonio"', 'private const val KOFI_URL = "https://github.com/Bloodwall333/812"')
text = text.replace('private const val DISCUSSIONS_URL = "https://github.com/Lelonio/Square/discussions"', 'private const val DISCUSSIONS_URL = "https://github.com/Bloodwall333/812/discussions"')
text = text.replace('private const val NEW_ISSUE_URL = "https://github.com/Lelonio/Square/issues/new/choose"', 'private const val NEW_ISSUE_URL = "https://github.com/Bloodwall333/812/issues/new"')
settings.write_text(text, encoding="utf-8")
updater = root / "app/src/main/java/dev/lelonio/square/update/Updater.kt"
text = updater.read_text(encoding="utf-8").replace('const val REPO = "Lelonio/Square"', 'const val REPO = "Bloodwall333/812"')
updater.write_text(text, encoding="utf-8")
PY
# Adaptive launcher icon, using the supplied reece mark as a native vector.
cat > "$ROOT/app/src/main/res/drawable/reece_launcher_foreground.xml" <<'XML'
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#FF000000" android:pathData="M0,0h108v108h-108z"/>
    <path android:fillColor="#FFFFFFFF"
        android:pathData="M54,9 C58,9 62,10 66,13 L92,28 C97,31 100,37 100,43 L100,65 C100,71 97,77 92,80 L66,95 C62,98 58,99 54,99 C50,99 46,98 42,95 L16,80 C11,77 8,71 8,65 L8,43 C8,37 11,31 16,28 L42,13 C46,10 50,9 54,9 Z"/>
    <path android:fillColor="#FF000000"
        android:pathData="M29,37 C27,34 29,31 33,32 C43,34 51,43 59,46 C65,49 69,48 75,44 C80,41 85,37 89,38 C92,39 91,42 88,45 C81,51 73,54 67,60 C63,64 63,68 63,80 C63,85 60,88 56,88 C52,88 50,85 50,80 L50,62 C50,58 48,55 44,55 C39,55 38,60 37,65 C36,70 33,73 30,72 C27,71 26,66 26,60 C26,52 25,46 29,37 Z"/>
</vector>
XML
cat > "$ROOT/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml" <<'XML'
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/black"/>
    <foreground android:drawable="@drawable/reece_launcher_foreground"/>
</adaptive-icon>
XML
cat > "$ROOT/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml" <<'XML'
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/black"/>
    <foreground android:drawable="@drawable/reece_launcher_foreground"/>
</adaptive-icon>
XML
echo "Applied reece branding to $ROOT"
