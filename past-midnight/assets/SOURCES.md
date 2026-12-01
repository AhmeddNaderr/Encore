# Asset sources

All character and brand art in this folder belongs to **Midnight Arcade Club** (@MidnightArcadeC).
It is used here only for an unofficial game concept by Encore Studio. Nothing here is endorsed by the project.

Downloaded 2026-11-30 from the project's public website and public X posts.

| File | Source | Notes |
|---|---|---|
| `brand/logo.png` | https://midnightarcadeclub.com/logo.png | Fennec-head logo on red CRT, unmodified |
| `brand/logo-mark.png` | derived from `logo.png` | Fennec-head silhouette as a white alpha mask (CRT bezel removed) |
| `brand/crt-banner.webp` | https://midnightarcadeclub.com/crt/wide-ask.webp | The red CRT banner, unmodified |
| `brand/wordmark.png` | derived from `crt-banner.webp` | "MIDNIGHT ARCADE CLUB" lettering as a white alpha mask |
| `brand/tagline.png` | derived from `crt-banner.webp` | "DRESSED FOR MIDNIGHT." lettering as a white alpha mask |
| `brand/card.jpg` | https://midnightarcadeclub.com/crt/card.jpg | Social card, unmodified |
| `brand/pfp.jpg` | X profile photo of @MidnightArcadeC (pbs.twimg.com) | Unmodified |
| `brand/x-header.jpg` | X header of @MidnightArcadeC (pbs.twimg.com) | Unmodified |
| `nft/regular03.png` | Frame of the "REGULAR 03" pixel fennec from the X post https://x.com/MidnightArcadeC/status/2120885170173526286 | Cropped to the CRT screen |
| `nft/card-fennec.png` | Crop of the pixel fennec in `brand/card.jpg` | Cropped to the CRT screen |
| `outfits/leather.png` | Frame of https://x.com/MidnightArcadeC/status/2127433686450598073 ("Dressed for midnight.") | Leather-jacket fennec |
| `outfits/shades.png` | Frame of https://x.com/MidnightArcadeC/status/2126345314588344453 | Shades fennec |
| `outfits/mask.png` | Frame of https://x.com/MidnightArcadeC/status/2127433686450598073 | Ski-mask fennec |
| `outfits/pinstripe.png` | Frame of https://x.com/MidnightArcadeC/status/2127433686450598073 | Pinstripe-suit fennec |
| `outfits/pinksuit.png` | Frame of https://x.com/MidnightArcadeC/status/2127433686450598073 | Pink-suit fennec |

The eight clean NFT images the website cycles through (`/art/01.webp` to `/art/08.webp`) refused automated
download, so they are not included. To use them, save them from the website by hand into `assets/nft/`
(any `.png`, `.jpg` or `.webp` file there is picked up automatically and sliced into portraits).

The game slices these images at runtime (`src/render/art.ts`): crop, box-filter downscale and palette
quantization turn them into the HUD portrait, outfit icons, dialogue portraits and outfit-swap cards. The
full-body running fennec is drawn procedurally in the same palette, because the collection only has bust
portraits.
