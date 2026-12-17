#!/bin/sh
# Rinkhals-App "20-ace-dryer-card"
# Zeigt die ACE-Trockner-Karte in Fluidd und Mainsail.
# Die index.html der Weboberflaechen wird NICHT veraendert: Beim Start wird eine
# Kopie mit der zusaetzlichen <script>-Zeile in /tmp angelegt und per Bind-Mount
# ueber das Original geblendet. Stopp oder Neustart entfernt sie wieder.
# Die Nummer 20 ist Absicht: Die App muss vor Mainsail (25) und Fluidd (26) starten,
# sonst merkt sich der Browser beim Hochfahren eine Seite ohne Karte.

. /useremain/rinkhals/.current/tools.sh

APP_ROOT=$(dirname "$(realpath "$0")")
WWW=$APP_ROOT/www
FILES="ace-panel.js ace-dryer.html"
TAG='<script src="ace-panel.js" defer></script>'
RUN=/tmp/rinkhals/ace-dryer-card
LOG=/tmp/rinkhals/ace-dryer-card.log
MOUNTS=/proc/mounts

# Web-Ordner von Fluidd und Mainsail: eigene App-Kopien (gewinnen) und mitgelieferte
ui_dirs() {
    CUR=$(realpath /useremain/rinkhals/.current 2>/dev/null)
    for UI in fluidd mainsail; do
        D=$(ls -d /useremain/home/rinkhals/apps/*-$UI/$UI 2>/dev/null | head -n 1)
        [ -f "$D/index.html" ] || D=$(ls -d "$CUR"/home/rinkhals/apps/*-$UI/$UI 2>/dev/null | head -n 1)
        [ -f "$D/index.html" ] && realpath "$D"
    done
}

# Web-Ordner, deren index.html gerade ueberblendet ist (auch aus einer aelteren Rinkhals-Version)
mounted_dirs() {
    sed -n -e 's#^[^ ]* \(/[^ ]*/fluidd\)/index\.html .*#\1#p' \
           -e 's#^[^ ]* \(/[^ ]*/mainsail\)/index\.html .*#\1#p' $MOUNTS
}

is_mounted() {
    grep -qF " $1/index.html " $MOUNTS
}

# Karte aus einem Web-Ordner entfernen, danach ist das Original wieder sichtbar
remove_card() {
    N=0
    while is_mounted "$1" && [ $N -lt 5 ]; do
        umount -l "$1/index.html"
        N=$((N + 1))
    done
    if is_mounted "$1"; then
        echo "$1: FEHLER, Aushaengen fehlgeschlagen"
        return 1
    fi
    # Bis v2.1 stand die Zeile direkt in der index.html: einmalig entfernen
    if grep -qF "$TAG" "$1/index.html"; then
        sed -i "s#$TAG##" "$1/index.html"
        echo "$1: alte Zeile aus index.html entfernt"
    fi
    for F in $FILES; do rm -f "$1/$F"; done
}

add_card() {
    COPY=$RUN/$(basename "$1").html
    rm -f "$COPY"
    sed "s#</head>#$TAG</head>#" "$1/index.html" > "$COPY"
    grep -qF "$TAG" "$COPY" || { echo "$1: FEHLER, </head> nicht gefunden"; return 1; }
    for F in $FILES; do
        cp "$WWW/$F" "$1/$F" || { echo "$1: FEHLER beim Kopieren"; return 1; }
    done
    mount --bind "$COPY" "$1/index.html" || { echo "$1: FEHLER, Bind-Mount fehlgeschlagen"; return 1; }
}

status() {
    for D in $(ui_dirs); do
        if is_mounted "$D" && grep -qF "$TAG" "$D/index.html"; then
            report_status $APP_STATUS_STARTED
            return
        fi
    done
    report_status $APP_STATUS_STOPPED
}

stop() {
    mkdir -p $RUN
    {
        echo "$(date) stop"
        for D in $( { ui_dirs; mounted_dirs; } | sort -u ); do
            remove_card "$D" && echo "$D: entfernt"
        done
    } >> $LOG 2>&1
}

start() {
    stop
    {
        echo "$(date) start"
        RC=1
        for D in $(ui_dirs); do
            is_mounted "$D" && continue
            if add_card "$D"; then
                echo "$D: OK"
                RC=0
            else
                remove_card "$D"
            fi
        done
        [ $RC = 0 ] || echo "FEHLER: Karte wurde nirgends eingebaut"
    } >> $LOG 2>&1
}

case "$1" in
    status) status ;;
    start) start ;;
    stop) stop ;;
    *) echo "Usage: $0 {status|start|stop}" >&2; exit 1 ;;
esac
