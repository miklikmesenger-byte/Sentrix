import json
from pathlib import Path
import runpy
import tempfile
import zipfile
import subprocess

with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    subprocess.run(['dpkg-deb','-x','build/Sentrix-Mod-Studio.deb',temp],check=True)
    assert not list(root.rglob('*.html'))
    import sys
    sys.path.insert(0,str(root/'usr/share/sentrix-mod-studio'))
    app = runpy.run_path(str(root/'usr/bin/sentrix-mod-studio'),run_name='studio')
    examples=json.loads((root/'usr/share/sentrix-mod-studio/examples.json').read_text())
    assert len(examples)==6
    from gi.repository import Gtk
    model=Gtk.ListStore(str,str,str,str,str)
    for example in examples:
        model.append(app['row'](example))
    assert len(model)==6
    for fmt in [zipfile.ZIP_DEFLATED,zipfile.ZIP_STORED]:
        jar=root/'app.jar'
        with zipfile.ZipFile(jar,'w',fmt) as z:
            z.writestr('fabric.mod.json',json.dumps(examples[2]))
        assert app['row'](app['inspect_jar'](jar))[2]=='Saturation MPK'
    mpk=app['mpk']
    try: mpk.embedded(jar)
    except ValueError: pass
    else: raise AssertionError('Java-only JAR accepted as embedded port')
    with zipfile.ZipFile('build/Sentrix-Saturation.mpk') as source,zipfile.ZipFile(jar,'a') as z:
        assert source.testzip() is None
        for n in source.namelist(): z.writestr('peakstone/'+n,source.read(n))
    assert mpk.embedded(jar)[0]==mpk.saturation()
    jar.write_bytes(b'broken')
    assert app['row'](app['inspect_jar'](jar))[2]=='Cannot read'
    original=root/'original.json'
    original.write_text('{"mods":{"saturation":{"enabled":false}},"other":42}')
    updated=app['edited_copy'](original)
    app['save_new'](root/'copy.json',updated)
    assert json.loads((root/'copy.json').read_text())=={'mods':{'saturation':{'enabled':True}},'other':42}
    try:
        app['save_new'](original,updated)
        raise AssertionError('overwrote the original')
    except FileExistsError:
        assert json.loads(original.read_text())['mods']['saturation']['enabled'] is False
    print('Native package checks passed')
