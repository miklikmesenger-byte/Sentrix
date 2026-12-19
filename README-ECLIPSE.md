# Sentrix 4.0 — Project Eclipse

Initial working-source prototype: Electron + React + TypeScript frontend and Rust CLI static scanner. Java is not required.

## Available
Unrestricted file picker, recursive folder scan, SHA-256 full-file hash, basic file signatures and suspicious-string indicators, saved history, quarantine/restore, basic machine health, cyan/violet/green themes.

## Not yet migrated
Full Minecraft Toolbox, Skin Studio, archive extraction, digital signature checking, VirusTotal, network monitoring, live CPU/GPU charts. Detection is **not** a reliable antivirus verdict. Unknown does not mean safe.

## Build
Run in the `eclipse-4.0` branch:

```powershell
cargo build --release --manifest-path scanner/Cargo.toml
npm install
npm run dist
```

GitHub Actions workflow on this branch builds installer and portable EXEs. Earlier versions on main are preserved.

## Developer previews

The `eclipse-dev` branch is separate from stable. Pushing app changes there runs the Windows x64 build and tests, checks the packaged scanner against a Windows executable, and publishes versioned GitHub prereleases with a dedicated `dev.yml`. Workflow-only pushes do not publish. No stable release or latest metadata is replaced.

Choose **Settings → Log into Dev Mode** to enable developer update checks for the current app session. A local password verifier protects the toggle only. It does not authenticate a user to GitHub or restrict public downloads. The installed developer build uses its own app identity and settings. The portable build requires manual downloads. Builds are unsigned.

For an EXE, use **Choose files → Start scan**. Scanned means the check finished. A file with no matching indicators has not been verified safe. The current engine checks four static indicator patterns in ASCII and UTF-16LE across the full file and computes SHA-256. It does not unpack compressed installers. Older saved scans retain their original coverage.
