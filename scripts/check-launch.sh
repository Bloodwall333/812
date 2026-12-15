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
def adb(*args,timeout=15):
    return sp.check_output(["adb","shell",*args],timeout=timeout)
from pathlib import Path
captures=Path('android-captures')
captures.mkdir(exist_ok=True)
def capture(name):
    data=sp.check_output(['adb','exec-out','screencap','-p'],timeout=15)
    if not data.startswith(bytes.fromhex('89504e470d0a1a0a')):
        raise RuntimeError('Captura Android inválida')
    (captures/(name+'.png')).write_bytes(data)
def find(label,tap=False,activity='MainActivity',prefix=False,enabled=False,node_class=None,adjacent_edit=False):
    print("Android: verificando",label,"em",activity,flush=True)
    deadline=time.monotonic()+60
    root=None
    dump_errors=0
    while time.monotonic()<deadline:
        time.sleep(2)
        try:
            foreground=adb("dumpsys","activity","activities").decode(errors="replace")
        except (sp.TimeoutExpired,sp.CalledProcessError) as error:
            # An absent emulator is an infrastructure failure, never a successful app assertion.
            devices=sp.run(["adb","devices"],capture_output=True,text=True,timeout=5).stdout
            raise AssertionError("Emulador indisponível durante "+label+": "+devices.strip()) from error
        if not re.search(r'(?:mResumedActivity|topResumedActivity).*app\.oitodoze\.app812/\.'+re.escape(activity)+r'\b',foreground):
            capture("falha")
            raise AssertionError("Aplicativo saiu do primeiro plano ao buscar: "+label)
        if not adb("pidof","app.oitodoze.app812").strip():
            capture("falha")
            raise AssertionError("Processo do aplicativo encerrou ao buscar: "+label)
        # A busy WebView can prevent UiAutomator from reaching its idle state.
        # Retry only the snapshot operation within the existing assertion deadline.
        # Kill timed-out dumps on the device as well as on the host.
        remaining=deadline-time.monotonic()
        if remaining<3:
            break
        budget=min(12,max(1,int(remaining)-2))
        try:
            adb("rm","-f","/sdcard/intelligence.xml",timeout=min(3,remaining))
            options=[] if adjacent_edit or node_class else ["--compressed"]
            adb("timeout",str(budget),"uiautomator","dump",*options,"/sdcard/intelligence.xml",timeout=budget+2)
            root=ET.fromstring(adb("cat","/sdcard/intelligence.xml",timeout=3))
        except (ET.ParseError,sp.CalledProcessError,sp.TimeoutExpired) as error:
            dump_errors+=1
            print("Android: coleta XML indisponível ao buscar",label,"—",type(error).__name__,"tentativa",dump_errors,flush=True)
            continue
        if label=="Reproduzindo" and activity=="YouTubePlayerActivity":
            labels=[v.strip() for node in root.iter("node") for v in (node.get("text",""),node.get("content-desc","")) if v]
            reason=next((v for v in labels if v.startswith("Reprodução indisponível (código")),None)
            challenge=any("confirme que você não é um bot" in v.lower() or "confirmar que você não é um bot" in v.lower() for v in labels)
            if challenge and reason in ("Reprodução indisponível (código 101)","Reprodução indisponível (código 150)"):
                # Explicit upstream refusal, plus correct app error handling and visible official fallback.
                # Not a successful playback assertion. Report it distinctly.
                if "Abrir no YouTube" not in labels:
                    raise AssertionError("Bloqueio do YouTube sem alternativa oficial visível")
                capture("player-reproducao-recusada")
                (captures/"player-reproducao-recusada.txt").write_text("\n".join(labels),encoding="utf-8")
                print("Android: reprodução externa BLOQUEADA pelo YouTube; tratamento do erro confirmado.",flush=True)
                return "blocked_external"
            if reason and not challenge:
                capture("player-reproducao-recusada")
                (captures/"player-reproducao-recusada.txt").write_text("\n".join(labels),encoding="utf-8")
                raise AssertionError("Falha de reprodução: "+reason)
        for node in root.iter("node"):
            values=(node.get("text",""),node.get("content-desc",""))
            if ((any(v.startswith(label) for v in values) if prefix else label in values) and (not enabled or node.get("enabled")=="true") and (node_class is None or node.get("class")==node_class)):
                if label=='Mostrar Intelligence': capture('inicio')
                if tap:
                    def bounds(n):
                        coords=list(map(int,re.findall(r'-?\d+',n.get("bounds",""))))
                        if len(coords)!=4 or coords[2]<=coords[0] or coords[3]<=coords[1]:
                            return None
                        return coords
                    target=bounds(node)
                    if not target: continue
                    if adjacent_edit:
                        # Identify the actual editable input immediately left of this submit button,
                        # not a label or the separate search field above it.
                        bx,by,br,bb=target
                        matches=[]
                        for field in root.iter("node"):
                            if field.get("class")!="android.widget.EditText" or field.get("enabled")!="true":continue
                            box=bounds(field)
                            if box and box[2]<=bx+8 and min(box[3],bb)-max(box[1],by)>min(box[3]-box[1],bb-by)/2:
                                matches.append(box)
                        if len(matches)!=1:continue
                        target=matches[0]
                    x,y,r,b=target
                    adb("input","tap",str((x+r)//2),str((y+b)//2))
                print("Android OK",label,flush=True)
                return "confirmed"
    capture("falha")
    if root is not None:
        print("Rótulos da tela do emulador:",[(n.get("text"),n.get("content-desc")) for n in root.iter("node") if n.get("text") or n.get("content-desc")][:35])
    raise AssertionError(f"{label}: não confirmado; falhas de coleta XML={dump_errors}")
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
# Real user interaction with the film detail and trailer; the player must be
# the resumed Activity of the same installed APK (not Chrome or YouTube).
find("Ver detalhes",True)
find("Ver trailer",True)
find("YouTube · Cinema",activity="YouTubePlayerActivity")
capture("player-trailer")
adb("input","keyevent","4")
find("Ver trailer")
adb("input","keyevent","4")
find("Minha lista",True)
capture("lista")
find("YouTube",True)
time.sleep(5)
capture("youtube")
# Open a real catalogue card, then an explicit official YouTube URL through the
# same production router as the trailer. No mock Activity or bypass of the player.
find("Assistir vídeo:",True,prefix=True)
find("YouTube · Cinema",activity="YouTubePlayerActivity")
capture("player-video")
adb("input","keyevent","4")
find("Link do YouTube")
find("Abrir link",True,adjacent_edit=True)
adb("input","text","https://youtu.be/M7lc1UVf-VE")
find("https://youtu.be/M7lc1UVf-VE",node_class="android.widget.EditText")
find("Abrir link",True)
find("YouTube · Cinema",activity="YouTubePlayerActivity")
capture("player-link")
# Exercise the real player. Only a documented refusal accompanied by an actual
# provider login challenge and our official fallback is classified as external.
find("Reproduzir",True,activity="YouTubePlayerActivity",enabled=True)
playback=find("Reproduzindo",activity="YouTubePlayerActivity")
if playback=="confirmed":
    capture("player-reproduzindo")
    (captures/"player-result.txt").write_text("REPRODUCAO_REAL_CONFIRMADA\n",encoding="utf-8")
elif playback=="blocked_external":
    find("Abrir no YouTube",activity="YouTubePlayerActivity")
    (captures/"player-result.txt").write_text("REPRODUCAO_REAL_BLOQUEADA_PELO_YOUTUBE\nTESTE_EM_APARELHO_FISICO_PENDENTE\n",encoding="utf-8")
    print("::warning::YouTube exigiu login no emulador; reprodução real NÃO validada. Abertura e tratamento da recusa foram validados.",flush=True)
else:
    raise AssertionError("Resultado de reprodução desconhecido")
(captures/"player-native.txt").write_bytes(sp.check_output(["adb","logcat","-d","-s","812Player:I"],timeout=15))
adb("input","keyevent","4")
find("Abrir link")
find("https://youtu.be/M7lc1UVf-VE",node_class="android.widget.EditText")
print("Android OK: vídeo, trailer e link mantiveram o aplicativo em primeiro plano; retorno confirmado. Reprodução externa: "+playback,flush=True)
PY
