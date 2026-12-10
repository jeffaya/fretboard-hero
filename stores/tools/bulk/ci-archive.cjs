const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { selection, shotsFor, sceneIdsFor, imageCounts } = require('../bulk.cjs');
const { listingKey } = require('./ci-plan.cjs');
const { jobsFor, playUploadDevices } = require('../publish/jobs.cjs');

function assemble({ directory, options, matrix, commit, tracked }) {
  const devices = new Map(options.devices.map(device => [device.id, device]));
  const remaining = new Set(options.listings.flatMap(listing =>
    options.devices.map(device => listingKey(listing) + '/' + device.id)));
  const byLocale = new Map();
  for (const shard of matrix.include) {
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'batch-' + shard.id + '.json'), 'utf8'));
    if (manifest.commit !== commit) throw Error('Unexpected capture commit in batch ' + shard.id);
    for (const group of manifest.groups) {
      const listing = listingKey(group);
      const key = listing + '/' + group.device;
      if (!shard.listings.includes(listing) || !remaining.delete(key)) throw Error('Duplicate or unexpected gallery: ' + key);
      const prefix = 'stores/google-play/' + listing;
      const sceneIds = sceneIdsFor(group.device);
      if (group.frames.length !== sceneIds.length) throw Error('Incomplete gallery: ' + key);
      for (const [index, scene] of sceneIds.entries()) {
        const frame = group.frames[index];
        const [expected] = shotsFor(prefix, scene, [devices.get(group.device)], tracked);
        if (frame.scene !== scene || frame.file !== expected.file) throw Error('Unexpected capture path: ' + expected.file);
        const target = path.join(directory, expected.file);
        const file = fs.statSync(target);
        if (!file.isFile() || !file.size) throw Error('Missing capture: ' + expected.file);
        if (scene === 'feature-graphic' && frame.sha256 !== createHash('sha256').update(fs.readFileSync(target)).digest('hex')) {
          throw Error('Feature graphic checksum mismatch: ' + expected.file);
        }
      }
      if (!byLocale.has(group.locale)) byLocale.set(group.locale, { groups: [], batches: new Map() });
      const output = byLocale.get(group.locale);
      output.groups.push(group);
      output.batches.set(shard.id, manifest.seconds);
    }
  }
  if (remaining.size) throw Error('Missing galleries: ' + [...remaining].join(', '));

  for (const [locale, { groups, batches }] of byLocale) {
    const manifest = {
      commit, listings: new Set(groups.map(group => group.instrument)).size,
      ...imageCounts(groups),
      batchSeconds: Object.fromEntries(batches), groups,
    };
    fs.writeFileSync(path.join(directory, 'manifest-' + locale + '.json'), JSON.stringify(manifest, null, 2) + '\n');
  }
  for (const shard of matrix.include) fs.unlinkSync(path.join(directory, 'batch-' + shard.id + '.json'));
  const groups = [...byLocale.values()].flatMap(batch => batch.groups
    .filter(group => playUploadDevices.includes(group.device))
    .map(group => ({ ...group, provider: 'google-play' })));
  return { include: jobsFor(groups) };
}

if (require.main === module) {
  const tracked = new Set(execFileSync('git', ['ls-files','-z','--','stores/google-play'], {
    cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  }).split('\0'));
  const matrix = assemble({ directory: process.argv[2], options: selection([]), matrix: JSON.parse(process.env.GALLERY_MATRIX),
    commit: process.env.GITHUB_SHA, tracked });
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'publish_matrix=' + JSON.stringify(matrix) + '\n');
}
module.exports = { assemble };
