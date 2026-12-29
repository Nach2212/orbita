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
adb shell am start -W -n "$P/cl.nacho.orbita.poc.MainActivity" > /dev/null; sleep 5; adb shell am force-stop "$P"
V="/data/media/0/Android/data/$P/files/orbita_fase0"
U=$(adb shell stat -c %u "$D" | tr -d '\r')
adb shell "mkdir -p $D/no_backup $D/shared_prefs
echo ficha-de-mentira > $D/no_backup/marca_ficha.txt
echo '<map><string name=\"m\">sigue</string></map>' > $D/shared_prefs/marca.xml
printf 'aviso-1\naviso-2\n' > $D/files/enviados.txt
mkdir -p $V
printf '{\"huella\":\"aviso-1\",\"cuenta\":\"bice\"}\n{\"huella\":\"aviso-2\",\"cuenta\":\"bice\"}\n{\"huella\":\"aviso-3\",\"cuenta\":\"mercado_pago\"}\n' > $V/notificaciones_banco.jsonl
chown -R $U:$U $D/no_backup $D/shared_prefs $D/files
chown $U:ext_data_rw $V $V/notificaciones_banco.jsonl
restorecon -R $D"
echo "Antes: $(adb shell wc -l "$V/notificaciones_banco.jsonl")"
adb logcat -c
adb install -r "$B"
adb shell am start -W -n "$ACT" > /dev/null; sleep 12
adb shell am start -W -n "$P/cl.nacho.orbita.poc.MainActivity" > /dev/null; sleep 6
falla=0
ver() { if eval "$2"; then echo "::notice::Bien: $1"; else echo "::error::Falla: $1"; falla=1; fi; }
ver "la ficha guardada sigue" '[ "$(adb shell cat $D/no_backup/marca_ficha.txt | tr -d "\r")" = ficha-de-mentira ]'
ver "los ajustes guardados siguen" 'adb shell cat $D/shared_prefs/marca.xml | grep -q sigue'
ver "los 3 avisos del banco pasaron a la carpeta privada, en orden" '[ "$(adb shell cat $D/no_backup/notificaciones_banco.jsonl | grep -o "aviso-[0-9]" | tr "\n" " ")" = "aviso-1 aviso-2 aviso-3 " ]'
ver "la carpeta visible quedó sin avisos del banco" '! adb shell ls $V | grep -q notificaciones_banco'
ver "lo ya enviado sigue marcado como enviado" '[ "$(adb shell cat $D/files/enviados.txt | tr -d "\r" | tr "\n" " ")" = "aviso-1 aviso-2 " ]'
ver "el permiso de avisos sigue" 'adb shell dumpsys package $P | grep "POST_NOTIFICATIONS: granted=true" > /dev/null'
ver "la app nueva abre y queda abierta" '[ -n "$(adb shell pidof $P)" ]'
ver "sin caídas" '! adb logcat -d -b crash | grep -q "$P"'
echo "::notice::Versión puesta: $(adb shell dumpsys package "$P" | grep -m1 versionName | tr -d ' \r')"
adb logcat -d -b crash | tail -40
exit $falla
