"""Local Peakstone packages. Java bytecode is never executed or bundled."""
import io
import json
import re
import struct
import zipfile
import zlib
from pathlib import Path

def package(manifest,wasm,png):
    if not wasm.startswith(b'\0asm\1\0\0\0') or len(wasm)<=8:
        raise ValueError('Missing WebAssembly module.')
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as archive:
        for key,data in [('manifest.json',json.dumps(manifest,indent=2).encode()),('mod.wasm',wasm),('icon.png',png)]:
            archive.writestr(zipfile.ZipInfo(key),data)
    return buf.getvalue()

TARGETS = ('1.8.9', '1.21.11', '1.21.4', '1.20.1', '1.16.5', '1.12.2')

def validate_target(target):
    part = r'(?:0|[1-9][0-9]{0,3})'
    if not isinstance(target,str) or not re.fullmatch(part + r'(?:\.' + part + r'){1,2}', target):
        raise ValueError('Enter an exact Minecraft version such as 1.21 or 1.21.11.')
    return target

def embedded(path,target='1.8.9'):
    validate_target(target)
    # Only export standalone ports with explicit metadata. No extra assets.
    with zipfile.ZipFile(path) as jar:
        for prefix in ('peakstone/', 'META-INF/peakstone/', ''):
            if all(prefix+k in jar.namelist() for k in ('manifest.json','mod.wasm','icon.png')):
                break
        else:
            raise ValueError('No bundled Peakstone port. This Java mod needs a manual port.')
        def read(key,limit):
            entry=jar.getinfo(prefix+key)
            if max(entry.file_size,entry.compress_size)>limit or entry.compress_type not in (0,8):
                raise ValueError('Invalid or oversized port.')
            return jar.read(entry)
        m=json.loads(read('manifest.json',65536))
        permissions=m.get('permissions',[])
        versions=m.get('game_versions')
        if not isinstance(versions,list) or target not in versions:
            raise ValueError(f'This port does not declare Minecraft {target}. Choose a version listed by its author.')
        m['game_versions']=[target]
        if (m.get('content_type')!='mako_mod' or m.get('entry')!='mod.wasm' or m.get('mako_api')!=1
            or not isinstance(m.get('name'),str) or not m['name'].strip()
            or not re.fullmatch(r'(?!.*--)[a-z0-9][a-z0-9-]{0,38}[a-z0-9]',m.get('id',''))
            or not re.fullmatch(r'(?!.*\.\.)[0-9][A-Za-z0-9.+-]{0,63}',m.get('version',''))
            or not isinstance(permissions,list)
            or not set(permissions)<={'hud','player_state','input','config'}
            or any(n.startswith(prefix+'assets/') for n in jar.namelist())):
            raise ValueError('Requires a self-contained API 1 port with standard HUD permissions.')
        png=read('icon.png',1048576)
        if not png.startswith(bytes.fromhex('89504e470d0a1a0a0000000d494844520000008000000080')):
            raise ValueError('Port requires a 128 × 128 PNG icon.')
        return package(m,read('mod.wasm',22*1024**2),png),m

