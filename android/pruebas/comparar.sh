#!/usr/bin/env bash
# Compara dos APK: mismo paquete, misma firma, versión mayor y qué permisos cambian.  comparar.sh ANTERIOR NUEVA
set -euo pipefail
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
datos() { "$BT/aapt2" dump badging "$1" 2>/dev/null; }
campo() { datos "$1" | sed -n "s/^package:.*[ ]$2='\([^']*\)'.*/\1/p" | head -1; }
firma() { "$BT/apksigner" verify --print-certs "$1" | sed -n 's/.*certificate SHA-256 digest: //p' | sort -u; }
permisos() { datos "$1" | sed -n "s/^uses-permission: name='\([^']*\)'.*/\1/p" | sort -u; }
A="$1"; B="$2"
pa=$(campo "$A" name); pb=$(campo "$B" name)
va=$(campo "$A" versionCode); vb=$(campo "$B" versionCode)
fa=$(firma "$A"); fb=$(firma "$B")
echo "::notice::Paquete $pa y $pb; versión $(campo "$A" versionName) ($va) y $(campo "$B" versionName) ($vb); firma ${fa:0:16} y ${fb:0:16}"
echo "::notice::Permisos que cambian: $(diff <(permisos "$A") <(permisos "$B") | grep '^[<>]' | tr '\n' ' ' || true)"
[ "$pa" = "$pb" ] || { echo "::error::Cambió el paquete"; exit 1; }
[ -n "$fa" ] && [ "$fa" = "$fb" ] || { echo "::error::Cambió la firma: no instalaría encima"; exit 1; }
[ "$vb" -gt "$va" ] || { echo "::error::La versión no sube"; exit 1; }
