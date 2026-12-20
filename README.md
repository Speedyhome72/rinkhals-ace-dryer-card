# ACE dryer card for Fluidd and Mainsail

A dashboard card for Anycubic printers running [Rinkhals](https://github.com/rinkhals-community/Rinkhals). It shows the state of the ACE filament dryer and starts or stops drying from Fluidd and Mainsail.

> **Deutsch:** Eine Karte für Fluidd und Mainsail, die Feuchte, Temperatur, Restzeit und die vier Fächer des ACE anzeigt und das Trocknen startet und stoppt. Die Beschriftungen der Karte sind auf Deutsch.

![The card in Fluidd while drying](images/fluidd-drying.png)

*The card in Fluidd while drying (example values)*

This is a community add-on. It is not part of Rinkhals and not affiliated with Anycubic. The labels on the card are currently in German.

## What it does

- Shows humidity, temperature, target temperature and remaining time for each ACE unit
- Shows the gates with color and material
- Starts and stops drying, with presets for PLA, PETG, TPU and ABS
- Temperature (35–55 °C) and duration (0.5–24 h) can be changed before starting
- Can be moved to another place on the dashboard; the position is stored in the Moonraker database and applies to all devices
- Works behind an HTTPS reverse proxy

Rinkhals has its own dryer control since [#275](https://github.com/rinkhals-community/Rinkhals/pull/275): each ACE appears as a heater (`mmu0`, ...). The card works alongside it and adds humidity, remaining time, presets with a duration, and the gates in one place.

## Screenshots

**Fluidd, dryer off**

![The card in Fluidd with the dryer off](images/fluidd.png)

**Mainsail**

![The card in Mainsail](images/mainsail.png)

**Menu for moving the card**

![Menu with buttons to move the card up or down and a list of positions](images/position-menu.png)

## Tested on

- Kobra S1 Max with one ACE 2 Pro, Rinkhals `20261214_01_test`, Fluidd and Mainsail

Other printers and ACE models are untested.

## Install

You need Rinkhals on the printer. Do not install while a print is running.

### Over SSH

1. Copy the folder `20-ace-dryer-card` to the printer, for example into the config folder.
2. Run on the printer:

   ```sh
   sh /useremain/home/rinkhals/printer_data/config/20-ace-dryer-card/install.sh
   ```

3. Reload Fluidd or Mainsail with Ctrl+F5.

### By USB stick (Kobra S1 / S1 Max)

Tested on a Kobra S1 Max with v2.6.

1. Download the ZIP from the [releases page](../../releases) and unzip it.
2. Copy `update.swu` into a folder named `aGVscF9zb3Nf` on a FAT32 USB stick.
3. Plug the stick into the printer. One short beep means the installation started, one long beep means it is done, three short beeps mean an error.
4. Remove the stick and reload Fluidd or Mainsail with Ctrl+F5.

## Turn off or remove

Turn the app off on the printer's touch screen under Rinkhals → Apps. To remove it completely:

```sh
sh /useremain/home/rinkhals/apps/20-ace-dryer-card/app.sh stop
rm -rf /useremain/home/rinkhals/apps/20-ace-dryer-card
```

## How it works

- On start, the app makes a copy of the web interface's `index.html` with one extra `<script>` line and places it over the original with `mount --bind`. The original file on disk is not changed.
- `ace-panel.js` adds the card to the dashboard, and `ace-dryer.html` is the content of the card. Both are copied into the Fluidd and Mainsail web folders while the app is running.
- The card reads `mmu_machine` and `mmu` from Moonraker and uses `/server/filament_hub/start_drying` and `/server/filament_hub/stop_drying`.
- If Moonraker asks for a login, the card uses the Fluidd login stored in the browser and sends it only to the same server.
- The folder name starts with `20-` so that the app starts before Mainsail (25) and Fluidd (26).
- If something goes wrong, see `/tmp/rinkhals/ace-dryer-card.log` on the printer.

## Limitations

- The card depends on the page structure of Fluidd and Mainsail, so an update of either can break it.
- Stop the app before you update only Fluidd or only Mainsail.

## Build the USB package

Python 3 is enough, no extra packages are needed:

```sh
python swu/build-swu.py KS1
```

This creates `swu/20-ace-dryer-card-KS1.swu`. Rename it to `update.swu` for the USB stick. The script also accepts the model codes `KS1M`, `K3`, `K3M`, `K3V2` and `K2P`, but packages for those are untested.

## License

[MIT](LICENSE)
