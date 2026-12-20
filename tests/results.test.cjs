const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const component = ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src/ScanResults.tsx'),'utf8'),{
  fileName:'ScanResults.tsx', compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
});
const context={require,exports:{}};
vm.runInNewContext(component.outputText,context);
const result = r => renderToStaticMarkup(React.createElement(context.exports.default,{
  reports:[{path:'example.exe',...r}],busy:false,quarantine:()=>{}
}));
test('a completed no-match EXE scan is visibly distinct from failures and old sample scans',()=>{
  const text=result({status:'complete',bytesScanned:12,format:'Windows PE executable (x64)',sha256:'abc',risk:'no_matches'});
  assert.match(text,/SCANNED/);assert.match(text,/12 bytes checked/);
  assert.match(text,/Safety unverified/);assert.doesNotMatch(text,/UNKNOWN/);
  const old=result({risk:'unknown',sha256:'abc'});
  assert.match(old,/limited coverage/);assert.doesNotMatch(old,/UNKNOWN/);
  for (const [status,label] of [['error','READ ERROR'],['excluded','SKIPPED']]){
    const html=result({risk:'unassessed',error:'example reason',status});
    assert.ok(html.includes(label));assert.match(html,/example reason/);
    assert.doesNotMatch(html,/No matching indicators|Quarantine|SCANNED/);
  }
  assert.match(result({status:'complete',risk:'review',indicators:['indicator']}),/REVIEW/);
});
test('archive warnings remain visible and searchable separately from matching indicators',()=>{
  const item={path:'mod.jar',status:'complete',risk:'no_matches',archive:{
    partial:true,checked:2,skipped:1,details:['extra.jar: nested archive, raw bytes only'],matches:[]}};
  const html=result(item);
  assert.match(html,/PARTIAL/);assert.match(html,/extra.jar/);assert.doesNotMatch(html,/>SCANNED</);
  const filter=context.exports.includesResult;
  assert.equal(filter(item,'Archives','MOD'),true);
  assert.equal(filter(item,'Findings',''),false);
  assert.equal(filter(item,'Partial / skipped',''),true);
  assert.equal(filter({...item,risk:'review',indicators:['Login data']},'Findings','login'),true);
  assert.equal(filter(item,'All','missing'),false);
});
