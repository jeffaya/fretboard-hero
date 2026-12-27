# Essentia.js 0.1.3

Unmodified files from https://www.npmjs.com/package/essentia.js/v/0.1.3
(source https://github.com/MTG/essentia.js). Copy dist/essentia-wasm.umd.js,
dist/essentia.js-core.min.js, AUTHORS.md and LICENSE from the published tarball.
The UMD bundle embeds the native WebAssembly module.

Key Finder loads these assets inside a classic worker only during microphone use.
Its local eight-second rolling waveform is discarded when listening stops. The
Temperley estimate informs the existing cadence-aware detector. Disagreement
prevents high confidence. Failure to load the worker leaves local spectral
analysis available.

AGPL-3.0. Before distribution, review source availability, licensing and
store obligations for the combined application or obtain appropriate commercial
terms from UPF. See https://essentia.upf.edu/licensing_information.html.
