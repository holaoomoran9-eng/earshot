# Today's tape

Branch: `tape-screen`. Started 2026-12-12.

Owner decision (2026-12-12): build the Tape tab from `docs/design` (it was left out of M4 on
2026-12-09 to avoid a photo-library permission). The export uses the system share sheet instead of
the photo library, so the permission list does not change. SPEC §9 Screens has a row for it.

## Done

- Third tab, `TAPE`, at `app/(tabs)/tape.tsx` (design `screens/tape.html`, `screens.json` "tape").
- `buildTape` (`src/ui/tapeState.ts`): today's visible encounters, oldest first, side A before noon
  and side B from noon, indexes A1… and B1…, minutes and song count for the current side. Tested.
- `Cassette` (`src/ui/radio/Cassette.tsx`): the design's cassette from the `tape*` colours and the
  `cassette` geometry in `theme.ts` (exact values from the HTML reference), scaled to the screen
  width. Hidden from screen readers; the screen gives a summary label instead.
- List folds after four rows into "+ N more on side A · side B starts at noon"; tapping it shows the
  whole tape.
- Erase (trash button): system confirmation, then `eraseToday()` deletes today's encounters on the
  phone (`EncounterStore.deleteSince`). Nothing is sent; echoes already sent stay sent. Today's
  catches also leave the dial.
- Share the tape cover: `react-native-view-shot` captures the cassette to a PNG in the cache,
  `expo-sharing` opens the share sheet. No permission is added on either platform.
- Radio silence wording goes back to the design: "Today's catches are still on your tape."

## Interpretations (listed in HUMAN_TODO)

- "N MIN" on the label is the time from the first to the last catch on the current side.
- "N songs from N strangers" counts each catch as one stranger.
- Blank tape and the erase confirmation are not designed: plain versions.

## Not done

- Device check of the shared image on iPhone and Android.
