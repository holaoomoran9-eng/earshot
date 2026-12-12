# Vice Versa brand files

**Tagline:** You see their song. They see yours.

The mark is two notes side by side, one upright and one turned over. Turn the mark 180° and it is the same shape with the two notes swapped. The wordmark does the same thing: "versa" is set turned over.

## Colours

| Name  | Hex       | Use                                   |
|-------|-----------|---------------------------------------|
| Red   | `#FF4B2B` | Brand field: app icon, store, social  |
| Ink   | `#0D0E11` | Upright note, wordmark, dark surfaces |
| Paper | `#F2F3EE` | Turned note, light surfaces           |

The same values are in `brand.json`.

## What is in each folder

| Folder    | What it is for |
|-----------|----------------|
| `logo/`   | Vector masters (`svg/`) and large transparent PNGs (`png/`) of the mark, wordmark and lockups |
| `app/`    | Icon, splash and notification files for the Expo project |
| `store/`  | App Store and Google Play listing graphics |
| `web/`    | Favicons and home-screen icons for a website |
| `social/` | Link-preview image and profile picture |

## Logo files

Each file name ends with the background it is made for.

| Ending      | Upright note | Turned note | Wordmark | Use on |
|-------------|--------------|-------------|----------|--------|
| `-on-red`   | Ink          | Paper       | Ink      | Red (the default) |
| `-on-ink`   | Red          | Paper       | Paper    | Ink or other dark surfaces |
| `-on-paper` | Ink          | Red         | Ink      | Paper, white or other light surfaces |
| `-black`    | Black        | Black       | Black    | One-colour print |
| `-white`    | White        | White       | White    | One-colour, on photos or dark print |

- `mark-*`: the two notes, transparent background, in a square with clear space built in.
- `tile-*`: the same mark on its background colour, square.
- `wordmark-*`: the name only (`ink`, `paper`, `black`, `white`), cropped tight.
- `lockup-horizontal-*`, `lockup-stacked-*`: mark and name together.

The wordmark is drawn as outlines, so no font is needed to use any of these files. It was set in Bricolage Grotesque ExtraBold, which is licensed under the SIL Open Font License 1.1.

### Rules

- Use the files as supplied. Do not retype the name, turn "versa" the right way up, recolour outside the three colours, stretch, outline or add effects.
- Keep clear space of at least half the mark's height on every side of a mark or lockup.
- Smallest sizes: mark 16 px, horizontal lockup 120 px wide. Below that, use the mark alone.

## App (Expo)

Copy the PNGs from `app/` into `apps/mobile/assets/images/` and merge `app/app-config-snippet.json` into the app config.

| File | Size | What it is |
|------|------|------------|
| `icon.png` | 1024 × 1024, no transparency | Main icon. iOS rounds the corners itself |
| `ios-dark.png` | 1024 × 1024, transparent | iOS dark appearance: the system supplies the dark background |
| `ios-tinted.png` | 1024 × 1024, greyscale | iOS tinted appearance: the system applies the tint |
| `android-icon-foreground.png` | 1024 × 1024, transparent | Android adaptive icon, mark kept inside the safe circle |
| `android-icon-monochrome.png` | 1024 × 1024, transparent | Android 13+ themed icon |
| `android-icon-background.png` | 1024 × 1024 | Plain red. The snippet uses `backgroundColor` instead; this is here if a tool asks for an image |
| `splash-icon.png` | 1024 × 1024, transparent | Splash image, made for the Ink background |
| `notification-icon.png` | 96 × 96, white on transparent | Android status-bar icon |
| `favicon.png` | 48 × 48 | Only if the web target is ever run (`web.favicon`) |
| `icon-composer-layers/` | two SVGs | Optional, see below |

Notes:

- The icon and splash keys in the snippet were checked against the Expo documentation on 12 December 2026. The app name is set to "Vice Versa"; the slug, bundle identifier and Android package are left alone.
- If the app sends notifications on Android through `expo-notifications`, its config plugin takes the icon and a tint colour: `["expo-notifications", { "icon": "./assets/images/notification-icon.png", "color": "#FF4B2B" }]`. These two keys are from memory, not checked today.
- The splash uses Ink so it runs straight into the dark app. For a red splash, use `logo/png/mark-on-red.png` as the image and `#FF4B2B` as the background.
- Optional: from Expo SDK 54, iOS can take an Icon Composer `.icon` file instead of the three PNGs (`"ios": { "icon": "./assets/app.icon" }`). To make one, open Apple's Icon Composer, set the background to `#FF4B2B`, and add `1-note-ink.svg` then `2-note-paper.svg` as layers.
- Not tested on a device build. Look at the icon on a real iPhone and Android home screen, and at the themed and tinted versions, before release.

## Stores

| File | Where it goes |
|------|---------------|
| `store/app-store-icon-1024.png` | App Store Connect, if it asks for the icon separately (1024 × 1024, no transparency) |
| `store/google-play-icon-512.png` | Google Play Console, app icon (512 × 512) |
| `store/google-play-feature-graphic-1024x500.png` | Google Play Console, feature graphic |
| `store/source/google-play-feature-graphic.svg` | Editable source of the feature graphic |

Screenshots are not included: they need the finished app.

## Website and social

```html
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:image" content="https://YOUR-DOMAIN/link-preview-1200x630.png">
```

- `web/icon-192.png`, `web/icon-512.png`: web app manifest icons.
- `web/icon-maskable-512.png`: manifest icon with `"purpose": "maskable"`.
- `social/link-preview-1200x630.png`: the picture shown when a link is shared. `social/source/link-preview.svg` is its source.
- `social/avatar-1024.png`: profile picture, with room for a circular crop.

## Before publishing

- **The name is not cleared.** A web and App Store search found a "Viceversa" social app and a Shopify app using the name. Check App Store Connect, Google Play and the trademark registers before release.
- **Red as a background** departs from the On Air rule that red means "on air" only. Either keep red for brand surfaces outside the app (icon, stores, social) or relax the rule in the design system.
