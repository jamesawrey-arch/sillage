# Sillage 1.1 catalog audit

The initial build compared the deployed app at a850198 with the [Scento Team snapshot](https://github.com/Scento-com/perfume-dataset/tree/086769ecf1add770ea6646bd4d88d39f0e7cddeb). The scope here is the offline catalog. User-created records and online search results are excluded.

| Measure | 1.0 | 1.1 |
| --- | ---: | ---: |
| Published IDs | 1,480 | 1,543 |
| Distinct editions after two confirmed duplicate pairs | 1,478 | 1,543 |
| Brands | 161 | 191 |
| Distinct note labels | 423 | 531 |
| Documented year | 81 | 148 |
| Credited perfumer | 70 | 111 |
| Documented concentration | 1,229 | 1,290 |
| Three populated layers | 1,389 | 1,429 |
| Three layers with every note placed | 1,389 | 1,422 |
| Unordered lists | 91 | 108 |
| Photographed bottles | 0 | 54 |
| Community ratings or review totals | 0 | 0 |
| Editorial projection and longevity | 0 | 11 |
| Measured performance or sillage scores | 0 | 0 |
| Releases dated 2026 | 0 | 15 |

Coverage counts reflect available evidence. Scento reports house and retailer sourcing. A populated pyramid is not proof that each layer was independently confirmed by a manufacturer. Dates represent the information available for the recorded edition. The prior latest dated entry was Angel Stellar (2025). The newest day-specific launch in this snapshot is [Scentbird's limited release on November 5, 2026](https://www.prnewswire.com/news-releases/scentbird-and-drift-bring-the-world-of-the-hunger-games-to-life-through-scent-with-scentbird-x-the-hunger-games-sunrise-on-the-reaping-collection-302929800.html). Other entries can have only a year. Global completeness is unknown.

## Findings

The raw file contained 1,479 rows, of which 1,388 had three layers. No original layer was dropped by storage or the search worker. The flat records already lacked placements upstream. The previous importer added Naxos, selected metadata and two individual corrections. Three concept illustrations and a botanical sprite were used in the original interface. The product component filled every other space with a featured ingredient. It also rendered blank rows for missing fields. Concentration abbreviations were absent from search.

This release adds 65 editions. Two identical source links, note lists and concentrations were reconciled after reviewing the individual names, Thé Noir 29 and Supremacy Collector’s Edition. Old IDs remain routable. Lists are combined, both memos retained and a conflicting older score recorded in the memo. Separately named flankers sharing a page remain separate, including Very Good Girl, Phantom, Invictus Victory and Club de Nuit Urban Man. Review those four shared links before relying on either edition’s composition. The Chanel press kit covers multiple distinct releases.

## Evidence and reuse

1. Explicit, edition-specific house information takes priority. A named retailer can supply layers missing from a house's key notes. Source conflicts stay unresolved when edition identity is unclear. The importer never infers a layer from a material. It deduplicates within each layer. Cross-layer repetitions, including Odyssey Spectra's cinnamon, are intentional. For Sauvage EDT, Dior's heart description takes precedence over the retailer placing ambroxan in the dry-down. For Tobacco Vanille, Selfridges provides explicit placement for six of Tom Ford's notes. Vanilla and wood sap are independently described by the brand and remain additional. The Baccarat Rouge 540 house description uses three auras, so only the explicit opening is marked. The retailer for Y EDP identifies Dominique Ropion. See the per-edition [review data](catalog/reviewed.json) for links.
2. [Scento Team, scento.com](https://www.scento.com/perfume-database), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), supplies the versioned base. Normalization, taxonomy, corrections, duplicate handling and search aliases are Sillage changes. Spice Route and Velvet Sweet are Scento editorial categories. They remain searchable and are shown in sources. Simplified family groups are navigation labels. Source descriptors have no measured strength.
3. [Wikidata structured data](https://www.wikidata.org/wiki/Wikidata:Licensing) is CC0. The selected additions use statements with matching product references, including top, middle and base qualifiers on P5872 when present. The review data preserves entity and product URLs. No unrestricted automatic import from crowdsourced statements. House announcements and recorded press releases supplement recent editions.
4. [Data: 10ML Fragrance Index](https://10ml.com/perfume-api) provides online lookup and a small credited cache of edition-matched editorial information under its [terms](https://mcp.10ml.com/terms). Projection and longevity use the provider's five-point editorial scale. No invented public ratings, accord strengths or review counts. Online profiles have their own IDs to preserve saved entries. Sillage similarity scores are calculations, separate from performance and community scores.
5. Photos have individual credits, license, original URL and content digest in [the image manifest](catalog/photos.json). [Open Beauty Facts](https://world.openbeautyfacts.org/data) product images use CC BY-SA 3.0. Selected photos were visually checked against the product and edition. The original images include some packaging and labels and may be low resolution. Commons license details vary per image. The app serves unchanged files with a contain layout for bottles and circular display for notes. The existing botanical illustration sprite remains available for a few notes without a licensed photo. No ingredient art is used in a product container.
6. The [Fragrantica terms](https://www.fragrantica.com/Terms-of-Service.phtml) restrict automated extraction and dataset creation. No license was established for Parfumo bulk redistribution or manufacturer image mirroring. Reposted scraped collections were excluded. [Fragella documentation](https://api.fragella.com/docs.html) describes AI-generated imagery. No account, paid API, subscription, or external database was added. Neither update cadence nor comprehensive coverage was assumed for any external source.

## Maintenance

Daily checks use the current Scento commit with a pinned license hash. The job validates source identities, edition collisions, previous data retention, years, notes, source links and the photo manifest. One exact 10ML editorial profile rotates per day. All local images are hash checked on every build test. Four upstream photo URLs rotate daily. A missing local file can be restored from its reviewed URL only when the bytes match. New photographs need license and edition review before automatic retrieval is allowed. A source outage cannot substitute a different bottle. Additions from other publishers remain curated. No permission for broad photo harvesting is assumed.

The app rebuilds the search index on startup from the installed snapshot. A no-change check never restamps the catalog. The displayed date belongs to the validated catalog inside the published artifact, separate from workflow polling time. The previous version is in Git. Browser state is stored outside deployment artifacts. See the [maintenance commands](README.md#catalog-and-deployment).
