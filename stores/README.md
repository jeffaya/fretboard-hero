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

In **Actions → Deploy → Run workflow**, choose **generate**. The defaults cover guitar, bass and ukulele in all 14 listing languages, on phones and the two Play tablet profiles. GitHub runs one job per selected language and returns one **google-play-galleries** ZIP with a manifest for each language. Pull requests that change the generator, poster masters or menu routes also produce this ZIP. Full PR galleries distribute the 42 instrument and language combinations across 12 runners, with three or four listings captured concurrently on each runner. Each language manifest records the duration of its contributing batches.

To generate the same files locally with Node from `.node-version`, install the dependencies and Chromium once:

```sh
npm ci --prefix stores/tools
(cd stores/tools && npx playwright install --with-deps chromium)
```

On Linux, install `fonts-noto-core` and `fonts-noto-cjk` for multilingual posters. Then run:

```sh
npm --prefix stores/tools run capture:all
```

For just the phone galleries, add `-- --device phone`. For one French bass listing use `-- --device phone --locale fr --instrument bass`. The worker count can be set using `--workers`. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` can select an existing Chromium executable.

Each run creates a complete directory under `dist/store-captures/`. The manifest lists the route, locale, device and file for each capture. Phone galleries use the existing eight-panel artwork and localized wordmarks. Tablet galleries show the app at their own screen size. Each listing also includes an extra Home capture per device in `source/home/`, keeping the eight established Play slots available. The images are prepared from the web build. Apple uploads use the native iPhone/iPad assets described below.

For a listing update, copy the generated `stores/` tree onto the repository and include the desired galleries in the PR. Exports retain the extension of existing tracked slots. Merging the final images triggers the existing publishing workflow.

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

### First sync or retry

Open **Actions → Deploy → Run workflow** on `main`. Choose **publish** and a store, instrument and language, or use **all** to reconcile every prepared set. **Preview** lists the selected local galleries and counts without store credentials. The manual run only handles listing images. To preview locally, run `npm ci --prefix stores/tools`, then `node stores/tools/publish/run.mjs plan`. The optional filters are `STORE_PROVIDER`, `STORE_INSTRUMENT` and `STORE_LOCALE`.

The summary links to the **Publish store listing images** run in the existing Android distribution workflow, which Google Cloud already trusts. It skips all binary builds and gives each store and app its own upload job. A failed upload can be retried using **Re-run failed jobs**. Retries read current artwork on `main`; an empty folder leaves its remote gallery in place. Google checks ordered image hashes and commits all changed groups for an app together. If changes are already in review, Google preserves that review. Retry after it completes. Apple waits for the uploaded assets to finish processing and places them on the editable iOS version. App Review and the version's release settings determine when customers see them.

### Store access

- **Google Play.** The job uses the existing `google-play-<instrument>` GitHub environment, `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GOOGLE_PLAY_SERVICE_ACCOUNT`. Grant that service account **Manage store presence** on the target apps and set up their listing languages in Play Console.
- **App Store Connect.** Use a team API key with the **App Manager** role or an existing suitable key. Set `ASC_ISSUER_ID`, `ASC_KEY_ID` and `ASC_PRIVATE_KEY` (the full multiline contents of the .p8 file) in GitHub Actions secrets. Repository secrets can cover all three apps, or scope credentials to `app-store-guitar`, `app-store-bass` and `app-store-ukulele`. The App Store Connect app, editable iOS version and target language localizations must exist before the upload.

[Google Play listing images API](https://developers.google.com/android-publisher/api-ref/rest/v3/edits.images) · [App Store Connect asset placements](https://developer.apple.com/documentation/appstoreconnectapi/placing-assets-on-your-app-store-surfaces)
