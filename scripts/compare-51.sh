#!/usr/bin/env bash
set -euo pipefail
bt="$1"
candidate="$2"
previous="$RUNNER_TEMP/official-51.apk"
curl --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --retry 3 --max-time 180 https://github.com/Bloodwall333/812/releases/download/v1.0.51/Misanthropy-v1.0.51.apk -o "$previous"
cert(){
  "$bt/apksigner" verify --print-certs "$1" | sed -nE 's/^(V[0-9]+([.][0-9]+)? )?Signer( #[0-9]+)?: certificate SHA-256 digest: ([0-9a-f]{64})$/\4/p' | sort -u
}
old=$(cert "$previous")
new=$(cert "$candidate")
test -n "$old" && test "$old" = "$SIGNING_CERT_SHA256" && test "$old" = "$new" || { echo '::error::O certificado não corresponde ao APK oficial da 1.0.51.'; exit 1; }
"$bt/aapt2" dump badging "$previous" > "$RUNNER_TEMP/official-51-manifest"
grep -q "package: name='app.oitodoze.app812' versionCode='51' versionName='1.0.51'" "$RUNNER_TEMP/official-51-manifest"
echo "Certificado idêntico ao APK 1.0.51 e ao certificado fixado."
