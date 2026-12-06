import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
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
async function run(groups, expected) {
  const calls = [...expected];
  const request = async (method, endpoint, body, mime) => {
    const [expectedMethod, expectedEndpoint, response] = calls.shift() || [];
    assert.equal(method, expectedMethod);
    assert.equal(endpoint, expectedEndpoint);
    if (response instanceof Error) throw response;
    return typeof response === 'function' ? response(body, mime) : response;
  };
  try {
    return await publishGoogle({ packageName, groups, request, log() {} });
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

test('checks every selected file before opening an edit and rejects missing translations before uploads', async t => {
  const groups = await imageGroups(t);
  await assert.rejects(run([groups[0], { ...groups[1], files: ['/missing/banner.png'] }], []), /ENOENT/);
  await assert.rejects(run([{ ...groups[0], files: [] }], []), /expected 2–8/);
  await assert.rejects(run(groups, [
    open[0], ['GET', edit + '/listings', { listings: [{ language: 'fr-FR' }] }], ['DELETE', edit, {}]
  ]), /translations in Play Console for en-US/);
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
