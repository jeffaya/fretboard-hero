import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import play from '../../../scripts/google-play/publish.cjs';
import { publishGoogle } from './google.mjs';

const packageName = 'com.guitar.fretboardhero';
const edits = '/androidpublisher/v3/applications/' + packageName + '/edits';
const edit = edits + '/test-edit';
const phone = edit + '/listings/fr-FR/phoneScreenshots';
const feature = edit + '/listings/en-US/featureGraphic';
const commit = edit + ':commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mP4z/AfAAQAAf8c9+lcAAAAAElFTkSuQmCC', 'base64');
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAB//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJABLL7/2Q==', 'base64');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function imageGroups(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'play-images-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = [path.join(dir, 'a.png'), path.join(dir, 'b.jpg')];
  await Promise.all([writeFile(files[0], png), writeFile(files[1], jpeg)]);
  return [
    { locale: 'fr-FR', type: 'phoneScreenshots', files },
    { locale: 'en-US', type: 'featureGraphic', files: [files[0]] }
  ];
}

// Match every call, including order, so unintended mutations on any other group fail.
async function run(groups, expected, publish = request => publishGoogle({ packageName, groups, request, log() {} })) {
  const calls = [...expected];
  const request = async (method, endpoint, body, mime) => {
    const [expectedMethod, expectedEndpoint, response] = calls.shift() || [];
    assert.equal(method, expectedMethod);
    assert.equal(endpoint, expectedEndpoint);
    if (response instanceof Error) throw response;
    return typeof response === 'function' ? response(body, mime) : response;
  };
  try {
    return await publish(request);
  } finally {
    assert.equal(calls.length, 0, 'Expected Google Play requests were not made');
  }
}

const open = [
  ['POST', edits, { id: 'test-edit' }],
  ['GET', edit + '/listings', { listings: [{ language: 'en-US' }, { language: 'fr-FR' }] }]
];
const pngImage = { sha256: sha256(png) };
const jpegImage = { sha256: sha256(jpeg) };
const upload = (endpoint, bytes, contentType) => ['POST', '/upload' + endpoint + '?uploadType=media', (body, mime) => {
  assert.deepEqual(body, bytes);
  assert.equal(mime, contentType);
  return { image: { sha256: sha256(body) } };
}];

test('ordered gallery replacement and unchanged feature graphic share a single validated edit', async t => {
  const groups = await imageGroups(t);
  const result = await run(groups, [
    ...open,
    ['GET', phone, { images: [jpegImage, pngImage] }],
    ['DELETE', phone, {}],
    upload(phone, png, 'image/png'), upload(phone, jpeg, 'image/jpeg'),
    ['GET', phone, { images: [pngImage, jpegImage] }],
    ['GET', feature, { images: [pngImage] }],
    ['POST', edit + ':validate', {}], ['POST', commit, {}]
  ]);
  assert.deepEqual(result, { changed: 1, unchanged: 1, committed: true });
  const retry = await run(groups, [
    ...open,
    ['GET', phone, { images: [pngImage, jpegImage] }],
    ['GET', feature, { images: [pngImage] }], ['DELETE', edit, {}]
  ]);
  assert.deepEqual(retry, { changed: 0, unchanged: 2, committed: false });
});

test('a later failed upload discards staged changes across all locales', async t => {
  const groups = await imageGroups(t);
  await assert.rejects(run(groups, [
    ...open, ['GET', phone, {}], upload(phone, png, 'image/png'), upload(phone, jpeg, 'image/jpeg'),
    ['GET', phone, { images: [pngImage, jpegImage] }],
    ['GET', feature, { images: [jpegImage] }], ['DELETE', feature, {}],
    ['POST', '/upload' + feature + '?uploadType=media', { image: jpegImage }], ['DELETE', edit, {}]
  ]), /en-US\/featureGraphic: Upload checksum mismatch/);
});

test('verifies the image list after uploads and rejects a Play no-op', async t => {
  const [group] = await imageGroups(t);
  await assert.rejects(run([group], [
    ...open, ['GET', phone, {}], upload(phone, png, 'image/png'), upload(phone, jpeg, 'image/jpeg'),
    ['GET', phone, {}], ['DELETE', edit, {}]
  ]), /expected ordered image set/);
});

test('a release in review is preserved on commit conflict', async t => {
  const [, group] = await imageGroups(t);
  await assert.rejects(run([group], [
    ...open, ['GET', feature, {}], upload(feature, png, 'image/png'), ['GET', feature, { images: [pngImage] }],
    ['POST', edit + ':validate', {}], ['POST', commit, Error('Changes already in review')], ['DELETE', edit, {}]
  ]), /already in review/);
});

test('checks every selected file before opening an edit', async t => {
  const groups = await imageGroups(t);
  await assert.rejects(run([groups[0], { ...groups[1], files: ['/missing/banner.png'] }], []), /ENOENT/);
  await assert.rejects(run([{ ...groups[0], files: [] }], []), /expected 2–8/);
});

for (const instrument of ['guitar', 'bass', 'ukulele']) {
  test('publishes the missing pt-BR listing and ordered screenshots for ' + instrument, async t => {
    const [mobile, banner] = await imageGroups(t);
    const groups = [{ ...mobile, locale: 'pt-BR' }, { ...banner, locale: 'pt-BR' }, banner];
    const appId = 'com.' + instrument + '.fretboardhero';
    const base = '/androidpublisher/v3/applications/' + appId + '/edits';
    const editPath = base + '/test-edit';
    const listing = editPath + '/listings/pt-BR';
    const screenshots = listing + '/phoneScreenshots';
    const readme = await readFile(new URL('../../google-play/' + instrument + '/pt-BR/README.md', import.meta.url), 'utf8');
    const fields = readme.replaceAll('\r\n', '\n').split('```text\n').slice(1).map(block => block.split('\n```')[0]);
    assert.equal(fields.length, 3);
    const [title, shortDescription, fullDescription] = fields;
    const result = await run(groups, [
      ['POST', base, { id: 'test-edit' }],
      ['GET', editPath + '/listings', { listings: [{ language: 'en-US' }, { language: 'pt-PT' }] }],
      ['PUT', listing, body => {
        assert.deepEqual(body, { language: 'pt-BR', title, shortDescription, fullDescription });
        return body;
      }],
      ['GET', screenshots, {}], upload(screenshots, png, 'image/png'), upload(screenshots, jpeg, 'image/jpeg'),
      ['GET', screenshots, { images: [pngImage, jpegImage] }],
      ['GET', listing + '/featureGraphic', { images: [pngImage] }],
      ['GET', editPath + '/listings/en-US/featureGraphic', { images: [pngImage] }],
      ['POST', editPath + ':validate', {}], ['POST', editPath + ':commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW', {}]
    ], request => publishGoogle({ packageName: appId, groups, request, log() {} }));
    assert.equal(result.committed, true);
  });
}

test('commits a newly created translation when its image hashes are already current', async t => {
  const [mobile] = await imageGroups(t);
  const listing = edit + '/listings/pt-BR';
  const result = await run([{ ...mobile, locale: 'pt-BR' }], [
    ...open, ['PUT', listing, body => body],
    ['GET', listing + '/phoneScreenshots', { images: [pngImage, jpegImage] }],
    ['POST', edit + ':validate', {}], ['POST', commit, {}]
  ]);
  assert.equal(result.committed, true);
});

test('discards the edit when Play rejects the translation or returns different listing text', async t => {
  const [mobile] = await imageGroups(t);
  const listing = edit + '/listings/pt-BR';
  const groups = [{ ...mobile, locale: 'pt-BR' }];
  await assert.rejects(run(groups, [
    ...open, ['PUT', listing, Error('Play rejected the title')], ['DELETE', edit, {}]
  ]), /Play rejected the title/);
  await assert.rejects(run(groups, [
    ...open, ['PUT', listing, body => ({ ...body, shortDescription: 'different' })], ['DELETE', edit, {}]
  ]), /pt-BR/);
});

test('rechecks prepared inventory digests before opening the Play edit', async t => {
  const [, group] = await imageGroups(t);
  group.files = [{ path: group.files[0], ...jpegImage }];
  await assert.rejects(run([group], []), /differs from the validated inventory/);
  Object.assign(group.files[0], pngImage);
  await run([group], [...open, ['GET', feature, { images: [pngImage] }], ['DELETE', edit, {}]]);
});

test('shared Play client sends image MIME types and retains the existing bundle MIME type', async t => {
  const types = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.ok(Buffer.isBuffer(options.body));
    types.push(options.headers['Content-Type']);
    return new Response('{}');
  });
  const request = play.playClient('test-token');
  await request('POST', '/upload/image', jpeg, 'image/jpeg');
  await request('POST', '/upload/bundle', Buffer.alloc(1));
  assert.deepEqual(types, ['image/jpeg', 'application/octet-stream']);
});

const app = edits.slice(0, -'/edits'.length);
const releases = app + '/tracks/production/releases';
const bundle = Buffer.from('signed guitar AAB');
const artifact = { versionCode: 14, sha256: sha256(bundle) };
const review = state => ({ releaseName: '14 (1.1.4)', activeArtifacts: [{ versionCode: 14 }], releaseLifecycleState: state });

function runRelease(groups, expected, track = 'production') {
  return run(groups, expected, request => play.publish({
    appId: packageName, track, version: '1.1.4', code: '14', sha: 'a'.repeat(40), bundle, notes: [],
    imageGroups: groups.map(group => ({ appId: packageName, provider: 'google-play', ...group })), request
  }));
}

const releaseEdit = (previous = [], existing = []) => [
  ['GET', releases, { releases: previous }], open[0],
  ['GET', edit + '/tracks', { tracks: [] }], ['GET', edit + '/bundles', { bundles: existing }]
];
const stageRelease = [
  ['POST', '/upload' + edit + '/bundles?uploadType=media', artifact],
  ['PUT', edit + '/tracks/production', body => { assert.deepEqual(body.releases[0].versionCodes, ['14']); return {}; }]
];

test('one production edit commits the signed AAB, track and verified screenshots together', async t => {
  const [group] = await imageGroups(t);
  const result = await runRelease([group], [
    ...releaseEdit(), ...stageRelease, open[1],
    ['GET', phone, {}], upload(phone, png, 'image/png'), upload(phone, jpeg, 'image/jpeg'),
    ['GET', phone, { images: [pngImage, jpegImage] }], ['POST', edit + ':validate', {}], ['POST', commit, {}],
    ['GET', releases, { releases: [review('IN_REVIEW')] }]
  ]);
  assert.equal(result.ok, true);
  assert.match(result.message, /1 submitted, 0 already current/);
});

test('bad image contents roll back the staged production track and AAB', async t => {
  const [group] = await imageGroups(t);
  await assert.rejects(runRelease([group], [
    ...releaseEdit(), ...stageRelease, open[1], ['GET', phone, {}],
    ['POST', '/upload' + phone + '?uploadType=media', { image: jpegImage }], ['DELETE', edit, {}]
  ]), /checksum mismatch/);
});

test('an in-review retry verifies the galleries, preserving the review even when an image differs', async t => {
  const [group] = await imageGroups(t);
  const pending = [...releaseEdit([review('IN_REVIEW')], [artifact]), open[1]];
  const result = await runRelease([group], [
    ...pending, ['GET', phone, { images: [pngImage, jpegImage] }], ['DELETE', edit, {}]
  ]);
  assert.match(result.message, /Already submitted.*0 submitted, 1 already current/);
  await assert.rejects(runRelease([group], [
    ...pending, ['GET', phone, { images: [jpegImage, pngImage] }], ['DELETE', edit, {}]
  ]), /Retry after the review/);
  await assert.rejects(runRelease([{ ...group, locale: 'pt-BR' }], [
    ...pending, ['DELETE', edit, {}]
  ]), /review/i);
});

test('a gallery correction for a published release verifies the bundle and only updates its images', async t => {
  const [group] = await imageGroups(t);
  const done = [review('PUBLISHED')];
  await assert.rejects(runRelease([group], [
    ...releaseEdit(done, [{ ...artifact, sha256: 'foreign-digest' }]), ['DELETE', edit, {}]
  ]), /another build/);
  const result = await runRelease([group], [
    ...releaseEdit(done, [artifact]), open[1], ['GET', phone, {}],
    upload(phone, png, 'image/png'), upload(phone, jpeg, 'image/jpeg'),
    ['GET', phone, { images: [pngImage, jpegImage] }], ['POST', edit + ':validate', {}], ['POST', commit, {}]
  ]);
  assert.equal(result.ok, true);
  assert.match(result.message, /1 submitted/);
});

test('store-wide screenshots cannot be attached to internal-track releases or the wrong signed app', async t => {
  const [group] = await imageGroups(t);
  await assert.rejects(runRelease([group], [], 'internal'), /production track/);
  await assert.rejects(runRelease([{ ...group, appId: 'com.other.app' }], []), /selected Google Play application/);
});
