#!/bin/bash
set -eu
mkdir -p android-captures
# Preserve the original exit status and collect evidence even if the app disappears
# after the initial successful launch. Bound evidence collection; never skip assertions.
trap 'status=$?; if [ "$status" -ne 0 ]; then
  timeout 15s adb logcat -d -s 812Player:I > android-captures/player-native.txt 2>&1 || true
  timeout 15s adb logcat -b crash -d > android-captures/crash.txt 2>&1 || true
  timeout 15s adb shell dumpsys activity exit-info app.oitodoze.app812 > android-captures/exit-info.txt 2>&1 || true
  timeout 15s adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" > android-captures/foreground.txt || true
  timeout 15s adb exec-out screencap -p > android-captures/encerramento.png || true
fi; exit "$status"' EXIT
adb install -r "$1"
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

# Verify the replacement workspace from the real Android launcher.
python3 - <<'PY'
import subprocess as sp,time,re,xml.etree.ElementTree as ET
from pathlib import Path
captures=Path('android-captures'); captures.mkdir(exist_ok=True)
def adb(*args,timeout=15): return sp.check_output(["adb","shell",*args],timeout=timeout)
def capture(name):
    data=sp.check_output(['adb','exec-out','screencap','-p'],timeout=15)
    if not data.startswith(bytes.fromhex('89504e470d0a1a0a')): raise RuntimeError('Captura Android inválida')
    (captures/(name+'.png')).write_bytes(data)
def find(label,tap=False):
    print("Android: verificando",label,flush=True)
    deadline=time.monotonic()+60
    while time.monotonic()<deadline:
        time.sleep(2)
        foreground=adb("dumpsys","activity","activities").decode(errors="replace")
        if not re.search(r'(?:mResumedActivity|topResumedActivity).*app\\.oitodoze\\.app812/\\.MainActivity\\b',foreground):
            raise AssertionError("Aplicativo saiu do primeiro plano: "+label)
        if not adb("pidof","app.oitodoze.app812").strip(): raise AssertionError("Processo encerrou: "+label)
        try:
            adb("uiautomator","dump","--compressed","/sdcard/music.xml",timeout=15)
            root=ET.fromstring(adb("cat","/sdcard/music.xml",timeout=5))
        except (ET.ParseError,sp.CalledProcessError,sp.TimeoutExpired):
            continue
        for node in root.iter("node"):
            values=(node.get("text",""),node.get("content-desc",""),node.get("hint",""))
            if label in values or any(label in v for v in values if label=="Pesquisar músicas"):
                if tap:
                    box=list(map(int,re.findall(r'-?\\d+',node.get("bounds",""))))
                    if len(box)!=4: continue
                    adb("input","tap",str((box[0]+box[2])//2),str((box[1]+box[3])//2))
                    time.sleep(2)
                print("Android OK",label,flush=True); return
    capture("falha")
    raise AssertionError("Elemento não encontrado: "+label)
capture("abertura")
find("Abrir Música",True)
find("Música")
find("Pesquisar músicas")
capture("musica")
print("Android OK: launcher e tela Música carregados.",flush=True)
PY