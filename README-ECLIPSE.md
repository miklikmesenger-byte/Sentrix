# Sentrix 4.4 — Project Eclipse

This Windows x64 stable release uses Electron, React, TypeScript and a Rust static scanner. Sentrix runs without Java.

## Upgrade from 4.3.0

In the installed Windows version, choose **Check for updates → Download update → Install and restart**. The stable app uses the same installation identity, settings, history and quarantine location as 4.3.0. No Dev Mode login is needed. Portable users need to download the new portable build. These builds are unsigned.

## New in 4.4

- Choose **Scan Downloads** or **Scan Minecraft mods** from Overview for an immediate folder scan. A shortcut replaces your selection. Folder scans respect excluded subfolders and files, and report them as skipped. Exclusions use absolute paths.
- Use **Minecraft → Analyze latest.log** for the standard Minecraft Java Edition profile. For other launchers, use **Choose log** for an uncompressed UTF-8 .log or .txt file and **Choose folder** for mods or plugins.
- The analyzer checks the last 2 MiB locally for eight common errors involving dependencies, Java versions, memory, mixins, missing classes, graphics, archives and server ports. It gives the first matching line for each issue and a troubleshooting suggestion. Large logs use relative line numbers. Raw log text stays out of the results and scan history.
- Scan nested ZIP and JAR content in memory. Search for a matched inner filename in the results. A partial result identifies skipped entries or a limit reached. Scanning never launches the files.
- The portable ZIP contains the standalone portable EXE. Extract it before running. For in-app updates use the stable installer.

## Available
Unrestricted file picker, recursive folder scan, SHA-256 full-file hash, basic file signatures and suspicious-string indicators, saved history, quarantine/restore, basic machine health, cyan/violet/green themes.

## Not yet migrated
Full Minecraft Toolbox, Skin Studio, archive extraction, network monitoring, live CPU/GPU charts. Detection is **not** a reliable antivirus verdict. Unknown does not mean safe.

## Build
Run these commands on Windows in the `eclipse-4.0` branch.

```powershell
cargo build --release --manifest-path scanner/Cargo.toml
cargo test --release --manifest-path scanner/Cargo.toml
npm install
npm test
npm run dist
npm run smoke:desktop
```

GitHub Actions workflow on this branch builds installer and portable EXEs. Earlier versions on main are preserved.

## Developer previews

The `eclipse-dev` branch is separate from stable. Pushing app changes there runs the Windows x64 build and tests, checks the packaged scanner against a Windows executable, and publishes versioned GitHub prereleases with a dedicated `dev.yml`. Workflow-only pushes do not publish. No stable release or latest metadata is replaced.

Choose **Settings → Log into Dev Mode** to enable developer update checks for the current app session. A local password verifier protects the toggle only. It does not authenticate a user to GitHub or restrict public downloads. The installed developer build uses its own app identity and settings. The portable build requires manual downloads. Builds are unsigned.

For an EXE, use **Choose files → Start scan**. Scanned means the check finished. A file with no matching indicators has not been verified safe. The current engine checks four static indicator patterns in ASCII and UTF-16LE across the full file and computes SHA-256. It does not unpack compressed installers. Older saved scans retain their original coverage.

## Static scanner and scan results

- Drop local files and folders into Sentrix, review the selection and select **Start scan**. **Stop scan** keeps completed results on screen and leaves an interrupted session out of history.
- Search a result by name, hash or indicator. Filter findings, archive results or incomplete checks. JSON export includes all filenames, indicators and hashes. Local folders and raw error details are omitted. Review the report before sharing.
- Open **Scan details and SHA-256** to copy the digest or look it up on VirusTotal. The optional lookup opens your browser only after confirmation and sends the digest, never the file.
- On a newly scanned local EXE, DLL or MSI, choose **Check publisher**. Windows checks the scanned file's SHA-256 again and uses Authenticode without launching the file. The trust provider may contact certificate services. Signature trust alone cannot determine safety.
- ZIP, JAR and APK checks support stored and deflated entries and up to two nested archive levels. The scanner recognizes common Fabric, Quilt, Forge, NeoForge and server plugin metadata. Encrypted entries, unsupported formats, deeper archives and read failures produce partial results. The outer file still gets a raw byte scan and SHA-256.
- Limits are 256 MiB for the outer archive, 8 MiB of directory metadata per container and 16 MiB per entry. All levels share limits of 64 containers (including the outer file), 4,096 entries and 96 MiB of expanded data. Each detail list shows up to ten names.
