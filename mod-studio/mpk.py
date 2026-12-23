"""Local Peakstone packages. Java bytecode is never executed or bundled."""
import io
import json
import re
import struct
import zipfile
import zlib
from pathlib import Path

def leb(n):
    return bytes([n]) if n < 128 else bytes([128 | (n & 127)]) + leb(n >> 7)

def sized(data):
    return leb(len(data)) + data

def name(value):
    return sized(value.encode('utf8'))

def section(tag, parts):
    return bytes([tag]) + sized(leb(len(parts)) + b''.join(parts))

def const(n):
    n = (n + 2**31) % 2**32 - 2**31
    out = bytearray([0x41])
    while not -64 <= n <= 63:
        out.append(128 | (n & 127))
        n >>= 7
    out.append(n & 127)
    return bytes(out)

def saturation_wasm():
    # Peakstone core ABI 1.0.0. All arguments here are i32.
    types = [(2,0),(5,0),(1,0),(6,0),(0,1),(0,0),(3,0),(4,1)]
    imports = [('hud','request-size'),('hud','fill-rect'),('player-state','food'),('hud','draw-text')]
    exports = ['init','tick','render','on-event','cabi_realloc']
    def call(i,*args):
        return b''.join(const(x) if isinstance(x,int) else x for x in args)+bytes([16,i])
    # init returns a pointer to a zeroed 12-byte success result. Food is
    # option<food> at 16, saturation is f32 at 24. Label starts at 48.
    init = call(0,108,20)+const(0)
    # clamp(saturation, 0, 20) * 5, trunc_sat to handle NaN.
    width = const(24)+bytes.fromhex('2a 02 00 43 00000000 97 43 0000a041 96 43 0000a040 94 fc 00')
    render = (call(2,16)+const(16)+bytes.fromhex('2d 00 00 04 40')
              +call(1,0,0,108,20,0x101622e8)
              +call(3,48,10,4,2,0xffffffff,0)
              +call(1,4,13,100,4,0x384459ff)
              +call(1,4,13,width,4,0x74e3caff)+b'\x0b')
    # No variable-length host results are used. Allow a single scratch
    # buffer for fresh allocations only. Reject unsupported reallocations.
    alloc=bytes.fromhex('20 00 45 20 03')+const(64512)+bytes.fromhex('4d 71 04 7f')+const(1024)+b'\x05\x00\x0b'
    return (b'\0asm\1\0\0\0'
            +section(1,[b'\x60'+sized(b'\x7f'*p)+sized(b'\x7f'*r) for p,r in types])
            +section(2,[name('peakstone:mods/'+m+'@1.0.0')+name(f)+bytes([0,i]) for i,(m,f) in enumerate(imports)])
            +section(3,[bytes([i]) for i in [4,5,5,6,7]])
            +section(5,[bytes([1,1,1])])
            +section(7,[name('memory')+bytes([2,0])]+[name(f)+bytes([0,i+4]) for i,f in enumerate(exports)])
            +section(10,[sized(b'\0'+body+b'\x0b') for body in [init,b'',render,b'',alloc]])
            +section(11,[b'\0'+const(48)+b'\x0b'+name('Saturation')]))

def icon():
    def chunk(kind,data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
    def pixel(x,y):
        if 21<=x<107 and 75<=y<88:
            return bytes.fromhex('74e3ca' if x<85 else '384459')
        if 21<=x<107 and 42<=y<55:
            return bytes.fromhex('ffc076' if x<64 else '384459')
        return bytes.fromhex('101622')
    raw=b''.join(b'\0'+b''.join(pixel(x,y) for x in range(128)) for y in range(128))
    return (bytes.fromhex('89504e470d0a1a0a')+chunk(b'IHDR',struct.pack('>IIBBBBB',128,128,8,2,0,0,0))
            +chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b''))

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

def saturation(target='1.8.9'):
    validate_target(target)
    return package(dict(id='sentrix-saturation',name='Sentrix Saturation',version='1.0.0',
        content_type='mako_mod',mako_api=1,game_versions=[target],entry='mod.wasm',
        permissions=['hud','player_state'],author='Sentrix'),saturation_wasm(),icon())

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

if __name__=='__main__':
    Path('build/Sentrix-Saturation.mpk').write_bytes(saturation())
