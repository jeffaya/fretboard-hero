"""Rebuild Key Finder's compact pitch filter with pip install librosa==1.0.1."""
from pathlib import Path
import json
import librosa
import numpy as np

if librosa.__version__ != "1.0.1":
    raise RuntimeError("Use librosa==1.0.1 to regenerate the checked-in table")

# Fold the spectrum by octave. At 440 Hz this dense reference grid resolves
# 1 cent offsets; all semitones share the same translated filter response.
size = 65536
sr = 1024
bank = librosa.filters.chroma(sr=sr, n_fft=size, base_c=False, octwidth=None)
positions = 440 * 2 ** (np.arange(-50, 51) / 1200) * size / sr
# Use filter power, retaining the nearest pitch and its two neighbours.
weights = np.array([np.interp(positions, np.arange(len(row)), row)
                    for row in bank[[-1, 0, 1]]]).T ** 2
weights /= weights.sum(axis=1, keepdims=True)
table = [json.dumps(row, separators=(",", ":")) for row in weights.round(7).tolist()]
path = Path(__file__).resolve().parents[1] / "web/core/key-detector.js"
source = path.read_text(encoding="utf-8")
start = source.index("  const chromaPower=")
end = source.index("  function chroma(", start)
source = source[:start] + "  const chromaPower=[\n    " + ",\n    ".join(table) + "\n  ];\n" + source[end:]
path.write_text(source, encoding="utf-8")
