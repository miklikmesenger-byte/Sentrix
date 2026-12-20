// In-memory, bounded recursive inspection. No entry is written to disk or executed.
use super::{AhoCorasick, RULES};
use serde_json::{json, Value};
use std::io::{self, Read, Seek, SeekFrom};
use zip::ZipArchive;

const MIB: u64 = 1024 * 1024;
const MAX_FILE: u64 = 256 * MIB;
const MAX_MEMBER: u64 = 16 * MIB;
const MAX_INFLATED: u64 = 96 * MIB;
const MAX_ENTRIES: usize = 4096;
const MAX_DETAILS: usize = 10;
const MAX_NESTING: usize = 2;
const MAX_CONTAINERS: usize = 64;

fn partial(reason: &str) -> Value {
    json!({"partial":true,"checked":0,"skipped":0,"nested":0,"reason":reason,
           "details":[],"kind":"ZIP container","matches":[]})
}

// Bound metadata before the library indexes it. A very large or a multi-disk
// directory still receives the outer raw-byte check and SHA-256.
fn preflight(r: &mut (impl Read + Seek), size: u64) -> io::Result<Option<&'static str>> {
    if size > MAX_FILE { return Ok(Some("Archive exceeds 256 MiB. Member inspection skipped.")); }
    let count = size.min(65535+22) as usize;
    r.seek(SeekFrom::Start(size - count as u64))?;
    let mut tail = vec![0;count];
    r.read_exact(&mut tail)?;
    let end = tail.windows(22).rev().find(|b| b.starts_with(b"PK\x05\x06"));
    let Some(end) = end else {return Ok(Some("Missing ZIP directory. Archive contents could not be read."))};
    let entries = u16::from_le_bytes([end[10],end[11]]) as usize;
    let bytes = u32::from_le_bytes(end[12..16].try_into().unwrap());
    if end[4..8] != [0,0,0,0] || entries > MAX_ENTRIES || bytes > 8 * 1024 * 1024 {
        return Ok(Some("Unsupported multi-disk, ZIP64 or oversized directory. Member inspection skipped."));
    }
    r.rewind()?;
    Ok(None)
}

fn entry_name(name: &str) -> String {
    name.chars().filter(|c| !c.is_control() && !matches!(*c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')).take(150).collect()
}

fn label(name: &str) -> Option<&'static str> {
    match name {
        "fabric.mod.json" => Some("Minecraft Fabric mod"),
        "quilt.mod.json" => Some("Minecraft Quilt mod"),
        "META-INF/mods.toml" => Some("Minecraft Forge mod"),
        "META-INF/neoforge.mods.toml" => Some("Minecraft NeoForge mod"),
        "plugin.yml" | "paper-plugin.yml" => Some("Minecraft server plugin"),
        "AndroidManifest.xml" => Some("Android APK container"),
        _ => None,
    }
}

// All descendants share a single budget. A new archive cannot reset the limits.
struct Inspection<'a> {
    rules: &'a AhoCorasick,
    hits: &'a mut [bool; RULES.len()],
    remaining: u64,
    entries: usize,
    attempts: usize,
    nested: usize,
    checked: usize,
    skipped: usize,
    kind: &'static str,
    details: Vec<String>,
    matches: Vec<String>,
}

impl Inspection<'_> {
    fn skip(&mut self, name: &str, reason: &str) {
        self.skipped += 1;
        if self.details.len() < MAX_DETAILS {
            self.details.push(format!("{name}: {reason}"));
        }
    }

    fn walk<R: Read + Seek>(&mut self, r: &mut R, size: u64, depth: usize, prefix: &str)
        -> Result<(), &'static str>
    {
        if depth > MAX_NESTING { return Err("beyond two nested archive levels"); }
        if self.attempts >= MAX_CONTAINERS { return Err("64 archive limit"); }
        self.attempts += 1;
        if let Some(reason) = preflight(r, size).map_err(|_| "Unable to read the ZIP directory.")? {
            return Err(reason);
        }
        let mut zip = ZipArchive::new(r).map_err(|_| "Damaged or unsupported ZIP directory.")?;
        if zip.len() > MAX_ENTRIES - self.entries { return Err("Shared limit of 4,096 entries reached."); }
        self.entries += zip.len();
        if depth > 0 { self.nested += 1; }

        for index in 0..zip.len() {
            let (name, declared, encrypted) = match zip.by_index_raw(index) {
                Ok(raw) if raw.is_dir() => continue,
                Ok(raw) => {
                    let name = match raw.name() {
                        Ok(text) => entry_name(text.as_ref()),
                        Err(_) => format!("Entry {} (undecodable name)", index + 1),
                    };
                    (name, raw.size(), raw.encrypted())
                }
                Err(_) => {
                    self.skip(&format!("{prefix}Entry {}", index + 1), "unreadable header");
                    continue;
                }
            };
            // Only metadata in the outer file determines its displayed type.
            if depth == 0 {
                if let Some(value) = label(&name) { self.kind = value; }
                else if self.kind == "ZIP archive" && (name == "META-INF/MANIFEST.MF" || name.ends_with(".class")) {
                    self.kind = "Java archive (JAR)";
                }
            }
            let full = format!("{prefix}{name}");
            if encrypted { self.skip(&full, "encrypted"); continue; }
            if declared > MAX_MEMBER { self.skip(&full, "over 16 MiB per-entry limit"); continue; }
            if declared > self.remaining { self.skip(&full, "96 MiB expansion limit"); continue; }
            let Ok(item) = zip.by_index(index) else {
                self.skip(&full, "unreadable or unsupported compression");
                continue;
            };
            // Read one extra byte to catch inconsistent sizes. Charge failed reads too.
            let mut bytes = Vec::new();
            let read = item.take(declared + 1).read_to_end(&mut bytes);
            self.remaining = self.remaining.saturating_sub(bytes.len() as u64);
            if read.is_err() || bytes.len() as u64 != declared {
                self.skip(&full, "damaged data, size or checksum");
                continue;
            }
            let mut found = false;
            for hit in self.rules.find_overlapping_iter(&bytes) {
                self.hits[hit.pattern().as_usize() / 2] = true;
                found = true;
            }
            if found && self.matches.len() < MAX_DETAILS { self.matches.push(full.clone()); }
            if bytes.starts_with(b"PK\x03\x04") || bytes.starts_with(b"PK\x05\x06") {
                let mut nested = io::Cursor::new(bytes);
                if let Err(reason) = self.walk(&mut nested, declared, depth + 1, &format!("{full} → ")) {
                    self.skip(&full, reason);
                    continue;
                }
            }
            self.checked += 1;
        }
        Ok(())
    }
}

pub fn inspect(
    r: &mut (impl Read + Seek), size: u64, rules: &AhoCorasick, hits: &mut [bool; RULES.len()]
) -> Value {
    let mut scan = Inspection {
        rules, hits, remaining: MAX_INFLATED, entries: 0, attempts: 0, nested: 0,
        checked: 0, skipped: 0, kind: "ZIP archive", details: Vec::new(), matches: Vec::new(),
    };
    if let Err(reason) = scan.walk(r, size, 0, "") { return partial(reason); }
    json!({"kind":scan.kind,"partial":scan.skipped > 0,"checked":scan.checked,
        "skipped":scan.skipped,"nested":scan.nested,"details":scan.details,
        "matches":scan.matches,"expandedBytes":MAX_INFLATED - scan.remaining})
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;
    #[test]
    fn rejects_damaged_and_oversized_directory() {
        let mut tail=[0u8;22];
        assert!(preflight(&mut Cursor::new(tail),22).unwrap().is_some());
        tail[..4].copy_from_slice(b"PK\x05\x06");
        tail[10..12].copy_from_slice(&4097u16.to_le_bytes());
        assert!(preflight(&mut Cursor::new(tail),22).unwrap().is_some());
        assert!(preflight(&mut Cursor::new([] as [u8;0]),MAX_FILE+1).unwrap().is_some());
    }
}
