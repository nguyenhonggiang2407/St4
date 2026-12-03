# Media and source register

The four discovery films are real Blender open movies. New private journals start empty. The interface stores user-entered ratings and viewing history; none comes from these film references. REEL links to official project pages and distributes no video, soundtrack, isolated logo or trademark.

All four stills are unchanged original downloads prepared on 2026-11-05; the CSS may fit them into a different display ratio. Spring reuses the same native WebP for the homepage hero. These are authored film frames, not real-world photographs or REEL screenshots. The filmmakers do not endorse REEL.

## Film stills

| Film / local file | Original source | Attribution and license |
| --- | --- | --- |
| Big Buck Bunny — `public/media/bunny-cover.png` | [Official gallery/page](https://peach.blender.org/media-gallery/); [native image](https://peach.blender.org/wp-content/uploads/bunny-bow.png) | (c) copyright 2008, Blender Foundation / www.bigbuckbunny.org; Blender Foundation &#124; www.blender.org — [CC-BY-3.0](https://creativecommons.org/licenses/by/3.0/); [project licensing](https://peach.blender.org/about/) |
| Sintel — `public/media/sintel-cover.jpg` | [Official gallery/page](https://durian.blender.org/gallery/); [native image](https://durian.blender.org/wp-content/uploads/2010/06/03.2a_comp_000017.jpg) | © copyright Blender Foundation &#124; durian.blender.org — [CC-BY-3.0](https://creativecommons.org/licenses/by/3.0/); [project licensing](https://durian.blender.org/sharing/) |
| Tears of Steel — `public/media/steel-cover.jpg` | [Official gallery/page](https://mango.blender.org/gallery/); [native image](https://mango.blender.org/wp-content/gallery/4k-renders/02_dome.jpg) | (CC) Blender Foundation &#124; mango.blender.org — [CC-BY-3.0](https://creativecommons.org/licenses/by/3.0/); [project licensing](https://mango.blender.org/sharing/) |
| Spring — `public/media/spring-cover.webp` | [Official gallery/page](https://studio.blender.org/films/spring/); [native image](https://studio.blender.org/files/public/thumbnail/ea/65/ea65feaacf95911f39844e2ea97e68b5_m.webp) | © Blender Foundation &#124; cloud.blender.org/spring — [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/); [project licensing](https://studio.blender.org/projects/spring/pages/about/) |

CC BY 3.0 applies to the first three stills; CC BY 4.0 applies to Spring. The project notices exclude associated logos/trademarks and unrelated third-party materials; Bunny DVD cover/inlay/disc-print material is not included. Video redistribution has separate credit-scroll conditions and is outside this build.

## Film metadata

Year, title and official-page links are kept in the source manifest. Vietnamese synopsis and genre labels are original editorial descriptions. Suggested durations in the UI are whole minutes (Bunny 10, Sintel 15, Steel 12, Spring 8), rounded from the manifest; the film form lets the user correct them. They are not claimed as exact runtimes, measured viewing progress, IMDb ratings or community statistics.

## Self-hosted fonts

| Family / local file | Source and license | Use |
| --- | --- | --- |
| Bebas Neue — `public/fonts/BebasNeue-Regular.ttf` | [Pinned upstream font](https://raw.githubusercontent.com/google/fonts/61f595f96445e9c2316b50d1ba3d79ef91f72b0a/ofl/bebasneue/BebasNeue-Regular.ttf); [original SIL OFL notice](../LICENSES/fonts/BebasNeue-OFL.txt) — Copyright © 2010 by Dharma Type. | REEL / Latin wordmark only; not suitable for the full Vietnamese UI. |
| Manrope — `public/fonts/Manrope-wght.ttf` | [Pinned upstream font](https://raw.githubusercontent.com/google/fonts/b31870aff700ab7a1d74fa0c6887d95beb9e0037/ofl/manrope/Manrope%5Bwght%5D.ttf); [original SIL OFL notice](../LICENSES/fonts/Manrope-OFL.txt) — Copyright 2018 The Manrope Project Authors (https://github.com/googlefonts/manrope) | Vietnamese UI and text. |

Manrope supports Vietnamese and weights 200–800; Bebas Neue is used for the Latin wordmark. Fonts are not downloaded from a third party at application runtime. Manrope’s local filename changes only; all font bytes and notices are unchanged.

## Integrity and boundaries

The complete original image/font records, authors, source URLs, license URLs, dimensions, byte counts and SHA-256 hashes are in [the media manifest](../LICENSES/photos/manifest.json). [Font source records](../LICENSES/fonts/sources.json) preserve pinned upstream commits. Run `npm run assets:check` to verify all four images, two fonts and two original OFL notices against those hashes.

The original St4 HTML snapshot links to historical external images and fonts whose complete rights register was not established. Those assets are not included in the new public build. The new code license does not relicense them; see [source notices](../THIRD_PARTY_NOTICES.md) and [legacy scope](../legacy/README.md).
