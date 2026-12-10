# Store assets

Dedicated distribution-listing assets. These files are separate from the shipped web app and native build resources.

## Structure

| Path | Purpose |
| --- | --- |
| `google-play/guitar/` | Guitar Fretboard Hero listing copy and alt text in all 14 app languages |
| `google-play/bass/` | Bass Fretboard Hero listing copy and alt text in all 14 app languages; visuals in `en-US/` and `fr-FR/` |
| `google-play/ukulele/` | Ukulele Fretboard Hero listing copy and alt text in all 14 app languages; visuals in `en-US/` and `fr-FR/` |
| `tools/` | Capture, render and validation scripts |

Every locale for guitar, bass and ukulele has `README.md` with copyable listing fields and `alt-text.json`. The English and French listings for all three instruments have visual sources. The Arabic, Bangla and Russian listings contain copy and draft alt text for the planned visuals. Upload files from the device folders in numeric order. `source/` contains editable artwork and capture evidence; it is not an upload folder.

Start with [the Android format reference](google-play/README.md), then the language index for [guitar](google-play/guitar/README.md), [bass](google-play/bass/README.md) or [ukulele](google-play/ukulele/README.md). The [English](google-play/guitar/en-US/README.md) and [French](google-play/guitar/fr-FR/README.md) guitar upload guides cover their visuals; Android XR remains a 2D draft because it has not been captured in an XR runtime.

## Generate the localized galleries in one run

Open **Actions → Publish Android Screenshots → Run workflow**. Select an instrument, language and device, or use **all** for the full catalogue.

| Mode | Result |
| --- | --- |
| `generate-screenshots` | Generate a downloadable `google-play-galleries` ZIP. |
| `generate-and-publish-screenshots` on `main` (default) | Generate the selected galleries and upload the verified images from that run to Google Play. |

The default `all` selection covers guitar, bass and ukulele in all 14 listing languages. A full run distributes 42 listings across 12 runners. Each language has its own manifest in the ZIP. Use **Generate Android App** for signed Android builds and releases.

| Device selection | Output per listing | Delivery in publish mode |
| --- | --- | --- |
| `phone`, `tablet-7`, `tablet-10` | Eight numbered images per device | Google Play and ZIP |
| `feature-graphic` | One opaque 1024 × 500 PNG in `icon/feature-graphic-1024x500.png` | Google Play and ZIP |
| `desktop` | Eight 1920 × 1080 screenshots in `desktop/` | ZIP for manual upload in Play Console |

For the 42 banners alone, select **feature-graphic** and leave both instrument and locale on **all**. The renderer uses an isolated copy of the current home screen, including the localized logo, tagline, ten instrument-specific actions, icons, colors, text direction and concert background. Non-English guitar banners use the app’s translated “CAGED chords” label. The archive and publisher check the banner’s SHA-256 against its manifest. This operation leaves the launcher icon and screenshot galleries untouched.

The [Play image types](https://developers.google.com/android-publisher/api-ref/rest/v3/AppImageType) do not include desktop or XR. A desktop-only run finishes before authentication. XR is excluded from generation and publication.

To generate the same files locally with Node from `.node-version`, install the dependencies and Chromium once:

```sh
npm ci --prefix stores/tools
(cd stores/tools && npx playwright install --with-deps chromium)
```

On Linux, install `fonts-noto-core` and `fonts-noto-cjk` for multilingual posters. Then run:

```sh
npm --prefix stores/tools run capture:all
```

For just the phone galleries, add `-- --device phone`. For the Japanese guitar banner, use `-- --device feature-graphic --locale ja --instrument guitar`. The worker count can be set using `--workers`. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` can select an existing Chromium executable.

Each run creates a directory under `dist/store-captures/`. The manifest lists the route, locale, device and file for each capture. Phone galleries use the existing eight-panel artwork and localized wordmarks. Tablet and desktop galleries show the app at their own screen size. Each screenshot gallery includes an extra Home capture in `source/home/` for review. The images are prepared from the web build. Apple uploads use the native iPhone/iPad assets described below.

Publication reads `stores/google-play/<instrument>/<locale>/<device>/` inside the archive from the same run. It verifies the commit, file order and all eight images for each selected slot. Captures of the home screen remain in `source/home/` for review. When Google Play has no listing for a selected language, the publisher creates it in the same Play edit using the app name, short description and full description from that instrument’s localized README. Existing listings keep their current text. Changes to tracked banners and other final artwork use the synchronization described below.

## Rebuild a single legacy listing

To rebuild the English guitar listing locally, run these commands from the repository root.

```sh
npm --prefix stores/tools ci
npx --prefix stores/tools playwright install chromium
node stores/tools/capture.cjs
node stores/tools/render.cjs
node stores/tools/export-feature.cjs stores/google-play/guitar/en-US
node stores/tools/export-icon.cjs
node stores/tools/validate.cjs
```

For another listing, set `STORE_INSTRUMENT` to `guitar`, `bass` or `ukulele` and `STORE_LOCALE` to `en-US` or `fr-FR`. Pass the matching listing directory to both `export-feature.cjs` and `validate.cjs`.

The tools require Node.js and the dependencies in `tools/package.json`. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` can select an existing Chromium executable; otherwise Playwright uses its installed browser. `STORE_DEVICE=phone` (or `tablet-7`, `tablet-10`, `desktop`, `android-xr-console`) limits a capture run.

The capture server only binds localhost. It serves the current `web/` source and supplies an unlocked configuration **only to the capture browser**. It does not edit `web/site.config.json`, modify billing or make purchases. Captures use the real app renderer and interactions, checking the active instrument ID, string count and language on every output. Quiz answers follow the active tuning; audio feedback uses the actual first root target, and the tuner uses the open A at 110 Hz (guitar), 55 Hz (bass) or 440 Hz (ukulele). Synthetic audio is routed through the app's actual microphone detector for the feedback and tuner states. This is not an audio-accuracy or hardware-compatibility certification.

The phone artwork keeps the approved continuous ribbon and eight localized messages. The screen inserts are refreshed from the local app. Bass and ukulele reuse the approved shared ribbon, feature icons and fonts; their wordmarks use the same instrument-specific crop of `web/assets/home/product-wordmarks.webp` as the application. Tablet and desktop uploads show the interface directly, in their own emulated viewports, without marketing text or a phone frame.

English feature graphics are exact copies of the shared `web/assets/instruments/<instrument>/og.png` (1024 × 500). Their masters and provenance are documented in `tools/assets/og/README.md`. The French guitar banner uses its localized `source/feature-master-fr.png`; its prompt and provenance are recorded alongside it. Website OG images remain unchanged. All app screenshots show the actual UI.

The common Android specifications live in `google-play/requirements.json`. Each locale’s `validation.json` is a generated inventory of its current files, not an input to the validator.


## Publish listing images

Merging final artwork to `main` synchronizes the affected galleries after the required checks pass. A change to one image selects its device gallery, in filename order, for that app and locale. Reordering the files changes the store order. Use numeric prefixes such as `01-map.png` and `02-penta.png`. New localized sets can be added in the same change.

| Store | Tracked exports (relative to this directory) |
| --- | --- |
| Google Play | `google-play/<instrument>/<Play locale>/phone/`, `tablet-7/`, `tablet-10/`, and `icon/feature-graphic-1024x500.png` |
| App Store | `apple-app-store/<instrument>/<Apple locale>/iphone/` and `ipad/`, using captures of the corresponding iOS build |

The instrument folders are `guitar`, `bass`, and `ukulele`. For example, commit a French iPhone series at `apple-app-store/guitar/fr-FR/iphone/01-map.png` and a Japanese one at `apple-app-store/guitar/ja/iphone/01-map.png`. The inventory validates the file contents, dimensions, order and group size. App Store presets include 1320 × 2868 for iPhone and 2064 × 2752 for iPad, in either orientation. For Play, the desktop and XR output folders are outside the supported image types of the publishing API.

### Sync tracked artwork or retry an upload

Open **Actions → Deploy → Run workflow** on `main`. Choose **publish** and a store, instrument and language, or use **all** to reconcile every prepared set. **Preview** lists the selected local galleries and counts without store credentials. The manual run only handles listing images. To preview locally, run `npm ci --prefix stores/tools`, then `node stores/tools/publish/run.mjs plan`. The optional filters are `STORE_PROVIDER`, `STORE_INSTRUMENT` and `STORE_LOCALE`.

For tracked Google Play artwork, Deploy links to the **Publish Android Screenshots** run that synchronizes the selected galleries. Deploy uploads tracked iPhone and iPad screenshots directly to App Store Connect. Choose **Re-run failed jobs** to retry. Tracked-image retries read current artwork on `main`. Generated-image retries use the gallery archive from that run. Google checks ordered image hashes and preserves ongoing reviews. Apple waits for processing and places the screenshots on the editable iOS version.

### Store access

- **Google Play.** The job uses the existing `google-play-<instrument>` GitHub environment, `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GOOGLE_PLAY_SERVICE_ACCOUNT`. Grant that service account **Manage store presence** on the target apps. Before the first screenshot upload, follow the [Google Cloud setup instructions](google-play/release-notes/README.md) to authorize the new workflow.
- **App Store Connect.** Use a team API key with the **App Manager** role or an existing suitable key. Set `ASC_ISSUER_ID`, `ASC_KEY_ID` and `ASC_PRIVATE_KEY` (the full multiline contents of the .p8 file) in GitHub Actions secrets. Repository secrets can cover all three apps, or scope credentials to `app-store-guitar`, `app-store-bass` and `app-store-ukulele`. The App Store Connect app, editable iOS version and target language localizations must exist before the upload.

[Google Play listing images API](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.images) · [App Store Connect asset placements](https://developer.apple.com/documentation/appstoreconnectapi/placing-assets-on-your-app-store-surfaces)
