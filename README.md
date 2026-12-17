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

The [Scento perfume database](https://www.scento.com/perfume-database) supplies [1,479 records from 29 October 2026](https://github.com/Scento-com/perfume-dataset/tree/086769ecf1add770ea6646bd4d88d39f0e7cddeb) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Fields were selected, aliases and labels normalized and categories mapped for note exploration. The snapshot has 1,388 fully placed pyramids. Blank fields remain unavailable.

- [Parfums de Marly](https://us.parfums-de-marly.com/products/herod) provides Herod’s layer corrections. [Osmetheca](https://osmetheca.be/en/perfumes/herod.html) supplies its year and perfumer.
- [Tom Ford](https://www.tomfordbeauty.com/products/tobacco-vanille-eau-de-parfum) confirms vanilla for Tobacco Vanille. No layer was inferred.
- [Xerjoff](https://www.xerjoff.com/products/naxos-eau-de-parfum) supplies the additional Naxos record, bringing the total to 1,480. The project shortens tobacco leaf to tobacco for search.
- [Data: 10ML Fragrance Index](https://10ml.com/perfume-api) provides optional online profiles. Keep linked credit visible and observe the [terms](https://mcp.10ml.com/terms). The build contains no bulk mirror of this API. Filters and ordinary request metadata go to the provider when using Online. Personal notes and ratings stay on the device.
- Original AI-generated artwork illustrates Herod, Tobacco Vanille, Naxos and twelve note concepts. Other records display note art or a labeled fallback. Generated bottles may differ from retail packaging.
- Community scores and review totals are not included in the snapshot. The app hides unsupported sorts. A popularity rank is distinct from a rating. Performance values are displayed only when supplied. Never use a note list to infer allergy safety.

The similarity score combines shared notes (50), shared placement (18), shared accords (12), family (12), concentration (5) and shared descriptors (3). The weights are normalized over available evidence. Set comparisons use the Sørensen-Dice coefficient. Favorites and personal ratings can adjust the percentage by up to six points. Results are recommendations, not community ratings or a guarantee of similarity.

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

## Refresh the data

Review the upstream release and rights. Update the pinned commit and both SHA-256 digests in `scripts/catalog.mjs`. Inspect changes to stable identifiers, aliases, completeness and the three brand corrections. Run `npm run catalog`, review the `public/catalog.json` diff and reconcile changed expected counts in the tests. Rerun the tests and build. Commit the source, attribution and snapshot together. Existing shelves refer to stable source IDs, so plan a migration before changing those IDs.

Add another source using an adapter that returns the `Perfume` type in `src/engine.ts`. Preserve per-source identifiers, links and missing values. Keep restricted services behind a server-side proxy with spending limits. Never commit keys or export them through Vite environment variables.

## Optional future GitHub deployment

The local version does not require publishing. If publishing is authorized later, check the `origin` remote and fetch the latest branch before combining changes. Review the files in `git status`. Keep collection backups, credentials, test profiles and portable runtimes out of commits. For an empty repository, push the reviewed main branch with `git push -u origin main`. If main already exists, reconcile histories first and avoid force pushes.

In the repository settings choose **Pages → Source → GitHub Actions**. Run **Test and publish Sillage** under Actions if the first push preceded configuration. The workflow tests each push to main, builds the catalog-backed app and uploads only `dist/`. Verify the deployment URL on the completed run and test search, offline startup and a backup cycle. Site assets are public. If the repository slug changes, update the base in `vite.config.ts` and the matching paths in `index.html`, the local server and tests.

For later releases, commit reviewed changes and push to main. To roll back, revert the relevant commit and push the revert. The service worker offers an update after the replacement cache is ready. Export your collection first.

On a deployed HTTPS site, open Safari’s Share menu, select **Add to Home Screen**, enable **Open as Web App** if offered and tap Add. Open the new icon once while connected. See [Apple’s guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios). Cached information remains available offline. Online searches still require internet.

The compiled site's licenses are included in `dist/licenses.txt`. The Windows runtime has a separate license.
