#!/bin/bash
set -eu
adb install "$1"
adb shell pm grant app.oitodoze.app812 android.permission.POST_NOTIFICATIONS
for run in 1 2; do
  adb shell am force-stop app.oitodoze.app812
  adb logcat -c
  adb shell am start -W -n app.oitodoze.app812/.MainActivity
  sleep 14
  adb logcat -b crash -d | tail -100
  adb shell pidof app.oitodoze.app812
  adb shell dumpsys activity activities | grep -E '(mResumedActivity|topResumedActivity).*app.oitodoze.app812/.MainActivity'
done

# Exercise the non-exported activity through the launcher on a clean install.
# One swipe to the previous card on the default deck, independent of nav bar insets.
size=$(adb shell wm size | tr -d '\r' | tail -1 | awk '{print $NF}')
w=${size%x*}
h=${size#*x}
adb shell input swipe "$((w*3/4))" "$((h/2))" "$((w/4))" "$((h/2))" 480
sleep 3
adb shell input tap "$((w*63/100))" "$((h/2))"
sleep 8
adb logcat -b crash -d | tail -70
adb shell dumpsys activity activities | grep -E '(mResumedActivity|topResumedActivity)' || true
if ! adb shell dumpsys activity activities | grep -E '(mResumedActivity|topResumedActivity).*VideoActivity'; then
  adb shell uiautomator dump /sdcard/deck.xml || true
  adb exec-out cat /sdcard/deck.xml | grep -oE '(text|content-desc)="[^"]+"' | head -35 || true
  adb logcat -d | grep -E 'Uncaught|ANR in|WebViewFactory|Failed to load module' | tail -15 || true
  exit 1
fi
