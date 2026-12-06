import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { publishApple } from './apple.mjs';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const env = { ASC_KEY_ID: 'key', ASC_ISSUER_ID: 'issuer', ASC_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const bundleId = 'test.bundle';
const groupId = 'IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE';
const imageType = 'appAssetLibraryImages';
const placementType = 'appAssetLibraryPlacements';
const catalog = {
  imageSpecs: [{ specId: 'spec', dimensions: { minWidth: 1320, maxWidth: 1320, minHeight: 2868, maxHeight: 2868 },
    mimeTypes: ['image/png'], maxFileSize: 100000 }],
  placementTypes: [{ placementTypeId: 'APP_SCREENSHOT', specMappings: [{ placementGroupId: groupId, specs: ['spec'] }] }],
  placementProfileGroups: [{ placementProfileGroupId: groupId, displayClassId: 'display' }],
  displayClasses: [{ displayClassId: 'display', deviceFamily: 'IPHONE', screenDimensions: ['6.9'] }],
  features: [{ featureId: 'APP_STORE_VERSIONS', placementPolicies: [{ placementType: 'APP_SCREENSHOT',
    groupLimits: [{ groupIds: [groupId], maxCount: 2 }] }] }],
};

function resource(id, attributes) { return { id, attributes }; }
function screenshot(id, imageId) {
  return { id, attributes: { placementType: 'APP_SCREENSHOT', state: 'PARENT_PREPARE_FOR_SUBMISSION' }, relationships: { image: { data: { type: imageType, id: imageId } } } };
}

async function scenario(t) {
  const dir = await mkdtemp(join(tmpdir(), 'store-apple-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = [];
  const expectedBytes = [];
  for (const index of [1, 2]) {
    const bytes = Buffer.alloc(32, index);
    Buffer.from('89504e470d0a1a0a', 'hex').copy(bytes);
    bytes.write('IHDR', 12);
    bytes.writeUInt32BE(1320, 16);
    bytes.writeUInt32BE(2868, 20);
    const path = join(dir, index + '.png');
    await writeFile(path, bytes);
    files.push({ path, width: 1320, height: 2868, mimeType: 'image/png', size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex') });
    expectedBytes.push(bytes);
  }
  const groups = [{ locale: 'fr-FR', device: 'iphone', files }];
  const mock = {
    versionState: 'PREPARE_FOR_SUBMISSION', imageState: 'PREPARE_FOR_SUBMISSION', log: [], assets: [], uploaded: new Map(),
    placements: [resource('preview', { placementType: 'APP_PREVIEW' }), screenshot('old', 'old-image')],
  };
  let counter = 0;
  const apiFetch = async (url, options) => {
    url = new URL(url);
    const method = options.method;
    const path = url.pathname;
    mock.log.push([method, path]);
    const json = data => Response.json({ data });
    if (url.origin === 'https://upload.apple.test') {
      assert.equal(options.headers.Authorization, undefined);
      assert.equal(options.headers['content-type'], 'image/png');
      const [id, index] = path.slice(1).split('/');
      const parts = mock.uploaded.get(id) || [];
      parts[Number(index)] = Buffer.from(options.body);
      mock.uploaded.set(id, parts);
      return new Response(null, { status: 200 });
    }
    assert.equal(url.origin, 'https://api.appstoreconnect.apple.com');
    const [header, claims, signature] = options.headers.Authorization.slice(7).split('.');
    assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'appstoreconnect-v1');
    assert(verify('sha256', Buffer.from(header + '.' + claims), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
    const data = options.body && JSON.parse(options.body).data;
    if (method === 'GET' && path === '/v1/apps') {
      assert.equal(url.searchParams.get('filter[bundleId]'), bundleId);
      return json([resource('app', { bundleId })]);
    }
    if (path === '/v1/apps/app/appStoreVersions') {
      return json([resource('draft', { platform: 'IOS', versionString: '1.2', appVersionState: mock.versionState })]);
    }
    if (path === '/v1/appStoreVersions/draft/appStoreVersionLocalizations') {
      return json([resource('loc', { locale: 'fr-FR' })]);
    }
    if (path === '/v1/apps/app/assetLibrary') return json(resource('library', {}));
    if (path === '/v1/appAssetLibraryRefData') return json([resource('reference', catalog)]);
    if (path === '/v1/appAssetLibraries/library/images') {
      return json(mock.assets.filter(a => a.attributes.referenceName === url.searchParams.get('filter[referenceName]')));
    }
    if (method === 'POST' && path === '/v1/appAssetLibraryImages') {
      assert.equal(data.relationships.assetLibrary.data.id, 'library');
      assert.equal(data.attributes.category, 'APP_SCREENSHOTS_AND_PREVIEWS');
      const id = 'image-' + ++counter;
      const operations = [0, 1].map(index => ({
        method: 'PUT', url: `https://upload.apple.test/${id}/${index}`, offset: index * 16, length: 16,
        requestHeaders: [{ name: 'content-type', value: 'image/png' }],
      }));
      const asset = resource(id, { ...data.attributes, uploadOperations: operations, state: 'AWAITING_UPLOAD' });
      mock.assets.push(asset);
      return json(asset);
    }
    if (path.startsWith('/v1/appAssetLibraryImages/')) {
      const asset = mock.assets.find(a => path.endsWith('/' + a.id));
      if (method === 'PATCH') {
        assert.deepEqual(data.attributes, { uploaded: true });
        assert.deepEqual(Buffer.concat(mock.uploaded.get(asset.id)), expectedBytes[Number(asset.attributes.fileName[0]) - 1]);
        asset.attributes.state = 'UPLOAD_COMPLETE';
      } else if (method === 'GET') {
        asset.attributes.state = mock.failFile === asset.attributes.fileName ? 'FAILED' : mock.imageState;
        asset.attributes.specId = 'spec';
      } else if (method === 'DELETE' && ['AWAITING_UPLOAD', 'FAILED'].includes(asset.attributes.state)) {
        mock.assets = mock.assets.filter(a => a.id !== asset.id);
        return new Response(null, { status: 204 });
      } else assert.fail('Unexpected image deletion or edit');
      return json(asset);
    }
    if (path === '/v1/appStoreVersionLocalizations/loc/placements') {
      assert.equal(url.searchParams.get('filter[placementGroup]'), groupId);
      assert.equal(url.searchParams.get('sort'), 'placementGroupPosition');
      return json(mock.placements);
    }
    if (method === 'POST' && path === '/v1/appAssetLibraryPlacements') {
      assert.equal(data.relationships.appStoreVersionLocalization.data.id, 'loc');
      assert.equal(data.attributes.placementGroup, groupId);
      assert(mock.placements.filter(p => p.attributes.placementType === 'APP_SCREENSHOT').length < 2);
      const placement = screenshot('placement-' + ++counter, data.relationships.image.data.id);
      if (mock.failPlacement) placement.attributes.state = 'FAILED';
      mock.placements.push(placement);
      return json(placement);
    }
    if (method === 'DELETE' && path.startsWith('/v1/appAssetLibraryPlacements/')) {
      assert.equal(mock.assets.filter(a => a.attributes.state === mock.imageState).length, 2);
      mock.placements = mock.placements.filter(p => !path.endsWith('/' + p.id));
      return new Response(null, { status: 204 });
    }
    if (method === 'POST' && path === '/v1/appAssetLibraryPlacementOrderingRequests') {
      assert.equal(data.relationships.appStoreVersionLocalization.data.id, 'loc');
      const ids = data.relationships.orderedPlacements.data.map(ref => {
        assert.equal(ref.type, placementType);
        return ref.id;
      });
      assert.equal(ids[0], 'preview');
      mock.placements = ids.map(id => mock.placements.find(p => p.id === id));
      return json(resource('order', {}));
    }
    assert.fail(`Unrecognised ${method} ${path}`);
  };
  mock.run = () => publishApple({ bundleId, groups, env, fetchImpl: apiFetch, log: () => {}, wait: async () => {} });
  return { mock, groups };
}

test('uploads signed chunks, waits for processing, preserves previews, reorders and reuses identical files', async t => {
  const { mock, groups } = await scenario(t);
  await mock.run();
  assert.deepEqual(mock.placements.slice(1).map(p => p.relationships.image.data.id), mock.assets.map(a => a.id));
  mock.log.length = 0;
  await mock.run();
  assert(mock.log.every(([method]) => method === 'GET'));
  groups[0].files.reverse();
  mock.log.length = 0;
  await mock.run();
  assert.deepEqual(mock.log.filter(([method]) => method !== 'GET'), [['POST', '/v1/appAssetLibraryPlacementOrderingRequests']]);
  assert.equal(mock.placements[0].id, 'preview');
});

test('processing failure preserves every existing screenshot placement', async t => {
  const { mock } = await scenario(t);
  mock.failFile = '2.png';
  await assert.rejects(mock.run, /2\.png: FAILED/);
  assert.deepEqual(mock.placements.map(p => p.id), ['preview', 'old']);
  assert(!mock.log.some(([method, path]) => method !== 'GET' && path.includes('Placement')));
  mock.failFile = null;
  mock.log.length = 0;
  await mock.run();
  assert.equal(mock.assets.length, 2);
  assert.equal(mock.log.filter(([method, path]) => method === 'POST' && path === '/v1/appAssetLibraryImages').length, 1);
});

test('preflights all locales and rejects a published version before writing', async t => {
  const { mock, groups } = await scenario(t);
  groups.push({ ...groups[0], locale: 'ja' });
  await assert.rejects(mock.run, /Add the ja localization/);
  assert(mock.log.every(([method]) => method === 'GET'));
  mock.versionState = 'READY_FOR_DISTRIBUTION';
  await assert.rejects(mock.run, /Expected one editable iOS version/);
  assert(mock.log.every(([method]) => method === 'GET'));
});

test('accepts the COMPLETE asset state and recovers a failed placement without removing an existing screenshot first', async t => {
  const { mock } = await scenario(t);
  mock.imageState = 'COMPLETE';
  mock.failPlacement = true;
  await assert.rejects(mock.run, /App Store placement .*FAILED/);
  assert(mock.placements.some(p => p.id === 'old'));
  mock.failPlacement = false;
  mock.log.length = 0;
  await mock.run();
  assert.equal(mock.assets.length, 2);
  assert(!mock.log.some(([method, path]) => method === 'POST' && path === '/v1/appAssetLibraryImages'));
  assert.deepEqual(mock.placements.slice(1).map(p => p.relationships.image.data.id), mock.assets.map(a => a.id));
});
