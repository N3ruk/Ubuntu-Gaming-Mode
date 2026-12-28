import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { STEAM_ROOT, SUPPORTED_BUILD, SUPPORTED_SP_SHA256 } from './backend.mjs';

// Enrolled on 2026-11-01 while the live client reported SUPPORTED_BUILD.
// .installed files are inventories, NOT version metadata. A cached server
// manifest cannot establish the installed version either.
export const PINNED_FILES = Object.freeze({
  'steamui/sp.js': SUPPORTED_SP_SHA256,
  'linux64/steamclient.so': '3e32119f473cb9c2615e1b282da8498b9986378e8b71537a4aed9f77e7b797e0',
  'ubuntu12_32/steam': 'f3bdb267eeea0b588d46bc395621b6518d63f2440f70727a02b21451478fa15c',
});

export async function verifyPinnedBuild(root = STEAM_ROOT, pins = PINNED_FILES) {
  for (const [relativePath, expected] of Object.entries(pins)) {
    const hash = createHash('sha256');
    for await (const part of createReadStream(path.join(root, relativePath))) hash.update(part);
    if (hash.digest('hex') !== expected) throw Error(`Steam ha cambiado: huella no compatible (${relativePath})`);
  }
  return SUPPORTED_BUILD;
}

// 2026-11-22: steamrt64 moved the active native client and added a separate
// recheck-types argument to ApplyUpdate. Keep the previously verified client.
export const BUILD_PROFILES = Object.freeze([
  { build: SUPPORTED_BUILD, applyContract: 'legacy', pins: PINNED_FILES },
  { build: 1794536281, applyContract: 'recheck', pins: Object.freeze({
    'steamui/sp.js': '4b818cd371388e06c66fe8c0bb592b7dfd4a6fb55eb56844d1b360b64aec3046',
    'steamrt64/steamclient.so': 'dab8df0daa27ffa6594ef5d6bc8cf707f37990220628f1f249fb30f4d88ade91',
    'steamrt64/steam': 'bfe832f9f5883d3114425a53b7a170f11784508641a0ae407f237848fa33c387',
  }) },
  { build: 1797451042, applyContract: 'recheck', pins: Object.freeze({
    'steamui/index.html': '7325dadf2f16349361afce42594330bf45483e6da89da20cc07b2c47af316bac',
    'steamui/library.js': '5dd451784ca44bde1a22450f32978270988247f5db8f2905111d0ea5657dea12',
    'steamui/chunk~5ad53110ba.js': '3478474b3bea5268fa431b36c25e0413620f718a33a7a20bf860484fa3dcf737',
    'steamrt64/steam': '25e657055a37964fde86ec84048df7f694b5089c7a3751dad3e8aee6a1bcf5ff',
    'steamrt64/steamclient.so': '4df65bc625b14bdc14254bd9a7930d21a6df4e2c8fbd4e9b5f5a38e440cf1b54',
  }) },
]);

export async function verifyKnownBuild(root = STEAM_ROOT, profiles = BUILD_PROFILES) {
  for (const profile of profiles) {
    try {
      await verifyPinnedBuild(root, profile.pins);
      return { build: profile.build, applyContract: profile.applyContract };
    } catch (error) {
      if (error.code !== 'ENOENT' && !error.message.startsWith('Steam ha cambiado:')) throw error;
    }
  }
  throw Error('Steam ha cambiado: ningún perfil UI/cliente nativo verificado coincide');
}

// Keep the contract independent of bundle paths and build numbers. Preserve
// properties, keywords, literals and punctuation; allow minifier alias changes.
export const CONTRACT_METHODS = Object.freeze([
  'CheckForUpdates', 'CheckForUpdatesBatched', 'SetUpdateState',
  'GetAvailableTypes', 'GetRecheckUpdateTypes', 'ApplyUpdate',
]);
const RESERVED = new Set(('async await let const var new function this for of in if else return instanceof typeof void null true false try catch throw do while break continue switch case default delete yield class').split(' '));
function canonicalMethod(source) {
  const pattern = /(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|[$A-Z_a-z][$\w]*|\d+(?:\.\d+)?|===|!==|=>|==|!=|\?\.|\?\?|\+=|-=|\+\+|--|&&|\|\||<=|>=|\s+|./gs;
  const aliases = new Map();
  let property = false;
  const tokens = [];
  for (const token of source.match(pattern) ?? []) {
    if (/^\s+$/.test(token)) continue;
    if (!property && /^[$A-Z_a-z][$\w]{0,2}$/.test(token) && !RESERVED.has(token)) {
      if (!aliases.has(token)) aliases.set(token, aliases.size);
      tokens.push(['alias', aliases.get(token)]);
    } else tokens.push(token);
    property = token === '.' || token === '?.';
  }
  return tokens;
}
export function contractDigest(methods) {
  return createHash('sha256').update(JSON.stringify(CONTRACT_METHODS.map(name => canonicalMethod(methods[name])))).digest('hex');
}
export const RECHECK_CONTRACT = '1d0a7098394f9d5235b5a47909603e9fc0f912f08a0502079656b4f794abf406';

// This function runs read-only in Steam before any bridge or hook is installed.
export async function inspectUpdater(names) {
  const u = window.UpdateStore?.m_updater;
  const updates = SteamClient.Updates;
  return {
    build: (await SteamClient.System.GetSystemInfo()).nSteamVersion,
    ready: window.UpdateStore?.m_updater === u && !!u && !u.m_bUpdateStateForced && !u.m_spoofer &&
      [2, 4].includes(u.m_updateState?.state) &&
      Array.isArray(u.m_updateState.update_check_results) &&
      Array.isArray(u.m_updateState.update_apply_results) &&
      typeof updates?.CheckForUpdates === 'function' && typeof updates?.ApplyUpdates === 'function',
    methods: Object.fromEntries(names.map(name => [name,
      typeof u?.[name] === 'function' ? Function.prototype.toString.call(u[name]) : null])),
  };
}

export async function selectProfile(observed, root = STEAM_ROOT, expectedDigest = RECHECK_CONTRACT) {
  if (!observed.ready) throw Error('Esperando a que el actualizador de Steam esté listo e inactivo');
  const build = observed.build;
  if (!Number.isSafeInteger(build) || build < 0) throw Error('Versión de Steam no disponible');
  if (build > 0 && CONTRACT_METHODS.every(name => typeof observed.methods?.[name] === 'string' &&
      !/[\r\n\u2028\u2029]/.test(observed.methods[name])) &&
      contractDigest(observed.methods) === expectedDigest) {
    return { build, applyContract: 'recheck', expectedMethods: observed.methods, verifiedBuild: null };
  }
  const known = await verifyKnownBuild(root, BUILD_PROFILES.filter(p => build === 0 || p.build === build));
  return { ...known, verifiedBuild: known.build };
}
