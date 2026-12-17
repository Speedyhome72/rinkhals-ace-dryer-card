#!/bin/sh
# Installiert/aktualisiert die Rinkhals-App "20-ace-dryer-card".
# Aufruf per SSH:  sh /pfad/zu/20-ace-dryer-card/install.sh
# (z. B. nach Hochladen des Ordners in den Config-Ordner:
#  sh /useremain/home/rinkhals/printer_data/config/20-ace-dryer-card/install.sh)

SRC=$(dirname "$(realpath "$0")")
APPS=/useremain/home/rinkhals/apps
A=$APPS/20-ace-dryer-card
OLD=$APPS/90-ace-dryer-card   # Name bis v2.2

for F in app.json app.sh www/ace-panel.js www/ace-dryer.html; do
    [ -f "$SRC/$F" ] || { echo "FEHLER: $SRC/$F fehlt"; exit 1; }
done

# Alte Version stoppen (entfernt die Karte), dann ersetzen
for D in "$OLD" "$A"; do
    [ -f "$D/app.sh" ] && sh "$D/app.sh" stop
done
rm -rf "$OLD" "$OLD.enabled" "$OLD.disabled"

if [ "$SRC" != "$A" ]; then
    rm -rf "$A"
    mkdir -p "$A"
    cp -r "$SRC/app.json" "$SRC/app.sh" "$SRC/install.sh" "$SRC/www" "$A/"
fi

# Windows-Zeilenenden entfernen, falls die Dateien so hochgeladen wurden
for F in "$A/app.sh" "$A/app.json" "$A/install.sh"; do sed -i 's/\r$//' "$F"; done
chmod +x "$A/app.sh" "$A/install.sh"

rm -f "$A/.disabled" "$A.disabled"
touch "$A/.enabled"
echo "App installiert: $A"

"$A/app.sh" start
tail -n 5 /tmp/rinkhals/ace-dryer-card.log
"$A/app.sh" status
