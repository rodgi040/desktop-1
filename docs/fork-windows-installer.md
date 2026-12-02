# Fork-Installer unter Windows bauen (OP#3634)

Der Fork installiert sich als **Browser Use ADA** neben der Original-App:

| | Original | Fork |
|---|---|---|
| Installationsordner | `%LOCALAPPDATA%\browser_use_desktop` | `%LOCALAPPDATA%\browser_use_ada` |
| userData | `%APPDATA%\Browser Use` | `%APPDATA%\Browser Use ADA` |
| Setup | `Browser-Use-Setup.exe` | `Browser-Use-ADA-Setup.exe` |
| Auto-Update | upstream-Releases | aus (`AGB_ENABLE_UPDATES=1` schaltet es ein) |

## Build (Node 26, npm 12, ohne Spectre-Libs)

Aus `app/`:

```sh
# einmalig: npm 12 führt das install-Skript von electron-winstaller nicht aus
cp node_modules/electron-winstaller/vendor/7z-x64.exe node_modules/electron-winstaller/vendor/7z.exe
cp node_modules/electron-winstaller/vendor/7z-x64.dll node_modules/electron-winstaller/vendor/7z.dll

# package.json pinnt electron 42.11.18, node_modules (getestet) hat 41.2.1.
# Forge liest die Version zwingend aus package.json, daher nur für den Build umsetzen:
cp package.json /tmp/package.json.bak
sed -i 's/"electron": "42.11.18"/"electron": "41.2.1"/' package.json

env -u NoDefaultCurrentDirectoryInExePath \
  NODE_INSTALLER=npm \
  AGB_SKIP_REBUILD=node-pty \
  AGB_UNZIP_WITH_SYSTEM_TAR=1 \
  AGB_PIN_PROD_DEPS_TO_LOCAL=1 \
  node_modules/.bin/electron-forge make --platform win32 < <(tail -f /dev/null)

cp /tmp/package.json.bak package.json
```

Ergebnis: `out/make/squirrel.windows/x64/Browser-Use-ADA-Setup.exe` (unsigniert, SmartScreen-Warnung beim ersten Start).

| Variable | Grund |
|---|---|
| `NODE_INSTALLER=npm` | `yarn.lock` liegt im Repo, Forge würde sonst yarn (corepack) aufrufen |
| `AGB_SKIP_REBUILD=node-pty` | node-pty bringt N-API-Prebuilds mit, der Rebuild scheitert ohne MSVC-Spectre-Libs (MSB8040) |
| `AGB_UNZIP_WITH_SYSTEM_TAR=1` | `extract-zip` beendet unter Node 26 still den Prozess beim Entpacken von Electron |
| `AGB_PIN_PROD_DEPS_TO_LOCAL=1` | `packageAfterPrune` installiert sonst die package.json-Ranges neu, die teils jünger als die 7-Tage-Sperre (`min-release-age`) sind |
| `env -u NoDefaultCurrentDirectoryInExePath` | node-gyp-Skripte rufen `.bat` aus dem aktuellen Ordner auf |
| `< <(tail -f /dev/null)` | Forge bricht mit geschlossenem stdin sofort ab |

Sobald `node_modules` per `npm install` auf den Stand von `package.json` gebracht ist (alle Pins älter als 7 Tage), entfallen der Electron-Tausch und `AGB_PIN_PROD_DEPS_TO_LOCAL`. better-sqlite3 braucht für Electron 42 mindestens 12.11.
