# Sillage

Sillage is a fragrance search app for the iPhone and desktop browsers. It runs from a static build under `/sillage/`. No account, analytics or private API key is required.

## Try it at home

1. Open the Windows package and double-click **Start iPhone.cmd**. The new window prints a local address. Use the server only on a private, trusted home network.
2. Connect your phone to the same router as the PC. Open the printed address in Safari. The PC can use Ethernet. The app’s settings show a QR code for the current address.
3. Keep the PC awake and the server running. Stop sharing by closing the launcher window or running **Stop Wi-Fi.cmd**. The server shares the compiled site on TCP port 41733 with devices on the same IPv4 subnet. It accepts only reads and has no remote upload or administration endpoint.
4. Use **Start PC.cmd** for this computer alone. This uses a different browser origin. It does not share the site with the phone.

The home network address uses plain HTTP. The app can search its built-in data without an internet connection while the PC remains available. Offline launch on an iPhone requires HTTPS. A guest network, device isolation, or a firewall can block the connection. Check the current address in the launcher after a router restart. Do not forward the port to the internet.

## Search and save

- Search by brand or name. Use a plus sign between terms, for example `Dior + Vanilla`. Press Return to turn terms into removable filters. Tap an autocomplete suggestion to use its spelling.
- **Match all** requires each selected note. **Any** accepts any selected note. Brand and family constraints still apply. **Notes** lets you assign each selection to a layer. Exclusions are checked against every listed layer. An unlisted material can still be present.
- **Online** sends the selected search to 10ML. The provider requires all included notes, so online Any searches combine up to six requests. Partial or layered counts cover loaded matches. Only profiles you open or save join the on-device index. Remote and local editions may overlap.
- Select a fragrance for a clickable pyramid, source links and similar scents. Use **Compare** to place up to three bottles side by side. The heart toggles Favorite. **Add to collection** and **Edit collection** let you maintain other lists, personal ratings and notes.

## Back up the collection

Open the settings icon on Discover or Collection. Choose **Export collection JSON** and save the file to Files. Keep it private. It contains your personal lists, ratings, notes and any saved 10ML profiles referenced by your collection. History, the temporary compare list and unrelated cached profiles are omitted. **Import collection JSON** merges a backup after confirmation. Matching IDs take their values from the backup.

Data stays in IndexedDB in the current browser and origin. A temporary tab-local save protects against an immediate refresh. Storage can be cleared or evicted. Export before switching devices, browsers, IP addresses, ports or installation modes. Safari and a home-screen web app may use different storage. There is no automatic synchronization.

## Sources and limits

[Open Sillage](https://jamesawrey-arch.github.io/sillage/). The bundled catalog works offline. [The audit](CATALOG.md) describes coverage, attribution, source decisions and unresolved records. The version and snapshot date are in Settings. The photo credit index ships in [credits.txt](https://jamesawrey-arch.github.io/sillage/credits.txt).

## Build and test

Use Node.js 24 and npm. Run the following from this repository.

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

Use the preview URL ending in `/sillage/`. Run `npm run dev` while editing. To serve a production build locally, run `node scripts/local.mjs`, adding `--wifi` for trusted home network access. The portable Windows shortcuts expect a signed Node runtime and its license in `runtime/` next to `dist/` and `scripts/`.

Set `BROWSER_BIN` to a Chromium-based browser executable and run `npm run test:browser` after building. The suite uses a fresh temporary profile. Set `TEST_10ML=1` to exercise the live provider. The default browser suite expects a secure context such as localhost or HTTPS. The 30,000-row benchmark uses replicated records only for testing.

## Catalog and deployment

Run `npm run catalog` to rebuild from the pinned upstream commit plus the reviewed data in `catalog/`. Run `node scripts/audit.mjs` to count coverage. To write the enrichment queue outside the published site, run `node scripts/audit.mjs public/catalog.json test-results/gaps.json` after creating `test-results/`. All generated files are public except local test output. Keep personal backups and device profiles out of Git.

The Pages workflow runs on main, on demand, and daily at 09:27 UTC. The scheduled check uses `npm run catalog:daily`. A changed candidate must pass validation, tests, compilation and the browser suite before a separate job can record it on main. Deploy uses the tested artifact. An unchanged daily check skips publication. A failed deploy can be retried with **Run workflow**. A failed validation leaves the deployed site intact. Review rejected candidates against Git history. To roll back, revert the release commit and publish the revert.

For iPhone layout tests, set `WEBKIT_BIN` to the matching Playwright WebKit executable and run `npm run test:mobile`. Set `SNAPS` to an existing directory for captures. For the 1.0 to 1.1 migration test, also set `PREVIOUS_DIST` to a separate built copy of commit `a850198` and run `npm run test:upgrade` with WebKit and Chromium available. Use a test browser profile. `SILLAGE_URL` can point the mobile or Chromium suite at the published app.

On iPhone, keep the original Home Screen installation. Reopen it online and accept the offered update. The app scope, manifest ID, app address, personal IndexedDB store and backup schema are unchanged. Images and catalog are part of the same versioned cache. The app only removes its own previous release caches. Clearing site data or reinstalling may remove personal information.
