const fs=require('node:fs'),assert=require('node:assert/strict')
const html=fs.readFileSync('index.html','utf8')
assert.ok(fs.readFileSync('build/Sentrix-Mod-Studio.exe').includes(html))
assert.equal(fs.readFileSync('build/deb/usr/share/sentrix-mod-studio/index.html','utf8'),html)
let nodes={},url
class Element{
 children=[]
 append(...x){this.children.push(...x)}
 replaceChildren(){this.children=[]}
 click(){url=this.href}
}
global.document={getElementById:id=>nodes[id]??=new Element(),createElement:()=>new Element(),createTextNode:t=>t}
eval(html.split('<script>')[1].split('</script>')[0])
async function test(){
 assert.equal(nodes.list.children.length,6)
 const z=require('node:zlib').deflateRawSync('{"id":"appleskin","name":"My test"}')
 const name='fabric.mod.json',l=Buffer.alloc(30),c=Buffer.alloc(46),end=Buffer.alloc(22)
 l.writeUInt32LE(0x04034b50);l.writeUInt16LE(name.length,26)
 c.writeUInt32LE(0x02014b50);c.writeUInt16LE(8,10);c.writeUInt32LE(z.length,20);c.writeUInt16LE(name.length,28)
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,10);end.writeUInt32LE(30+name.length+z.length,16)
 await nodes.jars.onchange({target:{files:[new File([l,name,z,c,name,end],'test.jar')]}})
 assert.equal(nodes.list.children[0].children[1].textContent,'My test')
 await nodes.cfg.onchange({target:{files:[new File(['{"mods":{"saturation":{"enabled":false}},"other":3}'],'test.json')]}})
 nodes.save.onclick()
 assert.deepEqual(JSON.parse(await require('node:buffer').resolveObjectURL(url).text()),{mods:{saturation:{enabled:true}},other:3})
 await nodes.jars.onchange({target:{files:[new File(['bad'],'bad.jar')]}})
 assert.match(nodes.list.children[0].children[3].textContent,/Cannot read/)
 console.log('Passed package, metadata, settings export and invalid input checks')
}
test().catch(e=>{console.error(e);process.exitCode=1})
