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
