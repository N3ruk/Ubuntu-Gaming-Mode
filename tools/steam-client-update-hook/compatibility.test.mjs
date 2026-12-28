import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { verifyPinnedBuild, verifyKnownBuild, BUILD_PROFILES, PINNED_FILES, CONTRACT_METHODS, contractDigest, selectProfile } from './compatibility.mjs';
import { SUPPORTED_BUILD } from './backend.mjs';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'ugm-update-pins-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const pins = {};
  for (const name of Object.keys(PINNED_FILES)) {
    await fs.mkdir(path.dirname(path.join(root,name)),{recursive:true});
    const content = 'fixture '+name;
    await fs.writeFile(path.join(root,name),content);
    pins[name] = createHash('sha256').update(content).digest('hex');
  }
  return {root,pins};
}
test('Only the complete known UI/native/bootstrap file set yields a verified build', async t => {
  const {root,pins}=await fixture(t);
  assert.equal(await verifyPinnedBuild(root,pins),SUPPORTED_BUILD);
  await assert.rejects(verifyPinnedBuild(root),/huella no compatible/);
});
test('Every changed native/UI/bootstrap file is rejected, even if the other files match', async t => {
  for (const name of Object.keys(PINNED_FILES)) {
    const {root,pins}=await fixture(t);
    await fs.appendFile(path.join(root,name),'changed');
    await assert.rejects(verifyPinnedBuild(root,pins),/huella no compatible/);
  }
});
test('Missing client file fails closed, not a version-zero bypass', async t => {
  const {root,pins}=await fixture(t);
  await fs.rename(path.join(root,'linux64/steamclient.so'),path.join(root,'linux64/moved.so'));
  await assert.rejects(verifyPinnedBuild(root,pins),{code:'ENOENT'});
});

test('Build registry selects only one complete matching profile and retains the old client', async t => {
  const {root,pins}=await fixture(t);
  const profiles=[{build:SUPPORTED_BUILD,applyContract:'legacy',pins:PINNED_FILES},
    {build:1794536281,applyContract:'recheck',pins}];
  assert.deepEqual(await verifyKnownBuild(root,profiles),{build:1794536281,applyContract:'recheck'});
  await fs.appendFile(path.join(root,'steamui/sp.js'),'changed');
  await assert.rejects(verifyKnownBuild(root,profiles),/ningún perfil/);
  assert.equal(BUILD_PROFILES[0].build,SUPPORTED_BUILD);
});

test('Split Steam UI no longer needs sp.js but requires every UI and native pin', async t => {
  const {root}=await fixture(t);
  const known=BUILD_PROFILES.find(p=>p.build===1797451042);
  assert.equal(known?.applyContract,'recheck');
  const required=[
    'steamui/index.html', 'steamui/library.js', 'steamui/chunk~5ad53110ba.js',
    'steamrt64/steam', 'steamrt64/steamclient.so',
  ];
  assert.deepEqual(Object.keys(known.pins).sort(),required.slice().sort());
  await fs.unlink(path.join(root,'steamui/sp.js'));
  const pins={};
  for (const name of required) {
    const file=path.join(root,name);
    const content='split fixture '+name;
    await fs.mkdir(path.dirname(file),{recursive:true});
    await fs.writeFile(file,content);
    pins[name]=createHash('sha256').update(content).digest('hex');
  }
  const profiles=[...BUILD_PROFILES.filter(p=>p!==known),{...known,pins}];
  assert.deepEqual(await verifyKnownBuild(root,profiles),{build:1797451042,applyContract:'recheck'});
  for (const name of required) {
    const file=path.join(root,name);
    await fs.appendFile(file,'changed');
    await assert.rejects(verifyKnownBuild(root,profiles),/ningún perfil/);
    await fs.writeFile(file,'split fixture '+name);
  }
});

function sampleMethods(alias = 'a') {
  return Object.fromEntries(CONTRACT_METHODS.map(name =>
    [name, `${name}(${alias}){return SteamClient.Updates?.${name}(${alias},1);` + '}']));
}
test('A later reported build with the same contract works without installed-file pins', async t => {
  const {root}=await fixture(t);
  const methods=sampleMethods('mN');
  const digest=contractDigest(sampleMethods('e'));
  const profile=await selectProfile({build:1799999999,ready:true,methods},root,digest);
  assert.deepEqual(profile,{build:1799999999,applyContract:'recheck',expectedMethods:methods,verifiedBuild:null});
});
test('Changes in method behavior do not pass as minifier renames', async t => {
  const {root}=await fixture(t);
  const baseline=sampleMethods();
  const digest=contractDigest(baseline);
  for (const apply of [baseline.ApplyUpdate.replace(',1',',2'),
    baseline.ApplyUpdate.replace('.ApplyUpdate(','.Unexpected('),
    baseline.ApplyUpdate.replace('return','throw'),
    baseline.ApplyUpdate.replace('return ','return\n')]) {
    const methods={...baseline,ApplyUpdate:apply};
    await assert.rejects(selectProfile({build:1799999999,ready:true,methods},root,digest),/ningún perfil/);
  }
});
test('A matching contract waits for readiness and cannot guess a zero/invalid build', async t => {
  const {root}=await fixture(t);
  const methods=sampleMethods(), digest=contractDigest(methods);
  await assert.rejects(selectProfile({build:1799999999,ready:false,methods},root,digest),/listo e inactivo/);
  await assert.rejects(selectProfile({build:0,ready:true,methods},root,digest),/ningún perfil/);
  await assert.rejects(selectProfile({build:null,ready:true,methods},root,digest),/no disponible/);
});
