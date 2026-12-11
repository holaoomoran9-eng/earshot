# Earshot privacy policy (draft)

> **Draft for review.** Written by the build agent from `docs/SPEC.md` sections 8 and 10 and checked
> against the code on branch `m5-catalogue-app` (December 2026). It is not legal advice. A qualified
> person must review it before launch (SPEC §14). Every `[TO DECIDE: …]` is a gap the owner or the
> reviewer must fill. The section "Notes for the reviewer" at the end is not part of the published
> policy.

Last updated: [TO DECIDE: publication date]

## The short version

- Earshot shows people near you the song you are playing, **only while you have sharing switched
  on**, and shows you theirs.
- There is no account. We never ask for your name, email, phone number, contacts or location.
- Nearby phones swap a random code over Bluetooth. That code changes every 15 minutes and means
  nothing without our server.
- Our server keeps what you are playing for **2 hours** after the song ends, and then deletes it.
- Your history of songs you caught stays **on your phone**.
- You can delete everything we hold about your phone from inside the app, at any time.
- No ads, no analytics, no tracking, no selling of data.

## 1. Who we are

Earshot is operated by [TO DECIDE: legal name of the owner or company], [TO DECIDE: postal
address], referred to as "we" in this policy. We are the controller of the personal data described
here.

Contact for privacy questions: [TO DECIDE: privacy contact email].
[TO DECIDE: data protection officer or EU representative, if one is required.]

## 2. What Earshot does, in one paragraph

When you turn sharing on, Earshot reads the title and artist of the song you are playing in a
supported music app and sends it to our server. Your phone broadcasts a random code over Bluetooth
Low Energy. A phone nearby that also has sharing on picks up the code and asks our server what song
that code was playing. Our server answers with the song only, never with anything that identifies
you or your phone. When sharing is off, Earshot does not broadcast, does not listen for other
phones and does not contact our server, unless you start an action yourself, such as deleting your
data.

## 3. What we collect and why

### 3.1 On our server

| What                                                                                                                                                                                                                  | Why                                                                                        | How long we keep it                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| **An anonymous install record**: a random identifier created by our server, a hash of a secret your phone keeps, the platform (Android or iPhone), the app version, when it was created and when it last contacted us | To recognise your phone's requests without an account, and to enforce limits against abuse | Until you use "Delete my data", or 180 days after your phone last contacted us                                               |
| **Bluetooth codes** issued to your phone: a random 10-byte code for each 15-minute period, with its start and end time                                                                                                | So a nearby phone can ask what you were playing                                            | 2 hours after the end of the 15-minute period                                                                                |
| **What you are playing** while sharing: title, artist, album and length as your music app reports them, when it started, when it was last confirmed and when it ended                                                 | To show people nearby the song you are playing                                             | 2 hours after the song ends (a song that stops being confirmed counts as ended 12 minutes after its last confirmation)       |
| **Reactions you receive**: the type of reaction (one of five fixed reactions), the song title and artist it was about, and the time. The sender is not recorded                                                       | To show you that someone nearby reacted                                                    | 30 days                                                                                                                      |
| **How many people your music reached**, one number per day                                                                                                                                                            | To show you "your music reached N people today"                                            | 30 days                                                                                                                      |
| **Blocks you make**: that your install blocked another install, and when                                                                                                                                              | So neither of you sees the other again                                                     | Until either install is deleted                                                                                              |
| **Reports you make**: the song title and artist, the reason you chose (offensive, not music, other), the time, and which installs were involved                                                                       | To review abuse                                                                            | 90 days. If either install is deleted earlier, the link to that install is removed and only the song, reason and time remain |
| **One-way keyed fingerprints** of "this phone already asked about this code" and "this phone already counted towards that phone's reach today"                                                                        | To answer each code once and to count reach only once a day                                | Until the 2-hour window for that code closes, or 48 hours                                                                    |
| **Song catalogue**: titles, artists, albums, cover links and MusicBrainz identifiers of songs                                                                                                                         | To show the official song text and cover instead of text typed by a phone                  | Kept; this is information about recordings, not about people                                                                 |

We do **not** store your IP address in our database or in our application logs. While a request is
being handled, the IP address is used for one thing: limiting how many new installs can register
from one address per hour. That counter lives in memory only. [TO DECIDE: our hosting provider
keeps access logs, which contain IP addresses, for at most 7 days (SPEC §14). Name the provider and
confirm the period.]

Our application logs record only the type of request, its route and its result. They never contain
the content of requests, codes, secrets or IP addresses.

[TO DECIDE, only if device attestation is switched on at launch: "When your phone registers, it
asks Google Play Integrity (Android) or Apple App Attest (iPhone) to confirm that it is running the
genuine Earshot app. We check that answer once and do not keep it." Confirm against the M6 backend
implementation.]

### 3.2 On your phone only

These never leave your phone, except the secret, which your phone sends to our server with each
request to prove it is the same install.

| What                                                                                                                                                             | How long it stays                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Songs you caught from people nearby: title, artist, album, cover link, time, whether you hid it or reacted to it, and an encrypted reference our server can read | 7, 30 or 90 days, as you choose in Settings (30 by default)                  |
| Reactions you received                                                                                                                                           | 30 days                                                                      |
| Your settings, the music apps you allowed (Android), and small working state such as daily reach totals for the last 14 days and codes waiting to be looked up   | Until you use "Delete my data" or remove the app                             |
| Your phone's own upcoming Bluetooth codes and the end time of your sharing session                                                                               | Until they expire                                                            |
| Codes picked up from nearby phones, waiting to be looked up                                                                                                      | Until looked up, or 2 hours                                                  |
| The secret that identifies your install to our server, in the iPhone Keychain or the Android Keystore                                                            | Until you use "Delete my data" [TO DECIDE: see note R3 on iPhone reinstalls] |

### 3.3 What other people see

A person nearby with sharing on sees the song (title, artist, album and cover from the music
catalogue) and roughly when it was caught. They do not see your name, your phone, where you are,
how far away you are or in which direction. Two catches of you never look alike to them, so the app
cannot tell them "this is the same person as yesterday".

They may still guess it is you if few people are around. Earshot says so before you turn sharing
on.

If someone reacts to your song, you see "Someone nearby reacted"; you never see who.

### 3.4 What Earshot never collects

- Your location. Earshot does not request a location permission on Android or iPhone.
- Your notifications. On Android, Earshot needs "notification access" only because Android grants
  access to the music player through it. Earshot does not read or store your notifications.
- The name of the music app you use. It never leaves your phone.
- Your contacts, microphone, photos, files, advertising identifier or any account.
- Crash reports or usage analytics. Earshot contains no analytics or advertising software.

### 3.5 Your phone's Bluetooth name

Any phone that connects to yours over Bluetooth can read your phone's Bluetooth name, which you set
in your phone's settings. This is how Bluetooth works and Earshot cannot hide it. Earshot never
reads, sends or shows that name. If your phone's name contains your own name, rename it.

## 4. Where the data comes from

- **Your music app.** On Android, from the music apps you allow in Earshot (for example Spotify,
  YouTube Music, Apple Music, Deezer); Earshot reads the title, artist, album and length of the
  song playing. On iPhone, from Apple Music only, with your permission to access your media
  library; Earshot reads the same fields of the song playing in Apple's Music app.
- **Nearby phones**, which give your phone their random codes over Bluetooth.
- **You**, when you react, hide, block, report or change a setting.

## 5. Legal basis

[TO DECIDE with the reviewer. Draft proposal:]

| Processing                                                                     | Proposed legal basis (GDPR Art. 6)                                                                                                                                                             |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sharing the song you play with people nearby while sharing is on               | [TO DECIDE: consent (Art. 6(1)(a)), given by turning sharing on after the onboarding explanation, and withdrawn by turning it off; or performance of the service you asked for (Art. 6(1)(b))] |
| The anonymous install record, codes and reach counts needed to run the service | [TO DECIDE: performance of a contract (Art. 6(1)(b))]                                                                                                                                          |
| Rate limits, blocks, reports and keeping reports for 90 days                   | [TO DECIDE: legitimate interest in keeping the service safe (Art. 6(1)(f))]                                                                                                                    |
| Song catalogue lookups                                                         | [TO DECIDE: legitimate interest; the lookup carries no information about you]                                                                                                                  |

[TO DECIDE: whether listening habits combined with being nearby can reveal special-category data
(for example religious music) and whether Art. 9 applies.]

## 6. Who else receives data

We do not sell data and we do not share it for advertising.

| Recipient                                                                    | What they receive                                                                                                                                                                                                                         | Why                                                                                                                    |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [TO DECIDE: hosting provider name, country] — our processor                  | Everything stored on our server (section 3.1), and IP addresses in its access logs for at most 7 days                                                                                                                                     | To run our server and database. [TO DECIDE: region; the default plan is the EU (SPEC §16). Data processing agreement.] |
| **MusicBrainz** (MetaBrainz Foundation, USA)                                 | From our server only: the title and artist of a song, to find it in the public catalogue. Nothing about you or your phone is sent, and the request comes from our server's address, not yours                                             | To show official song text instead of text typed by a phone                                                            |
| **Cover Art Archive** (MetaBrainz Foundation with the Internet Archive, USA) | Our server checks whether a cover exists. Then **your phone loads the cover image directly** from `coverartarchive.org` and `archive.org`. Like any website you visit, those services see your phone's IP address and the image requested | To show album covers. [TO DECIDE: a cover proxy (SPEC §15) would remove this; until then, say it plainly as here]      |
| **Apple** or **Google**                                                      | Only what their platforms process themselves when you install and run apps; Earshot sends them nothing. [TO DECIDE: add Play Integrity / App Attest if attestation is on]                                                                 | Platform services                                                                                                      |
| People nearby                                                                | The song, as described in section 3.3                                                                                                                                                                                                     | That is the purpose of the app                                                                                         |

[TO DECIDE: transfers outside the EEA. MusicBrainz and the Cover Art Archive are in the USA. The
data our server sends them is not personal data; the cover image requests from your phone expose
your IP address to them.]

## 7. Your choices and rights

- **Turn sharing off** at any time. Sharing also ends by itself after the time you chose (1, 3 or
  8 hours, or until you turn it off).
- **Choose which music apps** Earshot may read (Android).
- **Switch reactions off.** You will neither see nor be notified of reactions. Reactions sent to
  you are still deleted by our server after 30 days.
- **Clear history** removes the songs you caught from your phone.
- **Delete my data**, in Settings, deletes everything our server holds about your install in one
  step (install record, codes, songs played, reactions received, reach counts and blocks), then
  wipes Earshot's data on your phone and returns to the start. Reports you made or received are
  kept for their 90 days without any link to your install.
- **Removing the app** without using "Delete my data" leaves the server record until it is deleted
  automatically 180 days after your phone last contacted us. Songs played are deleted within
  about 2 hours in any case.

Under the GDPR you have the rights of access, rectification, erasure, restriction, objection and
portability, and the right to complain to a supervisory authority ([TO DECIDE: name the lead
authority]). Because there is no account, we cannot find "your" data from a name or email address:
we can only act on the install that makes the request. "Delete my data" in the app is therefore the
way to exercise erasure. [TO DECIDE: how a request for access or portability is handled, for
example an in-app export, or an answer explaining that the only server data tied to an install is
listed in section 3.1.]

## 8. Security

- All traffic between the app and our server uses HTTPS in released versions.
- Your install's secret is stored on our server only as a hash.
- The link between a Bluetooth code and an install exists only on our server and is never sent to
  another phone.
- The reference to a catch that your phone keeps is encrypted with a key only our server holds.
- The Bluetooth broadcast carries a version number and the random code, nothing else.

## 9. Age

Earshot is for people aged **16 and over** [TO DECIDE: confirm the minimum age per country]. The app
asks you to confirm your age before it registers your phone. We do not knowingly collect data from
younger people; if you believe a younger person uses Earshot, contact us at [TO DECIDE: contact].

## 10. Changes

If we change this policy we will update the date at the top and, for important changes, tell you in
the app. [TO DECIDE: where the policy is published, its URL, and the URL set in the app's
Settings.]

## 11. Contact

[TO DECIDE: legal entity, address, email.]

---

## Notes for the reviewer (not part of the published policy)

### Open questions for the reviewer

1. **Consent.** Is turning sharing on, after the onboarding explanation, valid consent under GDPR
   Art. 6(1)(a) and 7 for sharing listening habits with people physically nearby? Is a separate
   explicit consent step needed? Does the onboarding wording in SPEC §10 ("What onboarding must
   say") meet the information duty of Art. 13?
2. **Special categories.** Can listening habits combined with proximity reveal Art. 9 data (religion,
   political opinion, sexual orientation through music choices)? If so, which exception applies?
3. **DPIA.** SPEC §10 notes that listening habits combined with proximity are personal data. Is a
   data protection impact assessment required (Art. 35: new technology, observation of people in
   public spaces)? The threat table in SPEC §10 is a starting point for one.
4. **Minimum age.** The default is 16 and over, self-declared (SPEC §16). Is 16 right for each
   launch country (Art. 8 allows 13–16 for consent), and is self-declaration enough?
5. **Is the install record personal data?** The server keeps a random install id and the songs
   played for 2 hours, with no name, email or IP. We treat it as personal data (pseudonymous).
   Confirm.
6. **Access and portability without an account.** Is in-app deletion enough, or is an in-app export
   needed?
7. **Cover Art Archive.** The phone loads cover images directly, exposing its IP address to the
   MetaBrainz Foundation and the Internet Archive in the USA. Is disclosure enough, or should a
   cover proxy (SPEC §15) be built before launch?
8. **Host access logs.** SPEC §14 limits them to 7 days. Confirm with the chosen host, and whether
   a processing agreement covers them.
9. **Terms of use** are not drafted yet (SPEC §14).

### Remarks on the code found while drafting (details in `docs/progress/M6-docs.md`)

- R1. Device attestation (M6) was in progress when this draft was written; the attestation
  paragraph in 3.1 must be checked against the final code.
- R2. Android Auto Backup is on in the generated project (`allowBackup="true"`); only the secure
  store is excluded. The local history and settings can be copied into the user's Google backup,
  and on iPhone into iCloud or device backups. That is the user's own backup, but "stays on your
  phone" should be confirmed or backups excluded.
- R3. On iPhone the Keychain can survive removing the app. A reinstall may then reuse the old
  secret and continue the old install record. Either say so, or have the app discard a leftover
  secret on a fresh install.
