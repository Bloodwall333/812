#!/bin/bash
set -eu
adb shell getprop ro.product.cpu.abilist
adb install "$1"
adb logcat -c
adb shell am start -W -n app.oitodoze.app812/.MainActivity
sleep 14
adb logcat -b crash -d | tail -100
adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | head
adb shell pidof app.oitodoze.app812
