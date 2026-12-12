import {expansionTopics,expansionCopy} from './editorial-expansion.mjs';
import es from './editorial-locales/es.mjs';
import it from './editorial-locales/it.mjs';
import pt_BR from './editorial-locales/pt-BR.mjs';
import de from './editorial-locales/de.mjs';
import id from './editorial-locales/id.mjs';
import ru from './editorial-locales/ru.mjs';
import ko from './editorial-locales/ko.mjs';
import zh_CN from './editorial-locales/zh-CN.mjs';
import hi from './editorial-locales/hi.mjs';
import ar from './editorial-locales/ar.mjs';
import bn from './editorial-locales/bn.mjs';
// Original editorial lessons. Note placeholders are resolved through lessonNotation.
// A locale is published only when all its topic rows are complete.
export const editorialTopics = [
  {
    "id": "tuning",
    "category": "fundamentals",
    "screen": "tuner",
    "diagram": null
  },
  {
    "id": "intervals",
    "category": "fundamentals",
    "screen": "fretmap",
    "diagram": {
      "root": 0,
      "offsets": [
        0,
        2,
        4,
        5,
        7,
        9,
        11
      ],
      "notes": [
        "C",
        "D",
        "E",
        "F",
        "G",
        "A",
        "B"
      ]
    }
  },
  {
    "id": "octaves",
    "category": "fundamentals",
    "screen": "fretmap",
    "diagram": {
      "root": 9,
      "offsets": [
        0
      ],
      "notes": [
        "A"
      ]
    }
  },
  {
    "id": "chromatic-scale",
    "category": "scales",
    "screen": "fretmap",
    "diagram": {
      "root": 0,
      "offsets": [
        0,
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11
      ],
      "notes": [
        "C",
        "C♯",
        "D",
        "D♯",
        "E",
        "F",
        "F♯",
        "G",
        "G♯",
        "A",
        "A♯",
        "B"
      ]
    }
  },
  {
    "id": "major-scale",
    "category": "scales",
    "screen": "fretmap",
    "diagram": {
      "root": 0,
      "offsets": [
        0,
        2,
        4,
        5,
        7,
        9,
        11
      ],
      "notes": [
        "C",
        "D",
        "E",
        "F",
        "G",
        "A",
        "B"
      ]
    }
  },
  {
    "id": "minor-scale",
    "category": "scales",
    "screen": "fretmap",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        2,
        3,
        5,
        7,
        8,
        10
      ],
      "notes": [
        "A",
        "B",
        "C",
        "D",
        "E",
        "F",
        "G"
      ]
    }
  },
  {
    "id": "major-pentatonic",
    "category": "scales",
    "screen": "pentatonic",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        2,
        4,
        7,
        9
      ],
      "notes": [
        "A",
        "B",
        "C♯",
        "E",
        "F♯"
      ]
    }
  },
  {
    "id": "blues-scale",
    "category": "scales",
    "screen": "pentatonic",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        3,
        5,
        6,
        7,
        10
      ],
      "notes": [
        "A",
        "C",
        "D",
        "E♭",
        "E",
        "G"
      ]
    }
  },
  {
    "id": "modes",
    "category": "scales",
    "screen": "fretmap",
    "diagram": {
      "root": 2,
      "offsets": [
        0,
        2,
        3,
        5,
        7,
        9,
        10
      ],
      "notes": [
        "D",
        "E",
        "F",
        "G",
        "A",
        "B",
        "C"
      ]
    }
  },
  {
    "id": "connecting-positions",
    "category": "scales",
    "screen": "pentatonic",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        3,
        5,
        7,
        10
      ],
      "notes": [
        "A",
        "C",
        "D",
        "E",
        "G"
      ]
    }
  },
  {
    "id": "inversions",
    "category": "harmony",
    "screen": "triads",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        3,
        7
      ],
      "notes": [
        "A",
        "C",
        "E"
      ]
    }
  },
  {
    "id": "major-chords",
    "category": "harmony",
    "screen": "chords",
    "diagram": {
      "root": 0,
      "offsets": [
        0,
        4,
        7
      ],
      "notes": [
        "C",
        "E",
        "G"
      ]
    }
  },
  {
    "id": "minor-chords",
    "category": "harmony",
    "screen": "chords",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        3,
        7
      ],
      "notes": [
        "A",
        "C",
        "E"
      ]
    }
  },
  {
    "id": "seventh-chords",
    "category": "harmony",
    "screen": "chords",
    "diagram": {
      "root": 7,
      "offsets": [
        0,
        4,
        7,
        10
      ],
      "notes": [
        "G",
        "B",
        "D",
        "F"
      ]
    }
  },
  {
    "id": "harmonization",
    "category": "harmony",
    "screen": "circle",
    "diagram": {
      "root": 0,
      "offsets": [
        0,
        2,
        4,
        5,
        7,
        9,
        11
      ],
      "notes": [
        "C",
        "D",
        "E",
        "F",
        "G",
        "A",
        "B"
      ]
    }
  },
  {
    "id": "chord-progressions",
    "category": "harmony",
    "screen": "circle",
    "diagram": {
      "root": 0,
      "offsets": [
        0,
        2,
        4,
        5,
        7,
        9,
        11
      ],
      "notes": [
        "C",
        "D",
        "E",
        "F",
        "G",
        "A",
        "B"
      ]
    }
  },
  {
    "id": "circle-of-fifths",
    "category": "harmony",
    "screen": "circle",
    "diagram": null
  },
  {
    "id": "caged",
    "category": "fretboard",
    "screen": "caged",
    "diagram": null
  },
  {
    "id": "fretboard-memory",
    "category": "fretboard",
    "screen": "fretmap",
    "diagram": {
      "root": 9,
      "offsets": [
        0
      ],
      "notes": [
        "A"
      ]
    }
  },
  {
    "id": "root-notes",
    "category": "fretboard",
    "screen": "fretmap",
    "diagram": {
      "root": 9,
      "offsets": [
        0
      ],
      "notes": [
        "A"
      ]
    }
  },
  {
    "id": "tempo",
    "category": "rhythm",
    "screen": "rhythm",
    "diagram": null
  },
  {
    "id": "subdivisions",
    "category": "rhythm",
    "screen": "rhythm",
    "diagram": null
  },
  {
    "id": "time-signatures",
    "category": "rhythm",
    "screen": "rhythm",
    "diagram": null
  },
  {
    "id": "strumming",
    "category": "rhythm",
    "screen": "rhythm",
    "diagram": null
  },
  {
    "id": "target-notes",
    "category": "improvisation",
    "screen": "triads",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        3,
        7
      ],
      "notes": [
        "A",
        "C",
        "E"
      ]
    }
  },
  {
    "id": "phrasing",
    "category": "improvisation",
    "screen": "pentatonic",
    "diagram": {
      "root": 9,
      "offsets": [
        0,
        3,
        5,
        7,
        10
      ],
      "notes": [
        "A",
        "C",
        "D",
        "E",
        "G"
      ]
    }
  }
];
export const editorialCopy = {
  "es": es,
  "it": it,
  "pt-BR": pt_BR,
  "de": de,
  "id": id,
  "ru": ru,
  "ko": ko,
  "zh-CN": zh_CN,
  "hi": hi,
  "ar": ar,
  "bn": bn,
  "en": [
    [
      "Standard tuning",
      "Standard tuning assigns a pitch to each open string. A fret raises that pitch by one semitone. Tune before learning a diagram: the same fret has a different pitch if the open string changes.",
      "Use the tuning shown below for your instrument. Pluck one open string at a time; let it ring, then adjust gently until the pitch is stable. On high-G ukulele the fourth string is higher than the third and second.",
      "Play an open string and its twelfth fret. The note name is identical, but the fretted pitch is one octave higher. Check each string again after tuning."
    ],
    [
      "Musical intervals",
      "An interval measures the distance between two pitches. On one string, one fret equals one semitone: a major third spans four semitones, a minor third three and a perfect fifth seven.",
      "Find {{C}}. Play {{C}}–{{E}} and then {{C}}–{{E♭}} on one string. Compare the sound, then play {{C}}–{{G}}. The fret distance is independent of your starting position.",
      "Name the interval before playing it. Remember that enharmonic spellings can describe the same sound but different musical functions."
    ],
    [
      "Octaves on the fretboard",
      "An octave spans twelve semitones. Its two pitches share a note name, but the higher pitch has twice the frequency of the lower one.",
      "Play {{A}} on a string and twelve frets higher if available. Then find {{A}} on another string. Listen for the same note identity in a different register.",
      "Do not assume the same octave shape works between every pair of strings. Check the actual tuning and note name."
    ],
    [
      "The chromatic scale",
      "The chromatic scale contains all twelve pitch classes, each separated by one semitone. It is the complete pitch collection of the equal-tempered fretboard.",
      "Play twelve consecutive frets on one string, slowly and with relaxed fingers. Say each note name and listen to the even distance between successive notes.",
      "Find the starting note one octave higher. Chromatic passing notes can connect scale tones, but the surrounding harmony determines where a phrase feels resolved."
    ],
    [
      "The major scale",
      "A major scale follows the interval formula 1–2–3–4–5–6–7, with semitone steps 2–2–1–2–2–2–1. Its third is four semitones above the tonic.",
      "Play the displayed notes from the tonic to the next tonic. Stop on degree 7, then resolve up one semitone to degree 1. Find the same degrees in a second position.",
      "Keep the note spelling consistent: each degree has a different letter name in the diatonic system. Listen for the tonic rather than simply memorising frets."
    ],
    [
      "The natural minor scale",
      "Natural minor follows 1–2–♭3–4–5–♭6–♭7. The lowered third, sixth and seventh distinguish it from the parallel major scale.",
      "Play {{A}} natural minor, then compare {{A}} major. Change degrees 3, 6 and 7 one at a time. Return to {{A}} between comparisons.",
      "Natural, harmonic and melodic minor are not identical. Harmonic minor raises degree 7; this lesson focuses on natural minor."
    ],
    [
      "Major pentatonic scale",
      "Major pentatonic uses degrees 1–2–3–5–6. Removing degrees 4 and 7 from the major scale produces five notes with no adjacent semitone steps.",
      "Find {{A}}, {{B}}, {{C♯}}, {{E}} and {{F♯}}. Play a short question and answer using these notes; finish the second phrase on {{A}}.",
      "Compare the major third with the minor third in the parallel minor pentatonic. Over a chord, choose a chord tone for a settled ending."
    ],
    [
      "The blues scale",
      "Minor blues adds a flattened fifth to minor pentatonic: 1–♭3–4–♭5–5–♭7. The extra note creates tension and is often used as a passing tone.",
      "Play {{D}}–{{E♭}}–{{E}} in {{A}} blues. Repeat with a short pause on {{E♭}}, then resolve to {{E}} and finally {{A}}.",
      "The pentatonic trainer shows the underlying five notes, not the added blue note. Add the blue note by ear and listen to how the accompaniment responds."
    ],
    [
      "Musical modes",
      "Modes organise a diatonic pitch collection around different tonal centres. Dorian has 1–2–♭3–4–5–6–♭7; its natural sixth distinguishes it from natural minor.",
      "Play {{D}} Dorian over a steady {{D}} bass note or drone. Compare its {{B}} with {{B♭}} in {{D}} natural minor.",
      "Starting a major scale on its second note does not automatically make a piece Dorian. Establish the tonal centre through accompaniment and resolution."
    ],
    [
      "Connecting pentatonic positions",
      "The five pentatonic positions are overlapping views of one set of pitches. Connections become useful when you recognise shared notes rather than treating shapes as separate boxes.",
      "Play {{A}} minor pentatonic in a comfortable area. Choose one shared string and move to the next occurrence of a scale note; continue the phrase without stopping the pulse.",
      "Find a tonic and a third in each position. Practise a two-note transition before trying to cross the entire fretboard."
    ],
    [
      "Chord inversions",
      "A triad is in root position when the root is the lowest sounding pitch. In first inversion the third is lowest; in second inversion the fifth is lowest.",
      "Play {{A}}–{{C}}–{{E}}, then {{C}}–{{E}}–{{A}}, then {{E}}–{{A}}–{{C}} in ascending pitch. If your instrument cannot comfortably sound them together, play them one at a time.",
      "Check actual sounding register, not string order. High-G ukulele is re-entrant; a new shape does not necessarily mean a new inversion."
    ],
    [
      "Major chords",
      "A major triad contains 1–3–5. Its major third is four semitones above the root and its fifth is seven semitones above it.",
      "Build {{C}} major from {{C}}, {{E}} and {{G}}. Find each note separately, then play a comfortable voicing or arpeggio. Move only the third down one fret to compare minor.",
      "Different voicings can repeat notes or change their order without changing the chord's pitch-class identity."
    ],
    [
      "Minor chords",
      "A minor triad contains 1–♭3–5. The minor third is three semitones above the root; the perfect fifth is unchanged from the parallel major chord.",
      "Build {{A}} minor from {{A}}, {{C}} and {{E}}. Compare it with {{A}}, {{C♯}}, {{E}}. Play only the third differently and listen to the change.",
      "Do not lower the fifth when changing a major triad to minor. A lowered fifth would change the chord quality again."
    ],
    [
      "Seventh chords",
      "Seventh chords add a seventh above a triad. Dominant seventh uses 1–3–5–♭7; major seventh uses 1–3–5–7; minor seventh uses 1–♭3–5–♭7.",
      "Play {{G}}, {{B}}, {{D}}, {{F}} as an arpeggio. Compare {{F♯}} in the major seventh. Then resolve the dominant seventh to a {{C}} major triad.",
      "Learn the formula before memorising a grip. A chord symbol describes harmonic content, not a single fingering."
    ],
    [
      "Harmonising a scale",
      "Diatonic triads are formed by taking alternate scale degrees. A major scale yields I, ii, iii, IV, V, vi and vii°: major, minor, minor, major, major, minor, diminished.",
      "Start from {{C}} major. Stack degrees 1–3–5, then 2–4–6, then 3–5–7. Continue around the scale, wrapping at the octave.",
      "Check the quality of each triad by counting the two thirds. The seventh degree forms a diminished triad with a flattened fifth."
    ],
    [
      "Chord progressions",
      "A chord progression is an ordered series of harmonies. Roman numerals describe their scale degrees, so the same progression can be transposed.",
      "Play I–V–vi–IV in {{C}} major: {{C}} major, {{G}} major, {{A}} minor, {{F}} major. Keep each chord for four beats; on bass outline its root and other chord tones.",
      "Listen to the motion toward and away from the tonic. Transpose the degrees instead of memorising just the four chord names."
    ],
    [
      "The circle of fifths",
      "The circle of fifths arranges keys by perfect fifths. Clockwise from {{C}} the first major keys are {{G}}, {{D}}, {{A}} and {{E}}; each step adds one sharp to the key signature.",
      "Choose {{C}} major. Find its neighbours {{F}} and {{G}}, which are IV and V. Move to {{G}} major and repeat with its own neighbours.",
      "Relative major and natural minor share a key signature, not a tonal centre. The circle describes relationships, not a rule that forbids other chords."
    ],
    [
      "The CAGED system",
      "On guitar, CAGED connects five open-chord shape families named after {{C}}, {{A}}, {{G}}, {{E}} and {{D}}. Closed versions can move along the neck while retaining their intervals.",
      "On guitar, locate a tonic in two neighbouring shapes and connect the chord tones. On bass or ukulele, apply the same principle of connecting movable chord-tone positions, not the five guitar shapes.",
      "Do not confuse the name of a shape with the sounding chord root. The tuning of bass and ukulele requires instrument-specific fingering."
    ],
    [
      "Memorising the fretboard",
      "Memorise landmarks and relationships rather than every position independently. Open strings and the twelfth fret provide fixed reference points.",
      "Choose {{A}}. Find it on every string using the diagram; look away and repeat. Next session, choose another note and alternate between two notes.",
      "Use spaced retrieval: name a position without looking, check it, then revisit it later. Speed is less important than correct recall."
    ],
    [
      "Finding root notes",
      "A root names a chord; a tonic names the centre of a key. They can coincide but have different roles. Knowing root locations helps orient scale and chord shapes.",
      "Find all visible {{A}} notes. Use one as the starting point of an {{A}} minor arpeggio, then another in a different register.",
      "The lowest note of an inverted chord need not be its root. Identify the root from the chord's interval structure, not merely its bass note."
    ],
    [
      "Tempo and pulse",
      "Tempo describes the rate of the beat in beats per minute (BPM). At 60 BPM one beat lasts one second; at 120 BPM one beat lasts half a second.",
      "Set a metronome to 60 BPM. Play one note on each click for eight beats, then play only on beats 1 and 3 of each four-beat group.",
      "Raise the tempo only after several clean repetitions. Silences still occupy time; do not rush to the next sounded note."
    ],
    [
      "Rhythmic subdivisions",
      "Subdivisions divide a beat into equal parts. Two eighth notes fill a quarter-note beat; four sixteenth notes also fill it.",
      "Count 1 & 2 & 3 & 4 & and play each syllable at a slow tempo. Then count four equal subdivisions per beat without changing the metronome.",
      "Keep the pulse steady when changing the subdivision. A triplet divides a beat into three equal parts rather than two or four."
    ],
    [
      "Time signatures",
      "A time signature describes the grouping and written note value of beats. In 4/4 there are four quarter-note beats per measure; 3/4 groups three quarter notes. 6/8 is usually felt as two dotted-quarter beats.",
      "Count four steady beats and accent the first. Then count three; finally group six eighth notes as 1–2–3, 4–5–6, accenting 1 and 4.",
      "The denominator is not a tempo. Two pieces in 4/4 can have very different speeds."
    ],
    [
      "Strumming and picking rhythm",
      "A steady hand movement helps maintain pulse even when some strokes are silent. Guitar and ukulele may strum chords; bass can use alternating plucks or pick strokes.",
      "Count eight equal subdivisions. Sound beats 1 and 3 and the offbeat after 2; let the unused movements pass silently. Start with muted strings or one pitch.",
      "A muted attack is not the same as a rest. For a rest, stop the sound and maintain the pulse without striking the strings."
    ],
    [
      "Targeting chord tones",
      "Chord tones are notes belonging to the harmony sounding at that moment. Targeting the root, third or fifth helps a melodic phrase connect to a chord change.",
      "Over {{A}} minor, land on {{A}}, {{C}} or {{E}} at the end of a phrase. Change to {{C}} major and try finishing on {{G}} instead.",
      "Non-chord tones can be expressive. Approach a target by step, but listen and choose the timing of the resolution."
    ],
    [
      "Building musical phrases",
      "A phrase is a meaningful musical idea with rhythm, contour and often a point of resolution. A scale supplies notes, but phrasing gives them musical direction.",
      "Play three notes from {{A}} minor pentatonic, leave a beat of silence and answer with a different rhythm. Repeat with the same notes but a different ending.",
      "Record two short phrases and compare them. Aim for a clear rhythmic motif and breathing space instead of filling every beat with notes."
    ]
  ],
  "fr": [
    [
      "L'accordage standard",
      "L’accordage fixe la hauteur de chaque corde à vide. Une case élève cette hauteur d’un demi-ton. Accorde ton instrument avant d’apprendre un diagramme : une même case change de note si l’accordage change.",
      "Utilise l’accordage indiqué ci-dessous. Joue une corde à vide, laisse-la résonner puis ajuste doucement sa hauteur. Sur un ukulélé à Sol aigu, la quatrième corde est plus aiguë que les troisième et deuxième.",
      "Joue la corde à vide puis sa douzième case : le nom de la note reste identique, mais le son est une octave plus haut. Vérifie chaque corde après l’accordage."
    ],
    [
      "Les intervalles musicaux",
      "Un intervalle mesure la distance entre deux hauteurs. Sur une même corde, une case vaut un demi-ton : tierce majeure = quatre demi-tons, tierce mineure = trois, quinte juste = sept.",
      "Repère {{C}}. Joue {{C}}–{{E}}, puis {{C}}–{{E♭}} sur la même corde. Compare les sons, puis joue {{C}}–{{G}}. Les écarts de cases ne dépendent pas du point de départ.",
      "Nomme l’intervalle avant de le jouer. Deux notes enharmoniques peuvent avoir la même hauteur mais des fonctions musicales différentes."
    ],
    [
      "Les octaves sur le manche",
      "Une octave comprend douze demi-tons. Les deux hauteurs portent le même nom de note, mais la fréquence de la plus aiguë est le double de celle de la plus grave.",
      "Joue {{A}} sur une corde, puis douze cases plus haut si possible. Cherche ensuite {{A}} sur une autre corde. Écoute cette identité de note dans un autre registre.",
      "Ne suppose pas qu’une même forme d’octave fonctionne entre toutes les cordes. Vérifie leur accordage et le nom de la note."
    ],
    [
      "La gamme chromatique",
      "La gamme chromatique contient les douze classes de hauteur, séparées chacune d’un demi-ton. Elle rassemble toutes les hauteurs du manche en tempérament égal.",
      "Joue douze cases consécutives sur une corde, lentement et sans tension. Prononce chaque nom de note et écoute l’écart régulier entre les sons.",
      "Retrouve la note de départ une octave plus haut. Les notes chromatiques peuvent relier les notes d’une gamme ; l’harmonie détermine leur résolution."
    ],
    [
      "La gamme majeure",
      "La gamme majeure suit la formule 1–2–3–4–5–6–7 et les écarts 2–2–1–2–2–2–1 en demi-tons. Sa tierce se trouve quatre demi-tons au-dessus de la tonique.",
      "Joue les notes affichées de la tonique à l’octave suivante. Arrête-toi sur le degré 7, puis résous un demi-ton plus haut sur le degré 1. Retrouve ces degrés dans une autre position.",
      "Respecte l’orthographe des notes : chaque degré diatonique possède un nom différent. Écoute la tonique au lieu de mémoriser uniquement les cases."
    ],
    [
      "La gamme mineure naturelle",
      "La gamme mineure naturelle suit 1–2–♭3–4–5–♭6–♭7. Ses tierce, sixte et septième abaissées la distinguent de la gamme majeure de même tonique.",
      "Joue {{A}} mineur naturel, puis compare avec {{A}} majeur. Modifie les degrés 3, 6 et 7 un par un et reviens à {{A}} entre les comparaisons.",
      "Les gammes mineures naturelle, harmonique et mélodique diffèrent. La mineure harmonique relève le degré 7 ; ici on étudie la mineure naturelle."
    ],
    [
      "La pentatonique majeure",
      "La pentatonique majeure contient 1–2–3–5–6. En retirant les degrés 4 et 7 de la gamme majeure, on obtient cinq notes sans demi-tons adjacents.",
      "Repère {{A}}, {{B}}, {{C♯}}, {{E}} et {{F♯}}. Joue une courte question et sa réponse avec ces notes ; termine la seconde phrase sur {{A}}.",
      "Compare la tierce majeure à celle de la pentatonique mineure de même tonique. Sur un accord, vise une note de cet accord pour conclure."
    ],
    [
      "La gamme blues",
      "La gamme blues mineure ajoute une quinte diminuée à la pentatonique mineure : 1–♭3–4–♭5–5–♭7. Cette note crée une tension, souvent utilisée comme note de passage.",
      "Joue {{D}}–{{E♭}}–{{E}} dans la gamme blues de {{A}}. Recommence avec une courte pause sur {{E♭}}, puis résous vers {{E}} et enfin {{A}}.",
      "Le module Penta montre les cinq notes de base, pas la note bleue supplémentaire. Ajoute-la à l’oreille et écoute sa relation avec l’accompagnement."
    ],
    [
      "Les modes musicaux",
      "Les modes organisent une collection diatonique autour de toniques différentes. Le dorien suit 1–2–♭3–4–5–6–♭7 ; sa sixte naturelle le distingue du mineur naturel.",
      "Joue le mode dorien de {{D}} sur une note grave ou un bourdon de {{D}}. Compare son {{B}} au {{B♭}} de {{D}} mineur naturel.",
      "Commencer une gamme majeure sur son deuxième degré ne suffit pas à rendre une musique dorienne. Installe la tonique par l’accompagnement et la résolution."
    ],
    [
      "Relier les positions pentatoniques",
      "Les cinq positions pentatoniques sont des vues qui se chevauchent d’un même ensemble de notes. Repérer leurs notes communes est plus utile que mémoriser des boîtes indépendantes.",
      "Joue la pentatonique de {{A}} mineur dans une zone confortable. Choisis une corde commune, déplace-toi vers une autre note de la gamme et continue la phrase sans interrompre la pulsation.",
      "Trouve une tonique et une tierce dans chaque position. Travaille une transition de deux notes avant de parcourir tout le manche."
    ],
    [
      "Les renversements d’accords",
      "Une triade est à l’état fondamental si sa note la plus grave est la fondamentale. Au premier renversement, c’est la tierce ; au second, la quinte.",
      "Joue {{A}}–{{C}}–{{E}}, puis {{C}}–{{E}}–{{A}}, puis {{E}}–{{A}}–{{C}} en hauteur ascendante. Si tu ne peux pas les jouer ensemble confortablement, arpège-les.",
      "Vérifie les hauteurs réellement entendues et non l’ordre des cordes. Un ukulélé à Sol aigu a un accordage rentrant ; une nouvelle forme n’implique pas toujours un nouveau renversement."
    ],
    [
      "Les accords majeurs",
      "Une triade majeure contient 1–3–5. Sa tierce majeure est à quatre demi-tons de la fondamentale et sa quinte juste à sept.",
      "Construis {{C}} majeur avec {{C}}, {{E}} et {{G}}. Trouve chaque note puis joue un renversement confortable ou un arpège. Baisse uniquement la tierce d’une case pour comparer avec le mineur.",
      "Les positions peuvent doubler les notes ou modifier leur ordre sans changer l’identité harmonique de la triade."
    ],
    [
      "Les accords mineurs",
      "Une triade mineure contient 1–♭3–5. Sa tierce mineure est à trois demi-tons de la fondamentale ; la quinte juste reste identique à celle du majeur de même fondamentale.",
      "Construis {{A}} mineur avec {{A}}, {{C}} et {{E}}. Compare avec {{A}}, {{C♯}}, {{E}}. Modifie seulement la tierce et écoute le résultat.",
      "Ne baisse pas la quinte en transformant une triade majeure en mineure. Une quinte abaissée changerait à nouveau la nature de l’accord."
    ],
    [
      "Les accords de septième",
      "Un accord de septième ajoute une septième à une triade. Dominante : 1–3–5–♭7 ; septième majeure : 1–3–5–7 ; mineure septième : 1–♭3–5–♭7.",
      "Joue {{G}}, {{B}}, {{D}}, {{F}} en arpège. Compare avec {{F♯}} pour la septième majeure. Puis résous la septième de dominante sur {{C}} majeur.",
      "Apprends la formule avant de mémoriser une position. Le symbole d’accord décrit le contenu harmonique, pas un doigté unique."
    ],
    [
      "Harmoniser une gamme",
      "On construit les triades diatoniques en empilant un degré sur deux. Une gamme majeure produit I, ii, iii, IV, V, vi et vii° : majeur, mineur, mineur, majeur, majeur, mineur, diminué.",
      "Pars de {{C}} majeur. Empile 1–3–5, puis 2–4–6, puis 3–5–7. Poursuis sur les autres degrés en revenant au début de la gamme à l’octave.",
      "Vérifie chaque triade en comptant les deux tierces. Le septième degré forme une triade diminuée avec une quinte abaissée."
    ],
    [
      "Les progressions d’accords",
      "Une progression est une suite ordonnée d’accords. Les chiffres romains représentent les degrés de la gamme et permettent de transposer une progression.",
      "Joue I–V–vi–IV en {{C}} majeur : {{C}} majeur, {{G}} majeur, {{A}} mineur, {{F}} majeur. Garde quatre temps par accord ; à la basse, joue les fondamentales et d’autres notes d’accord.",
      "Écoute l’éloignement et le retour vers la tonique. Transpose les degrés au lieu de mémoriser seulement les quatre noms d’accords."
    ],
    [
      "Le cercle des quintes",
      "Le cercle des quintes dispose les tonalités par quintes justes. Dans le sens horaire depuis {{C}}, on rencontre {{G}}, {{D}}, {{A}} et {{E}} majeurs ; chaque étape ajoute un dièse à l’armure.",
      "Choisis {{C}} majeur. Repère ses voisins {{F}} et {{G}}, degrés IV et V. Passe à {{G}} majeur et recommence avec ses voisins.",
      "Une tonalité majeure et sa relative mineure naturelle partagent l’armure, pas la tonique. Le cercle décrit des relations, sans interdire d’autres accords."
    ],
    [
      "Le système CAGED",
      "À la guitare, CAGED relie cinq familles de formes d’accords ouverts nommées {{C}}, {{A}}, {{G}}, {{E}} et {{D}}. Leurs versions fermées se déplacent en conservant les intervalles.",
      "À la guitare, trouve la fondamentale dans deux formes voisines et relie les notes d’accord. À la basse ou au ukulélé, applique le principe des positions mobiles sans reprendre les cinq formes de guitare.",
      "Ne confonds pas le nom de la forme et la fondamentale réellement jouée. Les accordages de la basse et du ukulélé demandent leurs propres doigtés."
    ],
    [
      "Mémoriser le manche",
      "Mémorise des repères et des relations plutôt que chaque case isolément. Les cordes à vide et la douzième case donnent des références fixes.",
      "Choisis {{A}}. Retrouve-le sur chaque corde grâce au diagramme, puis détourne le regard et recommence. À la prochaine séance, choisis une autre note et alterne les deux.",
      "Pratique le rappel espacé : nomme une position sans regarder, vérifie, puis reviens-y plus tard. La justesse du rappel compte davantage que la vitesse."
    ],
    [
      "Trouver les fondamentales",
      "La fondamentale donne son nom à un accord ; la tonique est le centre d’une tonalité. Elles peuvent coïncider mais ne jouent pas le même rôle. Repérer les fondamentales aide à s’orienter.",
      "Trouve tous les {{A}} visibles. Utilise l’un d’eux pour commencer un arpège de {{A}} mineur, puis un autre dans un registre différent.",
      "La note la plus grave d’un accord renversé n’est pas nécessairement sa fondamentale. Identifie-la grâce à la structure des intervalles."
    ],
    [
      "Le tempo et la pulsation",
      "Le tempo exprime la vitesse de la pulsation en battements par minute (BPM). À 60 BPM un temps dure une seconde ; à 120 BPM il dure une demi-seconde.",
      "Règle un métronome à 60 BPM. Joue une note par clic pendant huit temps, puis seulement sur les temps 1 et 3 de chaque groupe de quatre.",
      "Augmente le tempo après plusieurs répétitions propres. Les silences occupent eux aussi du temps : ne précipite pas la prochaine note."
    ],
    [
      "Les subdivisions rythmiques",
      "Une subdivision divise un temps en parties égales. Deux croches occupent le même temps qu’une noire, tout comme quatre doubles croches.",
      "Compte 1 et 2 et 3 et 4 et, en jouant chaque syllabe lentement. Compte ensuite quatre subdivisions égales par temps sans changer le métronome.",
      "Garde une pulsation stable quand tu changes de subdivision. Le triolet divise un temps en trois parties égales au lieu de deux ou quatre."
    ],
    [
      "Les signatures rythmiques",
      "Une signature rythmique décrit le regroupement et la valeur écrite des temps. En 4/4, il y a quatre noires par mesure ; en 3/4, trois. Le 6/8 se ressent généralement en deux temps de noire pointée.",
      "Compte quatre temps réguliers en accentuant le premier, puis trois temps. Enfin, groupe six croches 1–2–3, 4–5–6, en accentuant 1 et 4.",
      "Le dénominateur n’est pas un tempo. Deux morceaux en 4/4 peuvent avoir des vitesses très différentes."
    ],
    [
      "Le rythme main droite",
      "Un mouvement régulier maintient la pulsation même lorsque certains gestes sont silencieux. À la guitare et au ukulélé, on peut gratter les accords ; à la basse, alterner les doigts ou le médiator.",
      "Compte huit subdivisions égales. Joue les temps 1 et 3 et le contretemps après 2 ; laisse les autres gestes silencieux. Commence sur cordes étouffées ou avec une seule note.",
      "Une attaque étouffée n’est pas un silence. Pour un silence, coupe le son et maintiens la pulsation sans frapper les cordes."
    ],
    [
      "Viser les notes d’accord",
      "Les notes d’accord appartiennent à l’harmonie entendue à cet instant. Viser la fondamentale, la tierce ou la quinte aide une mélodie à suivre les changements d’accord.",
      "Sur {{A}} mineur, termine une phrase sur {{A}}, {{C}} ou {{E}}. Passe à {{C}} majeur et essaie de terminer sur {{G}}.",
      "Les notes étrangères à l’accord peuvent être expressives. Approche une note cible par mouvement conjoint en choisissant le moment de sa résolution."
    ],
    [
      "Construire des phrases musicales",
      "Une phrase est une idée musicale cohérente, avec un rythme, un contour et souvent une résolution. La gamme fournit les notes ; le phrasé leur donne une direction.",
      "Joue trois notes de la pentatonique de {{A}} mineur, laisse un temps de silence puis réponds avec un autre rythme. Recommence avec les mêmes notes et une autre fin.",
      "Enregistre deux phrases et compare-les. Cherche un motif rythmique clair et des respirations au lieu de remplir chaque temps."
    ]
  ],
  "ja": [
    [
      "標準チューニング",
      "チューニングは開放弦の音高を決めます。フレットを一つ進むと半音高くなります。開放弦の音が変われば同じフレットの音も変わるので、図を覚える前に調弦しましょう。",
      "下に示す楽器の標準調弦を使います。開放弦を一本ずつ鳴らし、音が安定するように調整します。ハイGのウクレレでは第4弦は第3弦と第2弦より高い音です。",
      "開放弦と12フレットを弾き比べましょう。音名は同じで、12フレットは1オクターブ高くなります。最後に全弦をもう一度確認します。"
    ],
    [
      "音程（インターバル）",
      "音程とは二つの音の高さの隔たりです。同じ弦では1フレットが半音です。長3度は半音4つ、短3度は3つ、完全5度は7つです。",
      "{{C}}を探し、同じ弦で{{C}}–{{E}}と{{C}}–{{E♭}}を弾き比べます。次に{{C}}–{{G}}を弾きます。どの位置から始めても半音数は同じです。",
      "弾く前に音程を答えましょう。異名同音は同じ高さでも音楽上の役割が異なる場合があります。"
    ],
    [
      "指板上のオクターブ",
      "オクターブは12半音の音程です。二つの音は同じ音名を持ち、高い方の周波数は低い方の2倍です。",
      "{{A}}を弾いて、可能なら同じ弦の12フレット上を弾きます。別の弦でも{{A}}を探し、音域が異なっても同じ音名であることを聴き取りましょう。",
      "弦の組み合わせによってオクターブの形は変わります。調弦と実際の音名を確認してください。"
    ],
    [
      "半音階（クロマチックスケール）",
      "半音階は12種類の音を半音ずつ並べたものです。平均律の指板で使える音の集合になります。",
      "一本の弦で12フレット分をゆっくり連続して弾きます。力を抜き、音名を言いながら隣り合う音の間隔を聴きましょう。",
      "出発音を1オクターブ上で確認します。半音階の音は音階の音をつなぐ経過音になりますが、解決感は背景の和音で変わります。"
    ],
    [
      "メジャースケール（長音階）",
      "長音階の度数は1–2–3–4–5–6–7です。半音数の並びは2–2–1–2–2–2–1で、主音から第3音まで4半音あります。",
      "図の音を主音から次の主音まで弾きます。第7音で止まり、半音上の主音に解決させます。別の位置でも同じ度数を探しましょう。",
      "各度数の音名のつづりを正しく保ちます。フレットの形だけでなく主音への解決を聴き取ります。"
    ],
    [
      "ナチュラルマイナースケール（自然短音階）",
      "自然短音階は1–2–♭3–4–5–♭6–♭7です。同じ主音の長音階に比べ、第3・第6・第7音が半音低くなります。",
      "{{A}}の自然短音階を弾き、{{A}}の長音階と比較します。第3・第6・第7音を一つずつ変え、そのつど{{A}}に戻ります。",
      "自然短音階、和声的短音階、旋律的短音階は異なります。和声的短音階は第7音を半音上げます。"
    ],
    [
      "メジャーペンタトニックスケール",
      "メジャーペンタトニックは1–2–3–5–6の5音です。長音階の第4音と第7音を省くと、隣り合う音に半音間隔がなくなります。",
      "{{A}}、{{B}}、{{C♯}}、{{E}}、{{F♯}}を探します。この5音で短い問いかけと応答を作り、応答を{{A}}で終えます。",
      "同じ主音のマイナーペンタトニックと第3音を比較します。和音上で安定した終わりにしたいときは構成音を選びます。"
    ],
    [
      "ブルーススケール",
      "マイナーブルーススケールはマイナーペンタトニックに♭5を加えた1–♭3–4–♭5–5–♭7です。追加音は緊張感を作り、経過音としてよく使われます。",
      "{{A}}のブルーススケールで{{D}}–{{E♭}}–{{E}}を弾きます。次は{{E♭}}で短く止まり、{{E}}から{{A}}へ解決します。",
      "ペンタトニック練習画面は基本の5音を表示します。追加のブルーノートは耳で確かめながら弾きましょう。"
    ],
    [
      "モード（旋法）",
      "モードは全音階の音を異なる主音の周りに組織します。ドリアンの度数は1–2–♭3–4–5–6–♭7で、自然短音階との違いは長6度です。",
      "{{D}}の持続音を背景に{{D}}ドリアンを弾きます。{{B}}と、{{D}}自然短音階の{{B♭}}を比較します。",
      "長音階を第2音から弾くだけではドリアンになりません。伴奏やフレーズの解決によって主音を確立します。"
    ],
    [
      "ペンタトニックのポジションをつなぐ",
      "5つのポジションは同じ音の集合を重なり合う形で示します。個別の形として覚えるより、共通の音を見つけることが大切です。",
      "{{A}}マイナーペンタトニックを弾きやすい範囲で弾きます。一本の共通する弦で次の音へ移動し、拍を止めずにフレーズを続けます。",
      "各ポジションで主音と第3音を探します。指板全体を移動する前に、2音だけのつなぎを練習しましょう。"
    ],
    [
      "コードの転回形",
      "三和音の最低音が根音なら基本形、第3音なら第1転回形、第5音なら第2転回形です。",
      "{{A}}–{{C}}–{{E}}、{{C}}–{{E}}–{{A}}、{{E}}–{{A}}–{{C}}の順に低い音から弾きます。同時に鳴らすのが難しければ一音ずつ弾きます。",
      "弦の並びではなく実際に鳴っている音高を確認します。ハイGのウクレレでは新しいフォームが必ずしも別の転回形とは限りません。"
    ],
    [
      "メジャーコード（長三和音）",
      "長三和音は1–3–5で構成されます。根音から長3度まで4半音、完全5度まで7半音です。",
      "{{C}}メジャーを{{C}}、{{E}}、{{G}}から作ります。一音ずつ探し、弾きやすいボイシングまたはアルペジオで弾きます。第3音だけ半音下げてマイナーと比べます。",
      "構成音を重ねたり順番を変えたりしても、同じ和音の性質を保つことができます。"
    ],
    [
      "マイナーコード（短三和音）",
      "短三和音は1–♭3–5で構成されます。根音から短3度まで3半音で、完全5度は同じ根音の長三和音と共通です。",
      "{{A}}マイナーを{{A}}、{{C}}、{{E}}で作り、{{A}}、{{C♯}}、{{E}}と比較します。第3音だけを変えて響きの変化を聴きます。",
      "長三和音を短三和音に変える際に第5音は下げません。第5音まで下げると別の種類の和音になります。"
    ],
    [
      "セブンスコード（七の和音）",
      "七の和音は三和音に第7音を加えます。属七は1–3–5–♭7、メジャーセブンスは1–3–5–7、マイナーセブンスは1–♭3–5–♭7です。",
      "{{G}}、{{B}}、{{D}}、{{F}}をアルペジオで弾きます。{{F♯}}を使ったメジャーセブンスと比較し、属七から{{C}}メジャーに解決します。",
      "フォームを覚える前に構成音の公式を理解します。コード記号は和音の内容を示し、特定の運指だけを表すものではありません。"
    ],
    [
      "音階のダイアトニックコード",
      "音階の音を一つおきに重ねるとダイアトニック三和音ができます。長音階の順はI、ii、iii、IV、V、vi、vii°（長、短、短、長、長、短、減）です。",
      "{{C}}メジャーから始め、1–3–5、2–4–6、3–5–7の順に音を重ねます。オクターブを越えて残りの度数も作ります。",
      "二つの3度の半音数から各三和音の種類を確認します。第7度の三和音は減5度を持つ減三和音になります。"
    ],
    [
      "コード進行",
      "コード進行は和音を順序立てて並べたものです。ローマ数字で音階上の度数を示すと、同じ進行を別の調に移調できます。",
      "{{C}}メジャーでI–V–vi–IV、つまり{{C}}メジャー、{{G}}メジャー、{{A}}マイナー、{{F}}メジャーを弾きます。各和音を4拍ずつ保ち、ベースでは根音や構成音を弾きます。",
      "主音から離れて戻る動きを聴きます。4つのコード名だけでなく度数で覚えて移調しましょう。"
    ],
    [
      "五度圏（サークル・オブ・フィフス）",
      "五度圏は完全5度の関係で調を並べます。{{C}}から時計回りに{{G}}、{{D}}、{{A}}、{{E}}の長調が続き、一つ進むごとに調号のシャープが一つ増えます。",
      "{{C}}メジャーを選び、隣の{{F}}と{{G}}（IVとV）を探します。{{G}}メジャーに移って同じように隣接する調を確認します。",
      "平行調の長調と自然短調は調号を共有しますが、主音は異なります。五度圏は関係を示すもので、他の和音を禁止する規則ではありません。"
    ],
    [
      "CAGEDシステム",
      "ギターのCAGEDは{{C}}、{{A}}、{{G}}、{{E}}、{{D}}の5種類のオープンコードの形をつなぐ考え方です。閉じた形は音程を保ったまま移動できます。",
      "ギターでは隣り合う二つのフォームで根音を見つけ、構成音をつなぎます。ベースやウクレレではギターの5つの形をそのまま使わず、移動可能な構成音の位置をつなぎます。",
      "フォーム名と実際に鳴る和音の根音を混同しないようにします。ベースとウクレレには調弦に合った運指が必要です。"
    ],
    [
      "指板の音を覚える方法",
      "すべての位置を独立して覚えるより、基準点と音の関係を覚えましょう。開放弦と12フレットは固定された目印になります。",
      "{{A}}を選び、図を使って各弦の{{A}}を探します。図を見ずに繰り返し、次の練習では別の音も加えて交互に探します。",
      "間隔を空けて思い出す練習をします。見ずに音を答え、確認してから後でもう一度試します。速さより正確さが重要です。"
    ],
    [
      "根音と主音を見つける",
      "根音は和音の名前の基準、主音は調の中心です。一致する場合もありますが役割は異なります。根音の位置が分かると音階や和音の形を理解しやすくなります。",
      "図の{{A}}をすべて探します。一つを{{A}}マイナーのアルペジオの出発点にし、別の音域にある{{A}}でも試します。",
      "転回形の最低音は必ずしも根音ではありません。最低音だけで判断せず、和音の音程構造から根音を見つけます。"
    ],
    [
      "テンポと拍",
      "テンポは1分間の拍数（BPM）です。60 BPMでは1拍が1秒、120 BPMでは0.5秒になります。",
      "メトロノームを60 BPMに設定し、8拍の間1クリックにつき1音を弾きます。次に4拍ごとの第1拍と第3拍だけ弾きます。",
      "何度か正確に弾けてからテンポを上げます。休符にも長さがあります。次の音を急いで弾かないようにします。"
    ],
    [
      "拍の分割（サブディビジョン）",
      "拍を等しい長さに分けることをサブディビジョンといいます。4分音符1つは8分音符2つ、または16分音符4つと同じ長さです。",
      "ゆっくり1 & 2 & 3 & 4 &と数え、各位置で弾きます。次はメトロノームの速さを変えずに1拍を4等分します。",
      "分割数を変えても拍の速さは保ちます。三連符では1拍を2つや4つではなく3つに等分します。"
    ],
    [
      "拍子記号",
      "拍子記号は小節内の拍のまとまりと音符の基準を示します。4/4は4分音符4つ、3/4は3つです。6/8は通常、付点4分音符2拍として感じます。",
      "4拍を数えて最初を強調し、次に3拍で繰り返します。最後に8分音符6つを1–2–3、4–5–6に分け、1と4を強調します。",
      "拍子の分母はテンポではありません。同じ4/4でも曲によって速さは大きく異なります。"
    ],
    [
      "ストロークとピッキングのリズム",
      "音を出さない動きも一定に保つと拍が安定します。ギターやウクレレではストローク、ベースでは指やピックの交互の動きを使えます。",
      "8つの等しい分割を数え、第1拍、第3拍、第2拍の裏で音を出します。他の動きでは弦を鳴らしません。ミュートした弦や一音から始めましょう。",
      "ミュートしたアタックは休符とは違います。休符では音を止め、弦を弾かずに拍を保ちます。"
    ],
    [
      "コードトーンを狙う",
      "コードトーンはその時に鳴っている和音の構成音です。根音、第3音、第5音を着地点にすると、メロディーが和音の変化と結びつきます。",
      "{{A}}マイナー上で{{A}}、{{C}}、{{E}}のどれかにフレーズを着地させます。{{C}}メジャーに変えて{{G}}で終わることも試します。",
      "非和声音も表現に使えます。隣接音から目標音に近づき、解決するタイミングを耳で判断します。"
    ],
    [
      "音楽的なフレーズの作り方",
      "フレーズはリズムや音の動き、解決点を持つまとまりのある音楽的な考えです。音階は材料を提供し、フレージングが方向性を作ります。",
      "{{A}}マイナーペンタトニックから3音を弾き、1拍休んで異なるリズムで応答します。同じ音を使って終わり方を変えてみましょう。",
      "短いフレーズを二つ録音して比較します。すべての拍に音を詰め込まず、分かりやすいリズムの動機と間を作ります。"
    ]
  ]
};

// Append only complete localized curricula; the existing routes remain stable.
for(const [locale,lessons] of Object.entries(editorialCopy)){
 const additions=expansionCopy[locale];
 if(!additions||additions.length!==expansionTopics.length||additions.some(row=>row.length!==4||row.some(value=>!value.trim())))throw new Error('Incomplete expansion: '+locale);
 editorialCopy[locale]=[...lessons,...additions];
}
editorialTopics.push(...expansionTopics);
