#!/bin/bash
set -eu
adb shell getprop ro.product.cpu.abilist
if ! adb install "$1"; then
  echo "Probe Java startup without ARM libraries on x86 only"
  bt=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
  cp "$1" probe.apk
  zip -qd probe.apk "lib/arm64-v8a/*"
  keytool -genkeypair -keystore /tmp/probe.jks -storepass android -keypass android -alias probe -dname CN=Probe -keyalg RSA -validity 1
  "$bt/apksigner" sign --ks /tmp/probe.jks --ks-pass pass:android probe.apk
  adb install probe.apk
fi
adb logcat -c
adb shell am start -W -n app.oitodoze.app812/.MainActivity
sleep 14
adb logcat -b crash -d | tail -100
adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | head
adb shell pidof app.oitodoze.app812
