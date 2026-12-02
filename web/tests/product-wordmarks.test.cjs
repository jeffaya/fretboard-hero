const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {editions, get} = require('../core/product-wordmarks.js');
const routes = require('../core/guide-routes.js');

const titles = {
  ar: 'بطل لوحة الأصابع', bn: 'ফ্রেটবোর্ডের নায়ক', 'zh-CN': '指板英雄', ko: '지판의 영웅',
  hi: 'फ्रेटबोर्ड का नायक', ja: '指板の英雄', ru: 'Герой грифа'
};

test('Localized artwork has an instrument line followed by two title lines', () => {
  for (const [locale, title] of Object.entries(titles)) {
    const {title: lines, joiner = ' '} = editions[locale];
    assert.equal(lines.length, 2, locale);
    assert.ok(lines.every(line => typeof line === 'string' && line.trim() === line && line.length));
    assert.equal(lines.join(joiner), title, locale);
  }
});

test('Every language and instrument ships the correct wordmark in the static guide', () => {
  for (const locale of routes.languages) {
    const dictionary = require('../locales/' + locale + '.json');
    for (const [index, instrument] of ['Guitar', 'Bass', 'Ukulele'].entries()) {
      const expectedName = titles[locale] ? dictionary[instrument] + ' ' + titles[locale] : instrument + ' Fretboard Hero';
      const wordmark = get(locale, instrument);
      assert.equal(wordmark.name, expectedName);
      assert.equal(wordmark.asset, 'assets/home/product-wordmarks' + (titles[locale] ? '-' + locale : '') + '.webp');
      const sprite = fs.readFileSync('web/' + wordmark.asset);
      assert.equal(sprite.toString('ascii', 8, 16), 'WEBPVP8X');
      assert.equal(sprite.readUIntLE(24, 3) + 1, 2700);
      assert.equal(sprite.readUIntLE(27, 3) + 1, 550);
      const html = fs.readFileSync('web' + routes.route(locale, ['guitar','bass-4','ukulele'][index]) + 'index.html', 'utf8');
      const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)[0];
      assert.ok(header.includes('aria-label="' + expectedName + '"'));
      assert.ok(header.includes('viewBox="' + index * 900 + ' 0 900 550"'));
      assert.ok(header.includes('href="/' + wordmark.asset + '"'));
    }
  }
});

test('Google Play listing titles match the app in every supported language', () => {
  const storeLocales = {
    en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', bn: 'bn-BD',
    hi: 'hi-IN', ja: 'ja-JP', ko: 'ko-KR', ru: 'ru-RU'
  };
  for (const locale of routes.languages) {
    for (const instrument of ['Guitar', 'Bass', 'Ukulele']) {
      const file = `stores/google-play/${instrument.toLowerCase()}/${storeLocales[locale] || locale}/README.md`;
      const readme = fs.readFileSync(file, 'utf8');
      const [title, , description] = [...readme.matchAll(/```text\r?\n([\s\S]*?)\r?\n```/g)].map(match => match[1]);
      const {name} = get(locale, instrument);
      assert.equal(title, name, file);
      assert.ok([...title].length <= 30, file);
      if (editions[locale]) {
        assert.ok(description.includes(name), file);
        assert.ok(!description.includes(instrument + ' Fretboard Hero'), file);
      }
    }
  }
});
