#!/usr/bin/env bash
# En un emulador: instala la anterior, deja datos de mentira, pone la nueva encima y revisa que sigan ahí y que la app abra.
set -euo pipefail
A="$1"; B="$2"; P="${PAQUETE:-cl.nacho.orbita.app}"
ACT="$P/cl.nacho.orbita.poc.red.OrbitaActivity"; D="/data/data/$P"
adb root > /dev/null; sleep 3; adb wait-for-device
adb install "$A"
adb shell pm grant "$P" android.permission.POST_NOTIFICATIONS
adb shell am start -W -n "$ACT" > /dev/null; sleep 8
adb shell am force-stop "$P"
U=$(adb shell stat -c %u "$D" | tr -d '\r')
adb shell "mkdir -p $D/no_backup $D/shared_prefs
echo ficha-de-mentira > $D/no_backup/marca_ficha.txt
echo '<map><string name=\"m\">sigue</string></map>' > $D/shared_prefs/marca.xml
chown -R $U:$U $D/no_backup $D/shared_prefs"
adb logcat -c
adb install -r "$B"
adb shell am start -W -n "$ACT" > /dev/null; sleep 12
falla=0
ver() { if eval "$2"; then echo "::notice::Bien: $1"; else echo "::error::Falla: $1"; falla=1; fi; }
ver "la ficha guardada sigue" '[ "$(adb shell cat $D/no_backup/marca_ficha.txt | tr -d "\r")" = ficha-de-mentira ]'
ver "los ajustes guardados siguen" 'adb shell cat $D/shared_prefs/marca.xml | grep -q sigue'
ver "el permiso de avisos sigue" 'adb shell dumpsys package $P | grep "POST_NOTIFICATIONS: granted=true" > /dev/null'
ver "la app nueva abre y queda abierta" '[ -n "$(adb shell pidof $P)" ]'
ver "sin caídas" '! adb logcat -d -b crash | grep -q "$P"'
echo "::notice::Versión puesta: $(adb shell dumpsys package "$P" | grep -m1 versionName | tr -d ' \r')"
adb logcat -d -b crash | tail -40
exit $falla
