# Project illustrations

The hosted editorial feed uses original CommonJam illustrations in `public/art/finds.webp`. The six-column sheet follows the order in `lib/editorial.ts`. These are illustrations of the concepts behind the projects. They contain no screenshots or maker logos.

## Projects asking for help

`public/art/help-picks.svg` holds the covers for image numbers 100 to 112, in a 4 by 4 sheet with the last three cells free. Each cell is a nested 100 × 100 `svg` with a comment naming its listing. The covers are original flat drawings of the idea behind each project, with no text, maker logos or copied game designs. Rows show about the middle three quarters of a cell's height and the wider previews show less, so keep the subject between 20 and 80.

The nine cells in `public/art/launch-picks.svg` start at 120. The first two rows hold covers 120 to 125. Keep their order aligned with the launch requests in `lib/server/help-requests.ts`.

## Link previews

Run `npm run cards -- --site-only` to redraw just the general CommonJam card from the [tagline and homepage description](../lib/jam.ts). Check the result at phone width and bump the `shareImage` version when the image changes.

Each hosted listing has a 1200 × 630 card in `public/art/share`, drawn by the same code as the card in the Share panel. After adding a listing or changing its title, maker or cover, run `node scripts/share-cards.mjs` and commit the images with `lib/share-cards.json`. The lockfile includes [Playwright](https://playwright.dev). Install its browser once with `npx playwright install chromium`, then run `npm run cards`. Inspect the generated card at phone width. A listing without a current card uses the general CommonJam image.

## Local fictional walkthrough

The nine opening tiles and logo are CommonJam artwork. The second sheet is an additional illustration made for this preview with the built-in OpenAI image generator. The projects are illustrative.

## Brief for the second sheet

Use case: ui-mockup. A single precise square 4 by 4 sprite atlas, exactly sixteen independent, bright, compelling miniature project cover images. Each tile identical square size (25% width by 25% height), edge to edge, no gutters or frames. Absolutely NO text or logos anywhere. Saturated art direction, each tile radically distinct in style, subject and color. Strong central focal points in middle 55% of every tile. Beautifully composed and compelling at tiny size. No gaps.
Top row from left: 1. Dense radiating pink spirograph drawing against black, glowing thread. 2. Four riso inks superimposed circles and triangles in bright ultramarine and red on paper, tactile Japanese design. 3. Moody miniature lighthouse on rocky islet under indigo sky, amber light. 4. Aerial islands in turquoise sea, vintage map print.
Second row: 1. A tiny yellow embossed smiley character at the center of a bright red pixel game maze. 2. Cyan and orange planets on dark starry sky with fine orbital tracks, beautiful astronomical diagram. 3. Closeup ivory white daisies on green bathed in sunlight. 4. Kaleidoscopic mirrored butterflies in yellow and cornflower blue.
Third row: 1. Detailed macro photo of suspended drops inside an orange and pink lava lamp. 2. Ultra-cute isometric violet and green voxel city on pale pink sky. 3. Folded geometric cobalt blue paper bird on lemon backdrop. 4. Top down photo of lots of colorful square Pantone chips scattered on a studio table.
Bottom row: 1. Psychedelic green landscape silhouette and yellow sun, 1970s Japanese print. 2. Ceramic orange dice falling down across turquoise blue field, studio photograph. 3. Tall undulating ocean waves in a navy and ivory woodcut. 4. Photographic macro abstract iridescent soap bubble, perfect circle in deep black space.
Output square. Use a strict equal sized 4x4 grid, 4 images in EACH of 4 rows.

## Founding identity, 24 December 2026

Use the supplied vector signature at a minimum width of 180 px. Keep half its height clear on each side. The ink and reverse files use the same outlines, including the four open eyes. Use the separate 16 px drawing for the tab icon. The two figures represent the maker and the first person they show.

The project keeps its original colors. Use Ink on Paper, Jam for primary actions, Butter for changes and Lilac for private notes. Label illustrations. Before using a live capture, obtain the maker’s permission and confirm the credit. Keep the project and the maker visible in link previews. The cover and project share cards use the 1200 × 630 format.
