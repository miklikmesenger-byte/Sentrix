// In-memory, single-level inspection. No entry is written to disk or executed.
use super::{AhoCorasick, CHUNK, RULES};
use serde_json::{json, Value};
use std::io::{self, Read, Seek, SeekFrom};
use zip::ZipArchive;

const MIB: u64 = 1024 * 1024;
const MAX_FILE: u64 = 256 * MIB;
const MAX_MEMBER: u64 = 16 * MIB;
const MAX_INFLATED: u64 = 96 * MIB;
const MAX_ENTRIES: usize = 4096;
const MAX_DETAILS: usize = 10;

fn partial(reason: &str) -> Value {
    json!({"partial":true,"checked":0,"skipped":0,"reason":reason,
           "details":[],"kind":"ZIP container","matches":[]})
}

// Bound metadata before the library indexes it. A very large or a multi-disk
// directory still receives the outer raw-byte check and SHA-256.
fn preflight(r: &mut (impl Read + Seek), size: u64) -> io::Result<Option<&'static str>> {
    if size > MAX_FILE { return Ok(Some("Archive exceeds 256 MiB. Only the outer file was checked.")); }
    let count = size.min(65535+22) as usize;
    r.seek(SeekFrom::Start(size - count as u64))?;
    let mut tail = vec![0;count];
    r.read_exact(&mut tail)?;
    let end = tail.windows(22).rev().find(|b| b.starts_with(b"PK\x05\x06"));
    let Some(end) = end else {return Ok(Some("Missing ZIP directory. Archive contents could not be read."))};
    let entries = u16::from_le_bytes([end[10],end[11]]) as usize;
    let bytes = u32::from_le_bytes(end[12..16].try_into().unwrap());
    if end[4..8] != [0,0,0,0] || entries > MAX_ENTRIES || bytes > 8 * 1024 * 1024 {
        return Ok(Some("Unsupported multi-disk, ZIP64 or oversized directory. Only the outer file was checked."));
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

pub fn inspect(
    r: &mut (impl Read + Seek), size: u64, rules: &AhoCorasick, hits: &mut [bool; RULES.len()]
) -> Value {
    match preflight(r,size) {
        Ok(Some(reason)) => return partial(reason),
        Err(_) => return partial("Unable to read the ZIP directory."),
        Ok(None) => {}
    }
    let Ok(mut zip) = ZipArchive::new(r) else {return partial("Damaged or unsupported ZIP directory.")};
    if zip.len()>MAX_ENTRIES { return partial("More than 4,096 entries. Only the outer file was checked."); }
    let mut checked=0;
    let mut skipped=0;
    let mut budget=MAX_INFLATED;
    let mut details=Vec::<String>::new();
    let mut matches=Vec::<String>::new();
    let mut kind="ZIP archive";
    let overlap=rules.max_pattern_len()-1;
    let mut buf=vec![0;CHUNK+overlap];
    for index in 0..zip.len() {
        let (name, declared, encrypted) = match zip.by_index_raw(index) {
            Ok(raw) if raw.is_dir() => continue,
            Ok(raw) => {
                let name = match raw.name() {
                    Ok(text) => entry_name(text.as_ref()),
                    Err(_) => format!("Entry {} (undecodable name)", index+1),
                };
                (name, raw.size(), raw.encrypted())
            }
            Err(_) => {
                skipped+=1;
                if details.len()<MAX_DETAILS {details.push(format!("Entry {}: unreadable header",index+1));}
                continue;
            }
        };
        if let Some(value) = label(&name) { kind=value; }
        else if kind=="ZIP archive" && (name=="META-INF/MANIFEST.MF" || name.ends_with(".class")) {
            kind="Java archive (JAR)";
        }
        let result = (|| -> Result<(), &'static str> {
            if encrypted {return Err("encrypted");}
            if declared>MAX_MEMBER {return Err("over 16 MiB per-entry limit");}
            if declared>budget {return Err("96 MiB expansion limit");}
            let mut item=zip.by_index(index).map_err(|_|"unreadable or unsupported compression")?;
            let mut used=0;
            let mut carry=0;
            let mut found=false;
            let mut nested=false;
            loop {
                let room=CHUNK.min((declared-used+1) as usize);
                let n=item.read(&mut buf[carry..carry+room]).map_err(|_|"damaged data or checksum")?;
                if n==0 {break;}
                budget=budget.saturating_sub(n as u64);
                used+=n as u64;
                if used>declared {return Err("inconsistent entry size");}
                let end=carry+n;
                if used==end as u64 && buf[..end].starts_with(b"PK\x03\x04") {nested=true;}
                for hit in rules.find_overlapping_iter(&buf[..end]) {
                    hits[hit.pattern().as_usize()/2]=true;
                    found=true;
                }
                carry=overlap.min(end);
                buf.copy_within(end-carry..end,0);
            }
            if used!=declared {return Err("incomplete data");}
            if found && matches.len()<MAX_DETAILS {matches.push(name.clone());}
            if nested {return Err("nested archive, raw bytes only");}
            Ok(())
        })();
        if let Err(reason) = result {
            skipped+=1;
            if details.len()<MAX_DETAILS {details.push(format!("{name}: {reason}"));}
        } else {
            checked+=1;
        }
    }
    json!({"kind":kind,"partial":skipped>0,"checked":checked,"skipped":skipped,
        "details":details,"matches":matches,"expandedBytes":MAX_INFLATED-budget})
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
