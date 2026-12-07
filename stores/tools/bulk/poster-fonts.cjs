// Other languages use the bundled Latin/Cyrillic typeface. The app ships its own web fonts.
const posterFonts = {
  ar: 'Noto Sans Arabic', 'bn-BD': 'Noto Sans Bengali', 'hi-IN': 'Noto Sans Devanagari',
  'ja-JP': 'Noto Sans CJK JP', 'ko-KR': 'Noto Sans CJK KR', 'zh-CN': 'Noto Sans CJK SC',
};

function fontPackageFor(locale) {
  const font = posterFonts[locale];
  if (!font) return null;
  return font.startsWith('Noto Sans CJK ') ? 'fonts-noto-cjk' : 'fonts-noto-core';
}

module.exports = { posterFonts, fontPackageFor };
