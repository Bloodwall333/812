#!/bin/bash
set -eu
adb install "$1"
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
adb shell uiautomator dump /sdcard/deck.xml >/dev/null
adb exec-out cat /sdcard/deck.xml > deck.xml
python3 - <<'PY'
import re,subprocess,xml.etree.ElementTree as ET,time
def tap(x,y):
    subprocess.run(['adb','shell','input','tap',str(int(x)),str(int(y))],check=True)
nodes=list(ET.parse('deck.xml').iter('node'))
def bounds(node):
    return list(map(int,re.findall(r'\d+',node.get('bounds',''))))
button=next((node for node in nodes if 'Mostrar Vídeos' in (node.get('content-desc','')+node.get('text',''))),None)
if button is not None:
    x,y,r,b=bounds(button)
    tap((x+r)/2,(y+b)/2)
else:
    # Default emulator density and the pill row centre, 54dp above the bottom inset.
    wm=subprocess.check_output(['adb','shell','wm','size']).decode()
    w,h=map(int,re.findall(r'(\d+)x(\d+)',wm)[-1])
    dp=int(re.findall(r'\d+',subprocess.check_output(['adb','shell','wm','density']).decode())[-1])/160
    tap(w/2+40*dp,h-100*dp)
time.sleep(1)
w,h=map(int,re.findall(r'(\d+)x(\d+)',subprocess.check_output(['adb','shell','wm','size']).decode())[-1])
tap(w*.63,h*.56)
PY
sleep 7
adb logcat -b crash -d | tail -70
adb shell dumpsys activity activities | grep -E '(mResumedActivity|topResumedActivity).*VideoActivity'
