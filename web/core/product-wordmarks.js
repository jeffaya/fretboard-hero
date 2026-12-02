(() => {
  'use strict';
  // The text in the artwork also names the logo for screen readers.
  const editions = {
    ar: {Guitar: 'غيتار', Bass: 'غيتار باس', Ukulele: 'يوكوليلي', title: ['بطل', 'لوحة الأصابع']},
    bn: {Guitar: 'গিটার', Bass: 'বেস', Ukulele: 'ইউকুলেলে', title: ['ফ্রেটবোর্ডের', 'নায়ক']},
    'zh-CN': {Guitar: '吉他', Bass: '贝斯', Ukulele: '尤克里里', title: ['指板', '英雄'], joiner: ''},
    ko: {Guitar: '기타', Bass: '베이스', Ukulele: '우쿨렐레', title: ['지판의', '영웅']},
    hi: {Guitar: 'गिटार', Bass: 'बास', Ukulele: 'यूकेलेले', title: ['फ्रेटबोर्ड का', 'नायक']},
    ja: {Guitar: 'ギター', Bass: 'ベース', Ukulele: 'ウクレレ', title: ['指板の', '英雄'], joiner: ''},
    ru: {Guitar: 'Гитара', Bass: 'Бас', Ukulele: 'Укулеле', title: ['Герой', 'грифа']}
  };

  function get(locale, instrument) {
    const edition = Object.hasOwn(editions, locale) ? editions[locale] : null;
    return {
      name: edition ? edition[instrument] + ' ' + edition.title.join(edition.joiner ?? ' ') : instrument + ' Fretboard Hero',
      asset: 'assets/home/product-wordmarks' + (edition ? '-' + locale : '') + '.webp'
    };
  }

  if (typeof module !== 'undefined') module.exports = {get, editions};
  if (typeof window !== 'undefined') window.FretboardWordmarks = {get};
})();
