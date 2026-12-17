#!/bin/sh
# USB-Installation (update.swu) der Rinkhals-App "20-ace-dryer-card".
# Wird von der Anycubic-Firmware nach dem Entpacken nach /useremain/update_swu ausgefuehrt.
# Zwei Pieptoene: kurz = Installation beginnt, lang = fertig. Drei kurze = Fehler.

APP=20-ace-dryer-card
SRC=/useremain/update_swu/$APP
DST=/useremain/home/rinkhals/apps/$APP
OLD=/useremain/home/rinkhals/apps/90-ace-dryer-card   # Name bis v2.2
LOG=/useremain/home/rinkhals/$APP-install.log

beep() {
    echo 1 > /sys/class/pwm/pwmchip0/pwm0/enable
    usleep $(($1 * 1000))
    echo 0 > /sys/class/pwm/pwmchip0/pwm0/enable
}
fail() {
    echo "FEHLER: $1" >> $LOG
    beep 150; usleep 150000; beep 150; usleep 150000; beep 150
    exit 1
}

beep 100
echo "$(date) Installation $APP" > $LOG

[ -d /useremain/home/rinkhals ] || fail "Rinkhals ist nicht installiert"
[ -f "$SRC/app.sh" ] || fail "$SRC/app.sh fehlt im Paket"

# Laufende alte Version stoppen (entfernt die Karte sauber)
for D in "$OLD" "$DST"; do
    [ -f "$D/app.sh" ] && sh "$D/app.sh" stop >> $LOG 2>&1
done

# Ein-/Aus-Zustand der bisherigen Installation merken
WAS_DISABLED=0
for D in "$OLD" "$DST"; do
    if [ -f "$D/.disabled" ] || [ -f "$D.disabled" ]; then WAS_DISABLED=1; fi
done

mkdir -p /useremain/home/rinkhals/apps
rm -rf "$DST"
cp -r "$SRC" "$DST" || fail "Kopieren nach $DST fehlgeschlagen"
chmod +x "$DST/app.sh" "$DST/install.sh"
rm -rf "$OLD" "$OLD.enabled" "$OLD.disabled"

if [ $WAS_DISABLED = 1 ]; then
    touch "$DST/.disabled"
    echo "App war deaktiviert und bleibt deaktiviert" >> $LOG
else
    touch "$DST/.enabled"
    "$DST/app.sh" start >> $LOG 2>&1
fi

echo "$(date) fertig: $DST" >> $LOG
sync
beep 500
