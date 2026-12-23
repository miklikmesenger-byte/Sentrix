import os,sys,runpy,tempfile,zipfile,subprocess,json
from pathlib import Path
from unittest.mock import Mock
with tempfile.TemporaryDirectory() as work:
    root=Path(work)
    os.environ['HOME']=work
    subprocess.run(['dpkg-deb','-x','build/ModShelf-1.0.0.deb',work],check=True)
    sys.path.insert(0,str(root/'usr/share/modshelf'))
    app=runpy.run_path(str(root/'usr/bin/modshelf'),run_name='modshelf')
    lib=app['LIBRARY']
    assert lib==root/'ModShelf/Mods'
    assert not app['saved_paths'](lib)
    originals=[]
    jar=root/'one.jar'
    for i in [1,2]:
        with zipfile.ZipFile(jar,'w') as archive:
            archive.writestr('fabric.mod.json',json.dumps(dict(id='appleskin',version=str(i))))
            archive.writestr('example.class',bytes([i]))
        originals.append(jar.read_bytes())
        dest=app['capture'](jar,lib)
        assert app['capture'](jar,lib)==dest
        assert app['row'](app['inspect_jar'](dest))[2]=='Needs a port'
    jar.unlink()
    assert len(app['saved_paths'](lib))==2
    ui=Mock()
    ui.pick.return_value=[str(root/'all')]
    app['Studio'].save_all(ui)
    with zipfile.ZipFile(root/'all.zip') as archive:
        assert sorted(archive.read(k) for k in archive.namelist())==sorted(originals)
    app['Studio'].save_all(ui)
    assert 'Existing backup kept' in ui.status.set_text.call_args.args[0]
    assert not hasattr(app['Studio'],'export_demo')
    assert app['mpk'].validate_target('1.21.11')=='1.21.11'
    print('Saved JARs, empty initial library, backup, collision and version tests passed')
