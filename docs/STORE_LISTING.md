# Store listing texts

> **Draft** for App Store Connect and Play Console. "Earshot" is a working name (SPEC §16): check
> that it is free as a trademark and on both stores before launch (SPEC §14). English only at launch
> (SPEC §16). Wording follows the app's vocabulary in `docs/design/DESIGN.md`: on air, catch, echo.
> Character counts were checked with a script; keep them within the limits when editing.

## Shared facts the texts must not contradict

- Sharing works only while the user is on air, for 1, 3 or 8 hours or until turned off.
- No account, no name, no location, no chat. People nearby see a song, never a person.
- iPhone: only Apple Music can be shared. Spotify and other players cannot be read on iPhone.
- Two iPhones that are both locked find each other slowly, sometimes not at all.
- Android: any of the supported music apps (Spotify, YouTube Music, Apple Music, Deezer, Tidal,
  Amazon Music, SoundCloud, Qobuz), each switchable off.
- Earshot plays no music. "Open in" sends the user to their own music app.
- Free, no ads (SPEC §16: not commercial at launch).
- 16 and over.

## App Store (iPhone)

**Name** (30 max): `Earshot` (7)

**Subtitle** (30 max): `Hear what's playing nearby` (26)

**Promotional text** (170 max, can change without review):

> Go on air and catch the songs playing around you. No account, no location, no chat: people nearby
> see a song, never a person.

**Description** (4,000 max):

> The street is a radio. Earshot lets you hear what the people around you are listening to, and
> lets them catch yours, only while you choose to be on air.
>
> HOW IT WORKS
> • Go on air for 1, 3 or 8 hours, or until you stop.
> • Play a song in Apple Music. After a few seconds, people nearby who are also on air can catch it.
> • Songs from people passing by land on your dial: title, artist, album and cover.
> • Like what you caught? Open it in your music app, or send an echo: one of five one-tap
> reactions. They see "someone nearby" sent it, never who.
> • See how many people your music reached today.
>
> PRIVATE BY DESIGN
> • No account, no name, no profile, no chat.
> • Earshot never uses your location and shows no distance or direction.
> • Nearby phones swap a random code that changes every 15 minutes. It means nothing without
> Earshot's server, which never reveals who is behind it.
> • What you play is kept for two hours on the server, then deleted. Your catches stay on your
> phone.
> • Off means off: when you are off air, Earshot sends and receives nothing.
> • Delete all your data from inside the app at any time.
> • Someone standing close to you may guess it is you. Earshot tells you that before you go on air.
>
> GOOD TO KNOW ON IPHONE
> • Earshot can share songs playing in Apple Music only. iOS does not let apps see what Spotify or
> other players are playing. Without Apple Music you can still catch songs from people nearby and
> send echoes.
> • iPhones in the background find each other slowly. Discovery works best when Earshot is open on
> at least one of the two phones; two locked iPhones may not find each other at all. iPhones find
> Android phones more easily.
> • If you force-quit Earshot, iOS stops it from sharing until you open it again.
>
> Earshot uses Bluetooth while you are on air. Song information and covers come from MusicBrainz
> and the Cover Art Archive. For people aged 16 and over.

**Keywords** (100 max, comma-separated, no spaces needed):

`music,nearby,bluetooth,songs,discover,now playing,listening,apple music,share,commute,street,radio`
(98)

**Category:** Music (primary), Social Networking (secondary) [TO DECIDE].

**Support URL / Marketing URL:** [TO DECIDE]

**Copyright:** [TO DECIDE: legal entity, year]

**What's New (first release):** `First release.`

## Google Play (Android)

**App name** (30 max): `Earshot` (7)

**Short description** (80 max):

`Catch the songs people near you are playing. No account, no location, no chat.` (78)

**Full description** (4,000 max):

> The street is a radio. Earshot lets you hear what the people around you are listening to, and
> lets them catch yours, only while you choose to be on air.
>
> HOW IT WORKS
> • Go on air for 1, 3 or 8 hours, or until you stop.
> • Play a song in Spotify, YouTube Music, Apple Music, Deezer, Tidal, Amazon Music, SoundCloud or
> Qobuz. After a few seconds, people nearby who are also on air can catch it.
> • Songs from people passing by land on your dial: title, artist, album and cover.
> • Like what you caught? Open it in your music app, or send an echo: one of five one-tap
> reactions. They see "someone nearby" sent it, never who.
> • See how many people your music reached today.
> • Works with your phone locked and in your pocket. A notification shows you are on air, with
> Pause and Stop.
>
> PRIVATE BY DESIGN
> • No account, no name, no profile, no chat.
> • Earshot never uses your location and shows no distance or direction.
> • Nearby phones swap a random code that changes every 15 minutes. It means nothing without
> Earshot's server, which never reveals who is behind it.
> • You choose which music apps Earshot may read. The name of your music app never leaves your
> phone.
> • Earshot asks for notification access only because Android uses it to unlock the music player.
> It does not read or store your notifications.
> • What you play is kept for two hours on the server, then deleted. Your catches stay on your
> phone.
> • Off means off: when you are off air, Earshot sends and receives nothing.
> • Delete all your data from inside the app at any time.
> • Someone standing close to you may guess it is you. Earshot tells you that before you go on air.
>
> Earshot needs Android 12 or later and Bluetooth Low Energy. Song information and covers come from
> MusicBrainz and the Cover Art Archive. For people aged 16 and over.

**Category:** Music & Audio [TO DECIDE]. **Tags:** [TO DECIDE in Play Console].

**Contact details:** [TO DECIDE: email, website]. **Privacy policy:** [TO DECIDE: URL].

**Release notes (first release):** `First release.`

## Graphics to supply (SPEC §14, human)

| Asset           | App Store                                                           | Google Play           |
| --------------- | ------------------------------------------------------------------- | --------------------- |
| Icon            | 1024 × 1024                                                         | 512 × 512             |
| Screenshots     | 6.9" iPhone set at least (1320 × 2868 or the current required size) | 2–8 phone screenshots |
| Feature graphic | —                                                                   | 1024 × 500            |

Suggested screenshots, from the designed screens: Radio silence with "Go on air"; the dial with a
catch and the broadcast strip; the echo bar; Echoes with the reach figure; Welcome's "They get /
They never get" cards. Use invented sample tracks or tracks whose cover art may be shown; do not
show a real person's phone name.
