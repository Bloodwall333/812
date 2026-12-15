#!/bin/bash
set -eu
mkdir -p android-captures
# Preserve the original exit status and collect evidence even if the app disappears
# after the initial successful launch. No retries or skipped assertions.
trap 'status=$?; if [ "$status" -ne 0 ]; then
  adb logcat -b crash -d > android-captures/crash.txt 2>&1 || true
  adb shell dumpsys activity exit-info app.oitodoze.app812 > android-captures/exit-info.txt 2>&1 || true
  adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" > android-captures/foreground.txt || true
  adb exec-out screencap -p > android-captures/encerramento.png || true
fi; exit "$status"' EXIT
adb install "$RUNNER_TEMP/official-51.apk"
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
def adb(*args):
    return sp.check_output(["adb","shell",*args],timeout=30)
from pathlib import Path
captures=Path('android-captures')
captures.mkdir(exist_ok=True)
def capture(name):
    data=sp.check_output(['adb','exec-out','screencap','-p'],timeout=30)
    if not data.startswith(bytes.fromhex('89504e470d0a1a0a')):
        raise RuntimeError('Captura Android inválida')
    (captures/(name+'.png')).write_bytes(data)
def find(label,tap=False):
    deadline=time.monotonic()+60
    while time.monotonic()<deadline:
        time.sleep(2)
        foreground=adb("dumpsys","activity","activities").decode(errors="replace")
        if not re.search(r'(?:mResumedActivity|topResumedActivity).*app\.oitodoze\.app812/\.MainActivity',foreground):
            capture("falha")
            raise AssertionError("Aplicativo saiu do primeiro plano ao buscar: "+label)
        if not adb("pidof","app.oitodoze.app812").strip():
            capture("falha")
            raise AssertionError("Processo do aplicativo encerrou ao buscar: "+label)
        adb("rm","-f","/sdcard/intelligence.xml")
        adb("uiautomator","dump","/sdcard/intelligence.xml")
        try:
            root=ET.fromstring(adb("cat","/sdcard/intelligence.xml"))
        except (ET.ParseError,sp.CalledProcessError):
            continue
        for node in root.iter("node"):
            if label in (node.get("text",""),node.get("content-desc","")):
                if label=='Mostrar Intelligence': capture('inicio')
                if tap:
                    x,y,r,b=map(int,re.findall(r'\d+',node.get("bounds")))
                    adb("input","tap",str((x+r)//2),str((y+b)//2))
                print("Android OK",label,flush=True)
                return
    capture("falha")
    if 'root' in locals():
        print("Rótulos da tela do emulador:",[(n.get("text"),n.get("content-desc")) for n in root.iter("node") if n.get("text") or n.get("content-desc")][:35])
    raise AssertionError(label)
capture("abertura")
find("Mostrar Intelligence",True)
find("Abrir Intelligence",True)
find("Exportar PDF")
find("Catálogo")
capture("intelligence")
adb("input","keyevent","4")
find("Cinema",True)
find("Ver detalhes")
capture("cinema")
find("Minha lista",True)
capture("lista")
find("YouTube",True)
time.sleep(5)
capture("youtube")
PY
