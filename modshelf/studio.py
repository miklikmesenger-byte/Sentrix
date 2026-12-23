#!/usr/bin/python3 -I
"""ModShelf for Linux. Reads metadata only."""
import json
import sys
import hashlib
import os
import tempfile
import zipfile
from pathlib import Path
import gi
gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
from gi.repository import Gtk, Gdk, Gio, GLib

sys.path.insert(0,'/usr/share/modshelf')
import mpk

LIBRARY=Path.home()/'ModShelf'/'Mods'

def capture(src,root):
    # Publish only a complete, validated snapshot. Keep same-name builds separate.
    if src.suffix.lower()!='.jar' or not src.is_file() or src.stat().st_size>64*1024**2:
        raise ValueError('Choose a Fabric JAR up to 64 MiB.')
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    digest=hashlib.sha256()
    with tempfile.NamedTemporaryFile(dir=root,suffix='.jar',delete=False) as tmp:
        tmp_path=Path(tmp.name)
    try:
        with src.open('rb') as f,tmp_path.open('wb') as out:
            for chunk in iter(lambda:f.read(1024**2), b''):
                if out.tell()+len(chunk)>64*1024**2: raise ValueError('File exceeds 64 MiB.')
                digest.update(chunk)
                out.write(chunk)
        info=inspect_jar(tmp_path)
        if 'error' in info: raise ValueError(info['error'])
        folder=root/digest.hexdigest()
        folder.mkdir(mode=0o700,exist_ok=True)
        for previous in folder.iterdir():
            if previous.is_file() and previous.suffix.lower()=='.jar' and previous.read_bytes()==tmp_path.read_bytes():
                return previous
        dest=folder/src.name
        os.link(tmp_path,dest)
        return dest
    finally:
        tmp_path.unlink(missing_ok=True)

def saved_paths(root):
    return sorted((p for p in root.glob('*/*') if p.suffix.lower()=='.jar' and p.is_file()),
                  key=lambda p:p.stat().st_mtime_ns,reverse=True)

def save_binary(dest,content):
    with dest.open('xb') as f:
        try:
            f.write(content)
            f.flush()
        except OSError:
            dest.unlink(missing_ok=True)
            raise

RULES = {
    'appleskin': ('Needs a port', 'AppleSkin needs Fabric. Save the original JAR for a Fabric profile.'),
    'architectury': ('Fabric library', 'Shared code for Java mods. Keep this library in your Fabric profile.'),
    'cloth-config': ('Fabric library', 'These Java settings screens require Fabric. Use the built-in Mako settings instead.'),
    'chat_heads': ('Needs a port', 'Player faces require chat rendering and skin lookup support.'),
    'badoptimizations': ('Java only', 'Java engine optimizations do not apply to the Rust client.'),
    'bactromod': ('Needs a port', 'Low fire, fog and fullbright have no verified mapping in this build.'),
}

def inspect_jar(path):
    try:
        if not path.is_file() or path.stat().st_size > 64*1024**2:
            raise ValueError
        with zipfile.ZipFile(path) as jar:
            info = jar.getinfo('fabric.mod.json')
            if max(info.file_size, info.compress_size) > 524288 or info.compress_type not in (0, 8):
                raise ValueError
            data = json.loads(jar.read(info))
            if not isinstance(data, dict) or not isinstance(data.get('id'), str) or not data['id']:
                raise ValueError
            data['_port']=any(all(prefix+k in jar.NameToInfo for k in ('manifest.json','mod.wasm','icon.png'))
                              for prefix in ('peakstone/', 'META-INF/peakstone/', ''))
            return data
    except KeyError:
        return dict(name=path.name, error='No fabric.mod.json at the root of this archive.')
    except Exception:
        return dict(name=path.name, error='Unreadable Fabric metadata. Choose a standard Fabric JAR up to 64 MiB.')

def clean(value):
    return str(value)[:300].replace('\x00', '').encode('utf-8','replace').decode().strip()

def row(data):
    key = clean(data.get('id',''))
    status, note = RULES.get(key, ('Unmapped','No verified compatibility rule for this mod ID.'))
    if data.get('_port'):
        status, note='Bundled port', 'Export checks the bundled module against your Minecraft version. Save original JAR keeps the full Fabric mod.'
    if 'error' in data:
        status, note = 'Cannot read', clean(data['error'])
    deps = data.get('depends')
    requirements = ', '.join(clean(k)+' '+clean(v) for k,v in list(deps.items())[:25]) if isinstance(deps,dict) else ''
    return (clean(data.get('name') or key), clean(data.get('version','')), status, note, requirements or 'None listed')

def backup(paths,dest):
    with dest.open('xb') as f:
        try:
            with zipfile.ZipFile(f,'w') as archive:
                for path in paths:
                    content=path.read_bytes()
                    if hashlib.sha256(content).hexdigest()!=path.parent.name:
                        raise ValueError('Saved JAR changed')
                    archive.writestr(path.parent.name+'/'+path.name,content)
            f.flush()
        except Exception:
            dest.unlink(missing_ok=True)
            raise

class Studio(Gtk.Window):
    def __init__(self):
        super().__init__(title='ModShelf')
        self.set_default_size(870, 660)
        self.set_icon_name('modshelf')
        self.set_border_width(22)
        self.connect('destroy', Gtk.main_quit)
        css = Gtk.CssProvider()
        css.load_from_data(b"""
        #studio {background:#101622;color:#eff4ff;}
        #studio label {color:#ced9e9;}
        #studio #title {font-size:26px;font-weight:bold;color:white;}
        #studio #accent {font-size:12px;font-weight:bold;color:#ffc579;}
        #studio button {background:#253449;border:0;border-radius:7px;box-shadow:none;padding:9px 14px;text-shadow:none;color:white;}
        #studio button:hover {background:#38516b;}
        #studio button#primary {background:#ffc579;color:#101622;}
        #studio button#primary:hover {background:#ffdbb0;}
        #studio treeview {background:#182335;color:#eef6ff;}
        #studio treeview:selected {background:#533f75;color:white;}
        #studio treeview header button {border-radius:0;}
        """)
        Gtk.StyleContext.add_provider_for_screen(self.get_screen(),css,600)
        self.set_name('studio')
        box=Gtk.Box(orientation=Gtk.Orientation.VERTICAL,spacing=12)
        self.add(box)
        def label(value,style=''):
            w=Gtk.Label(label=value,xalign=0)
            w.set_line_wrap(True)
            w.set_max_width_chars(84)
            if style: w.set_name(style)
            box.pack_start(w,False,False,0)
            return w
        label('LOCAL LIBRARY    /    LINUX 1.0','accent')
        label('ModShelf','title')
        label('Import Fabric JARs to keep local copies. MPK export requires a bundled Peakstone port.')
        targets=Gtk.Box(spacing=12)
        box.pack_start(targets,False,False,0)
        caption=Gtk.Label.new_with_mnemonic('_Minecraft version')
        targets.pack_start(caption,False,False,0)
        self.versions=Gtk.ComboBoxText.new_with_entry()
        for version in mpk.TARGETS: self.versions.append_text(version)
        self.versions.set_active(1)
        self.version_entry=self.versions.get_child()
        self.version_entry.set_width_chars(12)
        self.version_entry.set_tooltip_text('Choose a preset or type an exact version.')
        caption.set_mnemonic_widget(self.version_entry)
        targets.pack_start(self.versions,False,False,0)
        self.hint=Gtk.Label(xalign=0)
        self.hint.set_line_wrap(True)
        self.hint.set_max_width_chars(45)
        targets.pack_start(self.hint,True,True,0)
        bar=Gtk.Box(spacing=10)
        box.pack_start(bar,False,False,0)
        def button(parent,title,callback):
            btn=Gtk.Button(label=title)
            btn.connect('clicked',callback)
            parent.pack_start(btn,False,False,0)
            return btn
        button(bar,'Import JARs…',self.choose).set_name('primary')
        self.jar_button=button(bar,'Save original JAR…',self.save_jar)
        self.mpk_button=button(bar,'Export bundled MPK…',self.export_mpk)
        button(bar,'Refresh',self.library)
        button(bar,'Open folder',self.open_folder)
        self.status=label('', 'accent')
        self.model=Gtk.ListStore(str,str,str,str,str,str,str)
        table=Gtk.TreeView(model=self.model)
        for i,title in enumerate(['Mod','Version','Compatibility']):
            renderer=Gtk.CellRendererText()
            renderer.set_property('ellipsize',3)
            renderer.set_property('ypad',9)
            renderer.set_property('xpad',12)
            col=Gtk.TreeViewColumn(title,renderer,text=i)
            col.set_min_width(145)
            col.set_expand(True)
            col.set_sort_column_id(i)
            table.append_column(col)
        scroll=Gtk.ScrolledWindow()
        scroll.set_min_content_height(156)
        scroll.add(table)
        box.pack_start(scroll,True,True,0)
        self.detail=label('')
        self.req=label('')
        tools=Gtk.Box(spacing=8)
        box.pack_start(tools,False,False,0)
        button(tools,'Save all as ZIP…',self.save_all)
        tools.pack_start(Gtk.Label(label='Originals saved in ~/ModShelf/Mods'),False,False,4)
        self.selection=table.get_selection()
        self.selection.connect('changed',self.selected)
        self.drag_dest_set(Gtk.DestDefaults.ALL,[],Gdk.DragAction.COPY)
        self.drag_dest_add_uri_targets()
        self.connect('drag-data-received',self.drop)
        self.version_entry.connect('changed',self.version_changed)
        self.version_changed(self.version_entry)
        self.library()

    def version_changed(self,entry):
        try:
            target=mpk.validate_target(entry.get_text().strip())
        except ValueError as exc:
            self.hint.set_text(str(exc))
            self.valid_target=False
            self.mpk_button.set_sensitive(False)
            return
        self.valid_target=True
        self.selected(self.selection)
        self.hint.set_text('Local MPK loader target. You can also type a version.' if target=='1.8.9'
            else f'Experimental target {target}. In-game loading is unverified.')


    def selected(self,selection):
        model,it=selection.get_selected()
        self.jar_button.set_sensitive(it is not None and bool(model[it][5]))
        self.mpk_button.set_sensitive(it is not None and self.valid_target and model[it][2]=='Bundled port')
        if it is not None:
            self.detail.set_text(model[it][3])
            self.req.set_text('Requirements  ·  '+model[it][4][:230])

    def show_rows(self,items,source):
        self.detail.set_text('')
        self.req.set_text('')
        self.model.clear()
        for item in items:
            self.model.append(row(item)+(item.get('_source_path',''),clean(item.get('id',''))))
        self.status.set_text(f'{source}    /    {len(self.model)}')
        if len(self.model): self.selection.select_path(Gtk.TreePath.new_first())

    def open_folder(self,*args):
        try:
            LIBRARY.mkdir(parents=True,exist_ok=True)
            Gio.AppInfo.launch_default_for_uri(LIBRARY.as_uri(),None)
        except (OSError,GLib.Error):
            self.status.set_text('Open ~/ModShelf/Mods in your file manager.')

    def save_all(self,*args):
        from datetime import datetime
        paths=saved_paths(LIBRARY)
        if not paths:
            self.status.set_text('Import a Fabric JAR before saving a backup.')
            return
        dest=self.pick('Save every original JAR','*.zip',save=True,
                       filename=datetime.now().strftime('ModShelf-%Y%m%d-%H%M%S.zip'))
        if not dest: return
        out=Path(dest[0])
        if out.suffix.lower()!='.zip': out=Path(str(out)+'.zip')
        try:
            backup(paths,out)
            self.status.set_text(f'Saved {len(paths)} JARs • {out}')
        except FileExistsError:
            self.status.set_text('Choose a new filename. Existing backup kept.')
        except (OSError,ValueError):
            self.status.set_text('Backup failed. Check free space and reimport any changed files.')

    def library(self,*args,focus=None):
        paths=saved_paths(LIBRARY)
        self.show_rows((dict(inspect_jar(p),_source_path=str(p)) for p in paths),'My mods')
        if not paths:
            self.status.set_text('No saved mods yet. Drop a Fabric JAR here or click Import JARs.')
            self.selected(self.selection)
        elif focus:
            for item in self.model:
                if item[5]==str(focus):
                    self.selection.select_path(item.path)
                    break

    def load(self,paths):
        if not paths: return
        focus=None
        errors=[]
        for path in paths:
            try: focus=capture(Path(path),LIBRARY)
            except (OSError,ValueError) as exc: errors.append(str(exc))
        self.library(focus=focus)
        if errors:
            self.status.set_text(f'{len(errors)} skipped • '+errors[0][:130])
        else:
            self.status.set_text(f'Original JARs saved in My mods • {len(self.model)} total')

    def save_jar(self,*args):
        model,it=self.selection.get_selected()
        if it is None or not model[it][5]: return
        src=Path(model[it][5])
        dest=self.pick('Save full Fabric mod','*.jar',save=True,filename=src.name)
        if not dest: return
        out=Path(dest[0])
        if out.suffix.lower()!='.jar': out=Path(str(out)+'.jar')
        try:
            content=src.read_bytes()
            if hashlib.sha256(content).hexdigest()!=src.parent.name:
                self.status.set_text('Saved copy changed. Reimport the original file.')
                return
            save_binary(out,content)
            self.status.set_text('Original JAR saved • '+str(out))
        except FileExistsError:
            self.status.set_text('File already exists. Choose a new name.')
        except OSError:
            self.status.set_text('Could not read the saved JAR or write the copy.')

    def drop(self,widget,context,x,y,data,info,time):
        paths=[Gio.File.new_for_uri(u).get_path() for u in data.get_uris()]
        self.load([p for p in paths if p])

    def pick(self,title,pattern,save=False,multi=False,filename="mods.zip"):
        action=Gtk.FileChooserAction.SAVE if save else Gtk.FileChooserAction.OPEN
        dlg=Gtk.FileChooserDialog(title=title,transient_for=self,action=action)
        dlg.add_buttons('Cancel',Gtk.ResponseType.CANCEL,'Save' if save else 'Open',Gtk.ResponseType.OK)
        dlg.set_local_only(True)
        if save:
            dlg.set_current_name(filename)
            if LIBRARY.parent.is_dir(): dlg.set_current_folder(str(LIBRARY.parent))
        else: dlg.set_select_multiple(multi)
        filt=Gtk.FileFilter()
        filt.set_name(pattern)
        filt.add_pattern(pattern)
        filt.add_pattern(pattern.upper())
        dlg.add_filter(filt)
        try:
            if dlg.run()!=Gtk.ResponseType.OK: return []
            if not save: return dlg.get_filenames()
            path=dlg.get_filename()
            return [path] if path else []
        finally:
            dlg.destroy()

    def choose(self,*args):
        self.load(self.pick('Select Fabric mods','*.jar',multi=True))

    def export_mpk(self,*args):
        model,it=self.selection.get_selected()
        if it is None or not model[it][5]:
            self.status.set_text('Import a Fabric JAR with a Peakstone port first.')
            return
        target=mpk.validate_target(self.version_entry.get_text().strip())
        try:
            contents,manifest=mpk.embedded(Path(model[it][5]),target)
        except Exception as exc:
            self.status.set_text(str(exc)[:155] if type(exc) is ValueError else 'Invalid embedded port. No MPK saved.')
            return
        filename=manifest['id']+'-'+target+'.mpk'
        note=f'Export {manifest["id"]} for {target}? Only install code you trust. Permissions: '+', '.join(manifest.get('permissions',[]))
        self.write_mpk(target,contents,filename,note)

    def write_mpk(self,target,contents,filename,note):
        if target!='1.8.9':
            note+='\n\nExperimental export. This sets the package version field only. Your client may not load it.'
        confirm=Gtk.MessageDialog(transient_for=self,modal=True,message_type=Gtk.MessageType.QUESTION,
            buttons=Gtk.ButtonsType.OK_CANCEL,text=note)
        response=confirm.run()
        confirm.destroy()
        if response!=Gtk.ResponseType.OK: return
        dest=self.pick('Save local mod package','*.mpk',save=True,filename=filename)
        if not dest: return
        out=Path(dest[0])
        if out.suffix.lower()!='.mpk': out=Path(str(out)+'.mpk')
        try:
            save_binary(out,contents)
            self.status.set_text('MPK saved for 1.8.9. Choose Mods → Add mod.' if target=='1.8.9'
                                 else f'Experimental MPK saved for {target}. In-game loading is unverified.')
        except FileExistsError:
            self.status.set_text('File already exists. Choose a new name.')
        except OSError:
            self.status.set_text('Unable to write the package. Check disk space and folder permissions.')

if __name__=='__main__':
    GLib.set_application_name('ModShelf')
    if not Gtk.init_check()[0]:
        sys.exit('Open ModShelf from a graphical desktop.')
    window=Studio()
    window.show_all()
    Gtk.main()
