#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
base="$PWD"
dest="$base/android/square-dist"
rev=bf6a0b72823a19c9666dd29ecd8340cbaf4823c2
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q
git fetch -q --depth 1 https://github.com/Lelonio/Square.git "$rev"
git checkout -q --detach "$rev"
python3 "$base/scripts/square.py"
# Only use the two JNI libraries signed by the same certificate pinned in Square's release workflow.
curl -fLsS --retry 3 https://github.com/Lelonio/Square/releases/download/v2.13.0/square-2.13.0-arm64-v8a.apk -o upstream.apk
bt=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
"$bt/apksigner" verify --print-certs upstream.apk | tee certificate
grep -Eq '^((V[23] )?Signer)( #1)?:? certificate SHA-256 digest: 9f3469d5049fa93e6b63effd1ad10a1913c9a65b0f7c9a5f2f770cd8ea27cf0c$' certificate
mkdir -p app/src/main/jniLibs/arm64-v8a
unzip -jo upstream.apk lib/arm64-v8a/libsquarecore.so lib/arm64-v8a/libspotstretch.so -d app/src/main/jniLibs/arm64-v8a
cp LICENSE app/src/main/assets/Square-GPL-3.txt
bash gradlew --no-daemon --max-workers=2 --no-configuration-cache -Pkotlin.compiler.execution.strategy=in-process :app:assembleRelease :innertube:assembleRelease
mkdir -p "$dest"
cp deps.gradle app/build/outputs/aar/app-release.aar innertube/build/outputs/aar/innertube-release.aar "$dest/"
