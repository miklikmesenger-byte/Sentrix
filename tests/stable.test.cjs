const {test}=require('node:test');
const assert=require('node:assert/strict');
const {checkStableFeed}=require('../scripts/check-stable-feed.cjs');
const {version}=require('../package.json');
test('the 4.3.0 GitHub provider resolves the stable installer even with a newer preview in the feed',async()=>{
  const path='Sentrix-Eclipse-Setup-'+version+'-x64.exe';
  const sha512='fixture';
  const metadata={version,path,sha512,files:[{url:path,sha512}]};
  const info=await checkStableFeed(JSON.stringify(metadata));
  assert.equal(info.tag,'v'+version);
  await assert.rejects(checkStableFeed(JSON.stringify({...metadata,version:version+'-dev.1'})));
  await assert.rejects(checkStableFeed(JSON.stringify({...metadata,files:[{url:'other.exe',sha512}]})));
});
