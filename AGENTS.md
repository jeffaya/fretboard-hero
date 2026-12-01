# GitHub Actions

Keep the two workflows in `.github/workflows/` and use the Node.js version in `.node-version` for all Node commands.

- **Deploy** runs the unit suite, the Android release and native tests, and every Playwright project on pull requests, merge groups and pushes to `main`. Keep the job name `Required regressions` stable. It must fail if any prerequisite fails, is cancelled or is skipped. Require this check in the rules for `main`.
- Publish the Cloudflare Worker and export Google Play visuals only after successful regressions on a push to `main`.
- **Generate Android App** runs on manual dispatch. Build signed AABs for the selected instruments and include the instrument, version name and version code in the run title.
