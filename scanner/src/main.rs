mod archive;
use aho_corasick::AhoCorasick;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    env,
    fs::File,
    io::{self, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::{Duration, Instant},
};
use walkdir::WalkDir;

const CHUNK: usize = 64 * 1024;
const RULES: &[(&str, &str)] = &[
    ("Discord webhook endpoint", "discord.com/api/webhooks/"),
    ("PowerShell encoded invocation", "-encodedcommand"),
    ("Windows autorun registry entry", "currentversion\\run"),
    ("Credential storage reference", "login data"),
];

fn matcher() -> AhoCorasick {
    let mut patterns = Vec::new();
    for &(_, token) in RULES {
        patterns.push(token.as_bytes().to_vec());
        patterns.push(token.encode_utf16().flat_map(u16::to_le_bytes).collect());
    }
    AhoCorasick::builder()
        .ascii_case_insensitive(true)
        .build(patterns)
        .expect("static scan rules")
}

// Interpret a fixed-size header. Never load a selected file as code or allocate
// from untrusted section lengths. A DOS marker alone is not a PE signature.
fn kind(file: &mut (impl Read + Seek), size: u64) -> io::Result<String> {
    let mut header = [0; 64];
    let len = size.min(header.len() as u64) as usize;
    file.read_exact(&mut header[..len])?;
    let b = &header[..len];
    if b.starts_with(b"MZ") {
        if len == 64 {
            let at = u32::from_le_bytes(header[60..64].try_into().unwrap()) as u64;
            if at >= 64 && at + 24 <= size {
                file.seek(SeekFrom::Start(at))?;
                let mut pe = [0; 24];
                file.read_exact(&mut pe)?;
                if pe.starts_with(b"PE\0\0") {
                    let arch = match u16::from_le_bytes([pe[4], pe[5]]) {
                        0x8664 => "x64",
                        0x014c => "x86",
                        0xaa64 => "ARM64",
                        _ => "other architecture",
                    };
                    let flags = u16::from_le_bytes([pe[22], pe[23]]);
                    let image = if flags & 0x2000 != 0 { "DLL" } else { "executable" };
                    return Ok(format!("Windows PE {image} ({arch})"));
                }
            }
        }
        return Ok("MZ file (missing or invalid PE header)".into());
    }
    Ok(if b.starts_with(b"PK\x03\x04") || b.starts_with(b"PK\x05\x06") {
        "ZIP container (JAR/APK/DOCX possible)"
    } else if b.starts_with(b"Rar!\x1a\x07") {
        "RAR archive"
    } else if b.starts_with(b"7z\xbc\xaf\x27\x1c") {
        "7-Zip archive"
    } else if b.starts_with(b"%PDF") {
        "PDF"
    } else if b.starts_with(b"\x7fELF") {
        if b.get(8..11) == Some(b"AI\x02") { "Linux AppImage (ELF)" }
        else { "ELF executable" }
    } else if b.starts_with(b"!<arch>\ndebian-binary") {
        "Debian package (DEB)"
    } else if b.starts_with(b"\xed\xab\xee\xdb") {
        "RPM package"
    } else if b.starts_with(b"#!") {
        "Script"
    } else {
        "Unknown / general data"
    }.into())
}

fn analyze(
    path: &Path,
    reader: &mut (impl Read + Seek),
    size: u64,
    rules: &AhoCorasick,
    mut progress: impl FnMut(u64),
) -> io::Result<Value> {
    let format = kind(reader, size)?;
    reader.rewind()?;
    let mut sha = Sha256::new();
    let mut hits = [false; RULES.len()];
    let overlap = rules.max_pattern_len() - 1;
    let mut buf = vec![0; CHUNK + overlap];
    let mut carry = 0;
    let mut scanned = 0u64;
    let mut last = Instant::now();
    loop {
        let n = reader.read(&mut buf[carry..carry + CHUNK])?;
        if n == 0 { break; }
        let end = carry + n;
        sha.update(&buf[carry..end]);
        for hit in rules.find_overlapping_iter(&buf[..end]) {
            hits[hit.pattern().as_usize() / 2] = true;
        }
        // Retain enough bytes to catch split ASCII and UTF-16LE matches.
        carry = overlap.min(end);
        buf.copy_within(end - carry..end, 0);
        scanned += n as u64;
        if scanned > size {
            return Err(io::Error::other("File grew during scan. Try again."));
        }
        if last.elapsed() >= Duration::from_millis(200) {
            progress(scanned);
            last = Instant::now();
        }
    }
    if scanned != size {
        return Err(io::Error::other("File size changed during scan. Try again."));
    }
    let archive = if format.starts_with("ZIP container") {
        progress(size);
        Some(archive::inspect(reader,size,rules,&mut hits))
    } else { None };
    let format = archive.as_ref().and_then(|v|v["kind"].as_str()).unwrap_or(&format);
    let coverage = if archive.is_some() {
        "Full-file SHA-256 and raw bytes. ZIP inspection supports two nested levels. No entries written to disk or executed."
    } else {
        "Full-file SHA-256 and ASCII/UTF-16LE indicator scan. No unpacking or execution."
    };
    let indicators: Vec<_> = RULES.iter().zip(hits)
        .filter_map(|(&(label, _), matched)| matched.then_some(label)).collect();
    let risk = match indicators.len() { 0 => "no_matches", 1 => "notice", _ => "review" };
    Ok(json!({
        "path":path.to_string_lossy(), "size":size, "bytesScanned":scanned,
        "sha256":format!("{:x}",sha.finalize()), "format":format,
        "indicators":indicators, "risk":risk, "status":"complete",
        "coverage":coverage, "archive":archive
    }))
}

#[cfg(target_os = "linux")]
fn virtual_path(path: &Path) -> bool {
    ["/proc", "/sys", "/dev"].iter().any(|base| path.starts_with(base))
}

fn scan(path: &Path, rules: &AhoCorasick) -> io::Result<Value> {
    #[cfg(target_os = "linux")]
    if virtual_path(&path.canonicalize()?) {
        return Err(io::Error::other("Virtual system paths are skipped."));
    }
    if !path.metadata()?.is_file() {
        return Err(io::Error::other("Not a regular file"));
    }
    let mut file = File::open(path)?;
    let size = file.metadata()?.len();
    analyze(path, &mut file, size, rules, |bytes| {
        println!("{}", json!({"type":"progress","path":path.to_string_lossy(),
            "bytesScanned":bytes,"size":size}));
    })
}

fn failure(path: &Path, error: impl ToString) -> Value {
    json!({"path":path.to_string_lossy(),"status":"error","risk":"unassessed","error":error.to_string()})
}

fn path_key(path: &Path) -> PathBuf {
    #[cfg(windows)]
    { PathBuf::from(path.to_string_lossy().to_lowercase()) }
    #[cfg(not(windows))]
    { path.to_path_buf() }
}

fn main() {
    let mut args = env::args_os().skip(1);
    if args.next().as_deref() != Some(std::ffi::OsStr::new("scan")) {
        eprintln!("Usage: sentrix-scanner scan --json-lines <paths...>");
        std::process::exit(2)
    }
    let paths: Vec<_> = args.filter(|a| a != "--json-lines").map(PathBuf::from).collect();
    if paths.is_empty() {
        eprintln!("No paths");
        std::process::exit(2)
    }
    let exclusions = match env::var("SENTRIX_SCAN_EXCLUSIONS") {
        Ok(data) => serde_json::from_str::<Vec<PathBuf>>(&data).unwrap_or_else(|_| {
            eprintln!("Could not read the scanner exclusions.");
            std::process::exit(2)
        }),
        Err(_) => Vec::new(),
    };
    let excluded: Vec<_> = exclusions.iter().filter(|p| p.is_absolute()).map(|p| path_key(p)).collect();
    let rules = matcher();
    let mut count = 0usize;
    let mut report = |item: Value| {
        println!("{}", json!({"type":"report","data":item}));
        count += 1;
    };
    for root in paths {
        #[cfg(target_os = "linux")]
        if root.canonicalize().map(|p| virtual_path(&p)).unwrap_or(false) {
            report(failure(&root,"Virtual system paths are skipped."));
            continue;
        }
        if !root.is_dir() {
            report(scan(&root, &rules).unwrap_or_else(|e| failure(&root,e)));
            continue;
        }
        let mut files = 0;
        let mut walk = WalkDir::new(&root).follow_links(false).into_iter();
        while let Some(entry) = walk.next() {
            match entry {
                #[cfg(target_os = "linux")]
                Ok(f) if virtual_path(f.path()) => {
                    if f.file_type().is_dir() { walk.skip_current_dir(); }
                    report(failure(f.path(),"Virtual system paths are skipped."));
                }
                Ok(f) if !excluded.is_empty() && {
                    let key = path_key(f.path());
                    excluded.iter().any(|base| key.starts_with(base))
                } => {
                    if f.file_type().is_dir() { walk.skip_current_dir(); }
                    report(json!({"path":f.path().to_string_lossy(),"status":"excluded",
                        "risk":"unassessed","error":"Excluded in Settings. This path was skipped."}));
                }
                Ok(f) if f.file_type().is_file() => {
                    if files >= 100_000 {
                        report(failure(&root,"Folder limit reached. Remaining files were not scanned."));
                        break;
                    }
                    report(scan(f.path(), &rules).unwrap_or_else(|e| failure(f.path(),e)));
                    files += 1;
                }
                Ok(_) => {}
                Err(e) => report(failure(e.path().unwrap_or(&root), &e)),
            }
        }
    }
    println!("{}",json!({"type":"done","count":count}));
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn inspect_all_bytes_including_split_wide_strings() {
        let mut bytes = vec![0xfe; 17 * CHUNK - 9];
        bytes.extend("-ENCODEDCOMMAND".encode_utf16().flat_map(u16::to_le_bytes));
        bytes.extend_from_slice(b"Login DATA login data");
        let size = bytes.len() as u64;
        let result = analyze(Path::new("test.EXE"), &mut Cursor::new(bytes), size, &matcher(), |_| {}).unwrap();
        assert_eq!(result["bytesScanned"], size);
        assert_eq!(result["indicators"].as_array().unwrap().len(),2);
        assert_eq!(result["risk"],"review");
        assert_eq!(result["format"],"Unknown / general data");
    }

    #[test]
    fn linux_container_headers_are_distinct() {
        for (input, label) in [
            (b"\x7fELF\x02\x01\x01\0AI\x02".as_slice(), "Linux AppImage (ELF)"),
            (b"!<arch>\ndebian-binary  ".as_slice(), "Debian package (DEB)"),
            (b"\xed\xab\xee\xdb".as_slice(), "RPM package")
        ] {
            assert_eq!(kind(&mut Cursor::new(input), input.len() as u64).unwrap(), label);
        }
    }

    #[test]
    fn invalid_pe_offsets_are_bounded() {
        let mut bytes = vec![0xff;64];
        bytes[..2].copy_from_slice(b"MZ");
        assert!(kind(&mut Cursor::new(bytes),64).unwrap().contains("invalid"));
    }
}
