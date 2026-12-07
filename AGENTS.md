# GitHub Actions

Keep the workflows in `.github/workflows/` and use the Node.js version in `.node-version` for all Node commands.

- **Deploy** runs the unit suite, the Android release and native tests, the microphone emulator test and every Playwright project on each pull request targeting `main`. Keep the job name `Required regressions` stable. It must fail if any prerequisite fails, is cancelled or is skipped. Require this check on up-to-date pull requests before merging into `main`.
- On a push to `main`, run the Node regressions and generated page and sitemap checks, the optimized Android build and native tests, the emulator microphone test, and the `desktop-chromium` browser project. Publish the Cloudflare Worker only after `Required regressions` succeeds, then run the production smoke test. Rebuild Google Play visuals with the scripts in `stores/tools/` when needed.
- **Generate Android App** runs on manual dispatch. Build signed AABs for the selected instruments and include the instrument, version name and version code in the run title.
- **Publish Android Screenshots** generates Google Play galleries and publishes the selected listing images. Deploy dispatches this workflow when tracked Google Play artwork changes on `main`.
