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
        assert app['row'](app['inspect_jar'](jar))[2]=='Needs a port'
    from unittest.mock import Mock,patch
    lib=root/'library'
    original_bytes=jar.read_bytes()
    copy=app['capture'](jar,lib)
    assert app['capture'](jar,lib)==copy
    jar.unlink()
    assert app['saved_paths'](lib)==[copy]
    assert copy.read_bytes()==original_bytes
    ui=Mock()
    ui.selection.get_selected.return_value=([['','','','','',str(copy),'appleskin']],0)
    ui.version_entry.get_text.return_value='1.8.9'
    ui.pick.return_value=[str(root/'export')]
    app['Studio'].save_jar(ui)
    assert (root/'export.jar').read_bytes()==original_bytes
    app['Studio'].export_mpk(ui)
    ui.write_mpk.assert_not_called()
    jar.write_bytes(original_bytes)
    mpk=app['mpk']
    try: mpk.embedded(jar)
    except ValueError: pass
    else: raise AssertionError('Java-only JAR accepted as embedded port')
    with zipfile.ZipFile('build/Sentrix-Saturation.mpk') as source,zipfile.ZipFile(jar,'a') as z:
        assert source.testzip() is None
        for n in source.namelist(): z.writestr('peakstone/'+n,source.read(n))
    assert mpk.embedded(jar)[0]==mpk.saturation()
    assert app['row'](app['inspect_jar'](jar))[2]=='Bundled port'
    second=app['capture'](jar,lib)
    assert second!=copy and len(app['saved_paths'](lib))==2
    ui.selection.get_selected.return_value=([['','','','','',str(second),'appleskin']],0)
    app['Studio'].export_mpk(ui)
    ui.write_mpk.assert_called_once()
    assert ui.write_mpk.call_args.args[1]==mpk.embedded(second)[0]
    print('Saved original, deduplication, filename collision, JAR export and MPK routing passed')
    import io
    from unittest.mock import Mock,patch
    for target in (*mpk.TARGETS,'1.19.3','26.1'):
        ui=Mock()
        ui.version_entry.get_text.return_value=target
        ui.selection.get_selected.return_value=([['','','','','','','appleskin']],0)
        dest=root/(target+'.mpk')
        ui.pick.return_value=[str(dest)]
        with patch.object(Gtk,'MessageDialog') as dialog:
            dialog.return_value.run.return_value=Gtk.ResponseType.OK
            ui.write_mpk=lambda *args: app['Studio'].write_mpk(ui,*args)
            app['Studio'].export_demo(ui)
        assert target in ui.pick.call_args.kwargs['filename']
        with zipfile.ZipFile(dest) as result:
            assert json.loads(result.read('manifest.json'))['game_versions']==[target]
            assert result.read('mod.wasm')==mpk.saturation_wasm()
    for bad in ('', '1.021.1', '1.x', '../1.2','1.2.3.4'):
        try: mpk.saturation(bad)
        except ValueError: pass
        else: raise AssertionError(bad)
    try: mpk.embedded(jar,'1.21.11')
    except ValueError as exc: assert 'does not declare' in str(exc)
    else: raise AssertionError('Mislabeled an existing port')
    with zipfile.ZipFile(io.BytesIO(mpk.saturation())) as source,zipfile.ZipFile(jar,'w') as z:
        for n in source.namelist():
            data=source.read(n)
            if n=='manifest.json':
                manifest=json.loads(data)
                manifest['game_versions']=['1.8.9','1.21.11']
                data=json.dumps(manifest)
            z.writestr(n,data)
    assert mpk.embedded(jar,'1.21.11')[0]==mpk.saturation('1.21.11')
    print('Version selection and export checks passed')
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
