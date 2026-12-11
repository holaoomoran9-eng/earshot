# Earshot design handoff

This folder is the design source for the Earshot mobile app. It is written for Claude Code.
Put it in the repository as `docs/design/` and read this file before building any screen.

Design canvas (for people): https://claude.ai/artifact/WK5TsLwJXt3r8JDUzmVqft

## Files

| File | Use |
| --- | --- |
| `DESIGN.md` | This file: concept, rules, components, screens |
| `tokens.json` | Every colour, type style, radius, spacing and size, with usage |
| `theme.ts` | The same tokens as TypeScript. Copy to `apps/mobile/src/ui/theme.ts` |
| `icons.ts` | Icon drawing data for `react-native-svg`. Copy to `apps/mobile/src/ui/icons.ts` |
| `screens.json` | Screen inventory: route, spec sections, states, actions, sample data |
| `screens/*.html` | One static HTML reference per screen, default state, inline styles. Exact values live here. |
| `source/*.dc.html` | The canvas sources, including the small state logic of the interactive screens |

## Rules for the agent

1. `docs/SPEC.md` decides behaviour. This folder decides appearance. If they conflict, stop and ask.
2. Build screens in Milestone 4 (SPEC section 12). Do not build them earlier.
3. Take every value from `theme.ts`. Do not hard-code a colour, font size or radius in a screen.
4. The HTML references are for reading, not for shipping. Rebuild each screen with React Native components. Never embed them in a WebView.
5. The frame is 390 x 844. Lay screens out with flex so they stretch to other sizes. Fixed sizes are those in `size` only.
6. Copy the wording exactly. Put all strings in the app's strings file.
7. Track names, artists and cover art in the references are invented samples. Real content comes from the API.
8. Two screens are not in the spec yet: In sync and Today's tape. Build them only after the owner confirms. Each has its rule in `screens.json`.

## Concept: the street is a radio

The app never shows a feed of cards. It shows a radio.

| Interface word | Spec term |
| --- | --- |
| On air | Sharing is on |
| Radio silence, off air | Sharing is off |
| Catch | Encounter (a resolved sighting) |
| The dial | The nearby feed, drawn as a band of time |
| Echo | Reaction |
| Reached | `reachedToday` |
| Tape | One day of local encounter history |

Two colours carry meaning and are never decorative:

- `signal` (red-orange) means "you are broadcasting". It appears only when sharing is on, and on the button that starts it.
- `echo` (lime) means "something came back or went out to a person": reach, echoes, primary actions, the In sync moment.

Everything else is ink, panel and two greys. No gradients, no shadows, no emoji.

## Type

- Bricolage Grotesque for all titles, body and buttons. DM Mono for readouts: times, counters, state labels, tab labels, always upper case with 0.08em letter-spacing.
- Load both with `expo-font`. The family names in `theme.ts` follow the `@expo-google-fonts` naming; adjust them to the names the fonts are registered under.
- React Native needs one font file per weight. Never use `fontWeight` with these families; pick the family for the weight.

## Components

| Component | Where | Anatomy and states |
| --- | --- | --- |
| `AirPill` | Dial (on and off) | 44 high, radius 22, mono label. On: `signal` border, text and filled dot, label "ON AIR". Off: `lineStrong` border, muted text, hollow dot, label "OFF AIR". The on state is a button that stops sharing. |
| `BroadcastStrip` | Dial on | Panel card, radius 16, padding 12: 44 cover, "YOU ARE BROADCASTING" in mono, track and artist on one line with ellipsis, reach count in `echo` at the right. |
| `CatchHero` | Dial on | Mono line "CAUGHT AT hh:mm" and age, 216 cover with radius 10, title style `title`, artist in muted `bodyLarge`. Centred. |
| `Dial` | Dial on and off | 100 high band, hairline above and below, `band` background. Ticks hang from the top edge: see `dial` in the tokens. One marker per catch, a 24 square of its cover with radius 4, inside a 44 touch target. The selected marker has a 2 px `signal` ring, and the 2 px `signal` needle sits on it. Time labels every 30 minutes in mono. Off air: 56 high, `tickOff` ticks, one flat line, no markers, no needle. |
| `EchoBar` | Dial on | Header row: "SEND AN ECHO" and a hint in `echo`. Five equal buttons, 56 high, radius 14, icon above a mono label. Idle: `panel` fill, `line` border. Sent: `echo` fill, `onEcho` content. Only one can be sent per catch. |
| `PrimaryButton` | Several | 52 or 56 high, radius 14, `echo` fill, `onEcho` text, style `button`. On the lime In sync screen the colours invert: `ink` fill, `echo` text. |
| `GoOnAirButton` | Radio silence | 128 circle, `signal` fill, 8 px `signalHalo` ring, two mono lines "GO" and "ON AIR" in `onSignal`. |
| `DurationPicker` | Radio silence | Four equal buttons, 52 high, radius 14, `panel` fill. Selected: `echo` border and text. |
| `TabBar` | Dial, Echoes, Tape | 64 high, hairline on top, three equal tabs, icon above a mono label. Active: `text`. Inactive: `textMuted`. |
| `ReachFigure` | Echoes | Key figure in `echo` over three concentric ring outlines, with a `subtitle` line under it. |
| `WeekBars` | Echoes | Seven columns, 64 high area. Past days `fillQuiet`, today `echo`, future days an 8 px outlined stub. Mono day letter and count under each. |
| `EchoRow` | Echoes | 56 high: 40 circle in `panel` with the echo icon in `echo`, two text lines, mono time at the right. |
| `Cassette` | Tape | 350 x 214 shell, radius 14: label with a 10 px `signal` stripe, mono line and title; window with two reels in `echo`; two screws; bottom lip. |
| `TapeRow` | Tape | 44 high, hairline on top: mono index in `echo` (A1, A2), title in `bodyStrong` then artist in muted, mono time. One line with ellipsis. |
| `CompareCards` | Welcome | Two equal cards. "THEY GET": panel card with a sample catch. "THEY NEVER GET": dashed `lineStrong` border, struck-through muted list. |
| `HonestNote` | Welcome | Radius 16, 1.5 px `echo` border, info icon and one sentence. |

## Screens

Each screen's states and actions are in `screens.json`. Read its HTML reference for exact spacing.

1. **Welcome** (`screens/welcome.html`). First onboarding step. Says what strangers get and never get, and the honest limit.
2. **On air: the dial** (`screens/main.html`). The home screen while sharing. Order from the top: `AirPill` with the time left and the settings button, `BroadcastStrip`, `CatchHero`, `Dial`, `EchoBar`, `PrimaryButton`, `TabBar`. The latest catch is selected when the screen opens. The dial shows the last two hours and scrolls back through the day.
3. **Radio silence** (`screens/silence.html`). The home screen while sharing is off. Order: `AirPill`, flat `Dial`, hero title and one sentence, `DurationPicker`, `GoOnAirButton` with the stop rule beside it, two facts, `TabBar`.
4. **In sync** (`screens/sync.html`). Full-screen modal on an `echo` background with `ink` text. Not in the spec yet.
5. **Echoes** (`screens/echoes.html`). `ReachFigure`, `WeekBars`, then the list of `EchoRow`.
6. **Today's tape** (`screens/tape.html`). `Cassette`, title and sentence, `TapeRow` list, `PrimaryButton`. Not in the spec yet.

## React Native notes

- Icons: draw the shapes of `icons.ts` with `react-native-svg`, 24 viewBox, stroke 1.8, round caps and joins, colour from the parent.
- Dial ticks: the HTML uses repeating gradients, which React Native does not have. Draw the ticks with one `react-native-svg` element or a row of views, from the `dial` tokens.
- In sync circles: the HTML uses `mix-blend-mode: multiply`. If the pinned React Native version does not support it, draw the overlap as a third shape in a darker red.
- Covers: the references draw sample covers with shapes. In the app use `expo-image` with the catalogue `artworkUrl`, and a `panel` square with the music icon when it is null.
- Safe areas: the references have no status bar or home indicator. Add safe-area insets above the top row and under the tab bar.
- Touch targets are at least 44 x 44. Every icon-only button has an accessibility label. Mono labels are decorative upper case: give screen readers normal-case text.
- Motion is not designed yet. Until it is, use no animation except the platform's default screen transitions.

## Spec changes these designs ask for

| Change | Affects |
| --- | --- |
| Reactions are called echoes; `wave` is labelled "Hi" | Wording only |
| In sync screen | New client rule, no API change |
| Today's tape tab | New client view and an image export, no API change |
| Week bars on Echoes | Needs reach per day for 7 days: store daily totals on the phone, or extend `GET /v1/inbox` |
| Three tabs: Dial, Echoes, Tape | Replaces the Nearby and Activity screens of SPEC section 9; Settings opens from the dial |

## Not designed yet

The Open in sheet; hide, block and report; Settings; onboarding steps 2 to 4; home-screen error states; Diagnostics. Do not invent them: ask for designs, or build plain versions from the tokens and flag them in `docs/HUMAN_TODO.md`.
