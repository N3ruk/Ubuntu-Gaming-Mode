import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const steamUI = join(homedir(), '.local/share/Steam/steamui/sp.js');
const known = '4b818cd371388e06c66fe8c0bb592b7dfd4a6fb55eb56844d1b360b64aec3046';
const exec = promisify(execFile);
const volumeUiPins = [
  ['index.html', '7325dadf2f16349361afce42594330bf45483e6da89da20cc07b2c47af316bac'],
  ['library.js', '5dd451784ca44bde1a22450f32978270988247f5db8f2905111d0ea5657dea12'],
  ['chunk~5ad53110ba.js', '3478474b3bea5268fa431b36c25e0413620f718a33a7a20bf860484fa3dcf737'],
];
async function matchesUi(file, hash) {
  try {
    return createHash('sha256').update(await readFile(file)).digest('hex') === hash;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}
async function verifiedVolumeUi() {
  if (await matchesUi(steamUI, known)) return 'legacy';
  for (const [file, hash] of volumeUiPins) {
    if (!await matchesUi(join(steamUI, '..', file), hash)) return null;
  }
  return 'split-bundle';
}

// PulseAudio port type HDMI (10) also covers many DisplayPort sinks.
// For an unclassified port, require a digital default sink and valid DP ELD
// on its own ALSA card, not merely a connected display.
function isDisplayPortELD(s) {
  return /^monitor_present\s+1\s*$/m.test(s) &&
    /^eld_valid\s+1\s*$/m.test(s) &&
    /^connection_type[ \t]+DisplayPort[ \t]*$/mi.test(s);
}

async function defaultIsDisplayPort() {
  try {
    const {stdout} = await exec('/usr/bin/wpctl', ['inspect', '@DEFAULT_AUDIO_SINK@'], {timeout: 1000});
    const card = stdout.match(/^[ \t*]*alsa\.card = "(\d+)"$/m)?.[1];
    if (!card || !/^[ \t*]*device\.profile\.name = "hdmi-[^"]+"$/m.test(stdout)) return false;
    const dir = '/proc/asound/card' + card;
    const files = (await readdir(dir)).filter(n => /^eld#\d+\.\d+$/.test(n));
    const eld = (await Promise.allSettled(files.map(n => readFile(join(dir, n), 'utf8'))))
      .filter(x => x.status === 'fulfilled').map(x => x.value);
    const valid = eld.filter(s => /^monitor_present\s+1\s*$/m.test(s) && /^eld_valid\s+1\s*$/m.test(s));
    return valid.length === 1 && isDisplayPortELD(valid[0]);
  } catch { return false; }
}
const expression = "((dp)=>{if(globalThis.__ugmVolumeFix)globalThis.__ugmVolumeFix.until=0;const a=SteamClient.System.Audio;if(globalThis.__ugmVolTrial)globalThis.__ugmVolTrial.until=0;const old=globalThis.__ugmDigitalVolumeFix;if(old){old.until=Date.now()+10000;old.dp=dp;return \"renewed\"}if(typeof a?.RegisterForVolumeButtonPressed!==\"function\")return \"unavailable\";const s={dp,until:Date.now()+10000,last:0,busy:false,events:[]};globalThis.__ugmDigitalVolumeFix=s;a.RegisterForVolumeButtonPressed(async up=>{const now=Date.now();if(now>s.until||typeof up!==\"boolean\"||s.busy||now-s.last<70)return;s.last=now;s.busy=true;try{const d=await a.GetDevices();const o=d.vecDevices.find(x=>x.id===d.activeOutputDeviceId&&x.bHasOutput&&(x.eConnectorType===10||(x.eConnectorType===0&&x.bIsDefaultOutputDevice&&s.dp))&&!x.bHdmiCecActive);if(!o||!Number.isFinite(o.flOutputVolume)||Date.now()>s.until)return;const v=Math.max(0,Math.min(1,o.flOutputVolume+(up ? .03 : -.03)));await a.SetDeviceVolume(o.id,1,v);if(s.events.length<100)s.events.push({up,from:o.flOutputVolume,to:v})}catch(e){if(s.events.length<100)s.events.push({error:String(e)})}finally{s.busy=false}});return \"installed\"})";
// Repair only Steam's native SHOW_KEYBOARD chord, not text-field activation.
const keyboard = `(() => {
  const prior = globalThis.__ugmKeyboardFix;
  if (prior) { prior.until = Date.now() + 10000; return; }
  const input = globalThis.SteamClient?.Input;
  if (typeof input?.RegisterForUserKeyboardMessages !== 'function') return;
  const state = { until: Date.now() + 10000, last: 0, fixes: 0 };
  globalThis.__ugmKeyboardFix = state;
  function manager() {
    const windows = globalThis.SteamUIStore?.m_WindowStore?.SteamUIWindows;
    return windows?.length === 1 ? windows[0].VirtualKeyboardManager : null;
  }
  input.RegisterForUserKeyboardMessages(event => {
    const now = Date.now();
    if (now > state.until || !event?.bChordInvoked || now - state.last < 220) return;
    state.last = now;
    const k = manager();
    if (k?.IsShowingVirtualKeyboard?.Value !== false) return;
    setTimeout(() => {
      if (Date.now() > state.until || manager() !== k || k.IsShowingVirtualKeyboard.Value !== false) return;
      k.SetDismissOnEnterKey(true);
      k.SetVirtualKeyboardVisible();
      if (k.IsShowingVirtualKeyboard.Value) state.fixes++;
    }, 90);
  });
})()`;
let lastStatus;
function status(value) {
  if (value !== lastStatus) console.log(value);
  lastStatus = value;
}
async function evaluate(url, dp, legacyKeyboard) {
  const ws = new WebSocket(url);
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('CDP timeout')), 2200);
      ws.onopen = () => ws.send(JSON.stringify({id: 1, method: 'Runtime.evaluate',
        params: {expression: (legacyKeyboard ? keyboard + "; " : "") + expression + (dp ? "(true)" : "(false)"), returnByValue: true}}));
      ws.onmessage = ({data}) => {
        const response = JSON.parse(data);
        if (response.id !== 1) return;
        clearTimeout(timer);
        if (response.error || response.result?.exceptionDetails) reject(Error('CDP evaluation failed'));
        else resolve(response.result?.result?.value);
      };
      ws.onerror = () => { clearTimeout(timer); reject(Error('CDP unavailable')); };
    });
  } finally { ws.close(); }
}
for (;;) {
  try {
    const profile = await verifiedVolumeUi();
    if (!profile) status('Steam build not verified; correction inactive.');
    else {
      const res = await fetch('http://127.0.0.1:8080/json/list', {signal: AbortSignal.timeout(1500), redirect:'error'});
      const pages = await res.json();
      const p = pages.find(p => p.type === 'page' && p.title === 'SharedJSContext' && p.url.startsWith('https://steamloopback.host/'));
      const url = p?.webSocketDebuggerUrl;
      if (!/^ws:\/\/127\.0\.0\.1:8080\/devtools\/page\/[A-Fa-f0-9]+$/.test(url ?? '')) status('Waiting for Steam UI.');
      else {
        const result = await evaluate(url, await defaultIsDisplayPort(), profile === 'legacy');
        status(result === 'installed' || result === 'renewed' ? 'Steam HDMI/DisplayPort volume shortcut correction active.' : 'Waiting for Steam audio API.');
      }
    }
  } catch { status('Waiting for Steam UI.'); }
  await sleep(3500);
}
