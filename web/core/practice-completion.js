(() => {
  'use strict';

  function create({root, panel, replayLabel, onReplay}) {
    const content = root.querySelector('#practiceCompletionTemplate').content.cloneNode(true);
    const heading = content.querySelector('.practice-heading');
    const titleText = content.querySelector('.practice-title');
    const keyBadge = content.querySelector('.practice-key');
    const detail = content.querySelector('.practice-detail');
    const replay = content.querySelector('.practice-replay');
    const confetti = content.querySelector('.routine-confetti');
    const t = value => window.FretboardI18n.text(value);

    replay.textContent = t(replayLabel);
    replay.addEventListener('click', onReplay);
    const colors = ['#ff9814', '#70f7ff', '#ff4ed8', '#ffe38a', '#b88cff'];
    for (let i = 0; i < 40; i++) {
      const piece = document.createElement('i');
      piece.style.setProperty('--x', ((i * 37) % 100) + '%');
      piece.style.setProperty('--drift', ((i % 7 - 3) * 18) + 'px');
      piece.style.setProperty('--delay', ((i % 9) * 0.08) + 's');
      piece.style.setProperty('--turn', ((i % 2 ? 1 : -1) * (360 + i * 17)) + 'deg');
      piece.style.background = colors[i % colors.length];
      confetti.append(piece);
    }
    panel.append(content);

    return {
      show({title, key = '', exerciseCount}) {
        titleText.textContent = t(title);
        keyBadge.textContent = key;
        keyBadge.hidden = !key;
        detail.textContent = t('{n} exercises completed').replace('{n}', String(exerciseCount));
        panel.hidden = false;
        heading.focus({preventScroll: true});
      },
      hide() {
        panel.hidden = true;
      }
    };
  }

  window.PracticeCompletion = Object.freeze({create});
})();
