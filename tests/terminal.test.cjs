const test = require('node:test');
const assert = require('node:assert/strict');
const {report,parseConnections,installTerminal,advisories} = require('../electron/terminal.cjs');
test('restrict external reports',()=>{
  for (const bad of ['127.0.0.1','192.168.1.2','10.1.1.1','100.64.0.1','a.local','a.b/c','https://foo.org','user@host.org','foo.org?test','::1','zz','x.com\n',null])
    assert.equal(report(bad),null);
  assert.ok(report('8.8.8.8').endsWith('/ip-address/8.8.8.8'));
  assert.ok(report('A'.repeat(64)).endsWith('/file/'+'a'.repeat(64)));
  assert.equal(report('EXAMPLE.org'),'https://www.virustotal.com/gui/domain/example.org');
});
test('confirmation and frame checks',async()=>{
  let handler, response=0, opened=[];
  const sender={mainFrame:{}}, event={sender,senderFrame:sender.mainFrame};
  installTerminal({ipcMain:{handle:(_,fn)=>handler=fn},shell:{openExternal:url=>opened.push(url)},
    dialog:{showMessageBox:async()=>({response})}},()=>({webContents:sender,isDestroyed:()=>false}));
  await assert.rejects(handler({...event,senderFrame:{}},'report','example.org'));
  await handler(event,'report','example.org');
  assert.equal(opened.length,0);
  response=1;
  await handler(event,'report','example.org');
  assert.deepEqual(opened,['https://www.virustotal.com/gui/domain/example.org']);
});
test('read established sockets only',()=>{
  assert.deepEqual(parseConnections(' TCP 10.0.0.1:12 192.0.2.1:443 ESTABLISHED 31\r\n TCP [::1]:45 [::1]:46 ESTABLISHED 45\n TCP 0.0.0.0:80 0.0.0.0:0 LISTENING 4'),['PID 31  192.0.2.1:443','PID 45  [::1]:46']);
});
test('feed handles sorting, invalid data and outages',async()=>{
  const vulnerabilities=[1,3,2].map(n=>({dateAdded:'2026-01-0'+n,cveID:'CVE-2026-1234',vulnerabilityName:'Sample'}));
  const result=await advisories(async()=>({ok:true,json:async()=>({vulnerabilities:[null,...vulnerabilities]})}));
  assert.match(result[0],/^2026-01-03/);
  await assert.rejects(advisories(async()=>({ok:false})));
});
