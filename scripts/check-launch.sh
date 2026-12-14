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

# Check the native Cinema UI with both networks disabled on the disposable emulator.
adb shell cmd connectivity airplane-mode enable
python3 - <<'PY'
import subprocess as sp,time,re,xml.etree.ElementTree as ET
def adb(*args):
    return sp.check_output(["adb","shell",*args],timeout=25)
def find(label,tap=False):
    for _ in range(4):
        time.sleep(2)
        adb("uiautomator","dump","/sdcard/cinema.xml")
        root=ET.fromstring(adb("cat","/sdcard/cinema.xml"))
        for node in root.iter("node"):
            if label in (node.get("text","")+node.get("content-desc","")):
                if tap:
                    x,y,r,b=map(int,re.findall(r'\d+',node.get("bounds")))
                    adb("input","tap",str((x+r)//2),str((y+b)//2))
                print("Cinema OK",label)
                return
    raise AssertionError((label,[n.get("text") for n in root.iter("node") if n.get("text")][:20]))
find("Cinema",True)
time.sleep(11)
find("Buscar filmes e séries",True)
adb("input","text","Matrix")
adb("input","keyevent","66")
time.sleep(11)
find("Matrix")
find("Atualizar")
find("Ver trailers")
PY
adb shell cmd connectivity airplane-mode disable
