# Fork-Installer unter Windows bauen (OP#3634)

Der Fork installiert sich als **Browser Use ADA** neben der Original-App:

| | Original | Fork |
|---|---|---|
| Installationsordner | `%LOCALAPPDATA%\browser_use_desktop` | `%LOCALAPPDATA%\browser_use_ada` |
| userData | `%APPDATA%\Browser Use` | `%APPDATA%\Browser Use ADA` |
| Setup | `Browser-Use-Setup.exe` | `Browser-Use-ADA-Setup.exe` |
| Auto-Update | upstream-Releases | aus (`AGB_ENABLE_UPDATES=1` schaltet es ein) |

## node_modules synchron halten (Stand 05.12.2026, OP#3634 Punkt 6)

`npm install` ohne Paketangaben sperrt der Claude-Code-Hook `npm-age-guard` im Strict-Modus. Deshalb die Versionen
aus der upstream-`yarn.lock` explizit installieren (jede prüft der Hook, transitive prüft `min-release-age` in
`~/.npmrc`), mit `--no-save --legacy-peer-deps`. npm schreibt dabei die `yarn.lock` um: danach
`git checkout -- yarn.lock`.

npm 12 führt Install-Skripte von Dependencies nicht aus. Das erledigt `scripts/windows-dev-setup.sh` (aus `app/`, `--check` nur prüfen). Von Hand wären das:

```sh
# Electron-Binary aus dem Cache (electron/install.js läuft nicht)
zip=$(ls "$LOCALAPPDATA"/electron/Cache/*/electron-v<version>-win32-x64.zip | head -1)
mkdir -p node_modules/electron/dist
/c/Windows/System32/tar.exe -xf "$(cygpath -w "$zip")" -C "$(cygpath -w node_modules/electron/dist)"
printf 'electron.exe' > node_modules/electron/path.txt
printf '<version>' > node_modules/electron/dist/version

# 7-Zip für Squirrel (install-Skript von electron-winstaller)
cp node_modules/electron-winstaller/vendor/7z-x64.exe node_modules/electron-winstaller/vendor/7z.exe
cp node_modules/electron-winstaller/vendor/7z-x64.dll node_modules/electron-winstaller/vendor/7z.dll
```

better-sqlite3 hat danach kein Binary; der Packaging-Rebuild baut es für Electron.

## Build (Node 26, npm 12, ohne Spectre-Libs)

Aus `app/`:

```sh
env -u NoDefaultCurrentDirectoryInExePath   NODE_INSTALLER=npm   AGB_SKIP_REBUILD=node-pty   AGB_UNZIP_WITH_SYSTEM_TAR=1   node_modules/.bin/electron-forge make --platform win32 < <(tail -f /dev/null)
```

Ergebnis: `out/make/squirrel.windows/x64/Browser-Use-ADA-Setup.exe` (unsigniert, SmartScreen-Warnung beim ersten Start).
Ein erneutes Setup aktualisiert die installierte App, userData bleibt.

| Variable | Grund |
|---|---|
| `NODE_INSTALLER=npm` | `yarn.lock` liegt im Repo, Forge würde sonst yarn (corepack) aufrufen |
| `AGB_SKIP_REBUILD=node-pty` | node-pty bringt N-API-Prebuilds mit, der Rebuild scheitert ohne MSVC-Spectre-Libs (MSB8040) |
| `AGB_UNZIP_WITH_SYSTEM_TAR=1` | `extract-zip` beendet unter Node 26 still den Prozess beim Entpacken von Electron |
| `AGB_PIN_PROD_DEPS_TO_LOCAL=1` | nur nötig, wenn `node_modules` hinter `package.json` liegt: `packageAfterPrune` installiert sonst Ranges neu, die jünger als die 7-Tage-Sperre sein können |
| `env -u NoDefaultCurrentDirectoryInExePath` | node-gyp-Skripte rufen `.bat` aus dem aktuellen Ordner auf |
| `< <(tail -f /dev/null)` | Forge bricht mit geschlossenem stdin sofort ab |
