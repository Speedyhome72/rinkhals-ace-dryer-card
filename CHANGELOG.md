# Changelog

## 2.6
- Fixed: a slot with unknown status (for example the slot currently printing) was shown as empty. Now only slots the ACE reports as empty are shown as empty.

## 2.5
- Fixed: over HTTPS, the service worker of the web interface returned its own start page instead of the card content.

## 2.4
- If Moonraker asks for a login (for example when accessed from outside), the card uses the Fluidd login stored in the browser.

## 2.3
- The app folder is now `20-ace-dryer-card` (was `90-`), so the card is already there on the first page load after boot.

## 2.2
- `index.html` is no longer changed on disk. A modified copy is placed over it with `mount --bind`.

## 2.1
- Self-contained Rinkhals app with a USB package.
- The position of the card can be changed.
