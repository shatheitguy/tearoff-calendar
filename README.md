# Calender

[![Latest release](https://img.shields.io/github/v/release/shatheitguy/tearoff-calendar?label=latest&color=d32f2f)](https://github.com/shatheitguy/tearoff-calendar/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/shatheitguy/tearoff-calendar/total?color=555)](https://github.com/shatheitguy/tearoff-calendar/releases)
[![Website](https://img.shields.io/badge/website-online-2e7d32)](https://shatheitguy.github.io/tearoff-calendar/)
[![Platform](https://img.shields.io/badge/Android-7%2B-3ddc84?logo=android&logoColor=white)](https://github.com/shatheitguy/tearoff-calendar/releases/latest/download/Calender.apk)

**[Download for Android](https://github.com/shatheitguy/tearoff-calendar/releases/latest/download/Calender.apk)** · **[Website](https://shatheitguy.github.io/tearoff-calendar/)** · **[Try it in the browser](https://shatheitguy.github.io/tearoff-calendar/app/)** · [Release notes](https://github.com/shatheitguy/tearoff-calendar/releases) · [Report a problem](https://github.com/shatheitguy/tearoff-calendar/issues/new)

A paper calendar for **Android phones, tablets and iPhone**: a daily tear-off pad and a printed wall month on paper that follows light and dark mode. Tear today's page off, stick yesterday back, add events, reminders, birthdays and notes, and keep it **in sync both ways with iCloud Calendar**.

- **Tear it off**: swipe right to left and the page folds from the corner and tears under your finger. Let go slowly and it settles back; flick and it rips. Swipe left to right and yesterday's page unfolds back on, crumpled. Up and down just fold the sheet
- **A real pad**: twin-wire binding, perforated top, a block of pages that gets thinner towards the end of the year, and a cardboard back
- **Month sheet** like a wall calendar: plain printed tiles, black numbers (white in dark mode), red Sundays and holidays. Double-tap a date to open its day; long-press it to add an event, reminder, birthday or note on it
- **Festival stickers** on Eid, Ramadan, Deepavali, Pongal, Christmas, national days and more, printed red where they're a public holiday in your region
- **1 January** gets its own gold page
- **Automatic time zone** from the phone, re-checked when you travel, or pick a city
- Year, month and day views; swipe between months, weeks and days. The day can be the tear-off page or an hour-by-hour timeline (button in the top bar)
- **Start view**: open on the month, the daily page, or wherever you left off (Settings → Start view)
- Floating toolbars: Liquid Glass on iOS 26+, a matching blurred translucent style on Android and older iOS
- Create, edit and delete events: all-day, repeating (daily, weekly, monthly, yearly), location, URL, notes; pick which calendar
- **Reminders, birthdays and notes** next to events: a reminder is a single time with an alert; a birthday repeats every year, alerts at 9 AM and shows 🎂 with the age ("🎂 Amma · 36"); a note is a dated note with no alert. The type is saved as an iCalendar `CATEGORIES` value, so other calendar apps see it too
- **Import and export** (Calendars → Import & Export): import an `.ics` file from Google, Outlook, Apple or any app as its own calendar, subscribe to a calendar link (`https://` or `webcal://`, read-only, refreshed on every sync), and export your own events as one `.ics` file through the share sheet
- Delete a single instance of a repeating event or the whole series
- iCloud sync over CalDAV: the same calendars as your iPhone, iPad and Mac. Syncs on launch, when the app opens, every 5 minutes, and on pull-to-refresh
- Edits made somewhere else are detected (ETags), so the app never silently overwrites another device's changes
- **Reminders**: set an alert on any event ("15 minutes before", "1 day before (9 AM)"…). On Android the app shows a notification for every alert, including alerts you set on your iPhone or Mac. Tap a notification to open the event
- **Tablets**: the month grid shows event titles in each day, the selected day's events appear in a side panel in landscape, sheets open as centered cards, and the app rotates
- **Holidays with emoji** for everyone: national days for your city's country (🇦🇪 Flag Day, National Day; 🇮🇳 Republic and Independence Day; Gulf, Sri Lanka, Singapore, Malaysia, US, UK and more), Eid and other Islamic days (Umm al-Qura), Deepavali, Pongal, Vinayagar Chathurthi, Christmas, Easter
- **Optional extras** (off by default, in Settings): Tamil date, Tamil panchangam (tithi, nakshatra, yoga, karanam, Rahu kalam… computed on the phone with Thirukanitha astronomy), Hijri date, and daily prayer times with notifications
- **Prayer times** from [AlAdhan](https://aladhan.com) (free, open source). The calculation method follows the city: Dubai uses the UAE method, India Karachi, and so on. Only the city's coordinates are sent
- **Prayer times widget** for the Android home screen. It follows the system theme, and the next prayer is in red
- **Five languages**: English, தமிழ், العربية, हिन्दी and മലയാളം. The language follows the phone and can be changed in Settings. Each language is shown on its own throughout: panchangam names, holidays, Hijri months, prayer names, cities and AM/PM are all in the language you pick
- **Theme**: System, Light (pure white paper) or Dark; switches and highlights follow the system accent (Material You on Android 12+)
- Works offline from a local cache, has an "On My Phone" calendar, follows light/dark mode

## Run it

```powershell
npm install
npx expo start
```

- **Android:** install **Expo Go** from the Play Store and scan the QR code.
- **iPhone:** install **Expo Go** from the App Store and scan the QR code with the Camera.
- **Browser preview:** press `w`. The UI works, but browsers block iCloud (CORS), so sync only works in the phone apps.

To make installable builds (no Mac needed), use EAS:

```powershell
npx eas-cli@latest build --platform android --profile preview
```

```powershell
npx eas-cli@latest build --platform ios
```

The app ID is `com.calender.shatheitguy` (`bundleIdentifier` and `package` in `app.json`).

## Build the Android APK on Windows

`npx expo prebuild -p android` generates the native project in `android/` (not committed).
Windows limits paths to 260 characters, so build from a copy in a short folder:

```powershell
robocopy . C:\gc\app /MIR /XD .cxx .gradle .expo .git
```

```powershell
cd C:\gc\app\android; .\gradlew.bat assembleRelease
```

The APK lands in `C:\gc\app\android\app\build\outputs\apk\release\app-release.apk`.
`android/local.properties` must say `sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk`
(forward slashes). The config plugin `plugins/withShortCmakePaths.js` makes CMake
shorten its object paths so they fit. The release is signed with the debug
key: fine for installing directly, but Google Play needs your own upload key.

## Connect iCloud

1. Go to <https://account.apple.com>, then **Sign-In and Security → App-Specific Passwords**, and create a password.
2. In the app, tap **Calendars → Add iCloud Account**. Enter your Apple Account email and that password.

Apple requires an app-specific password for third-party calendar apps; your regular password won't work. The password is stored only on the device (iOS Keychain / Android Keystore via `expo-secure-store`) and is sent only to `caldav.icloud.com`.

## Code layout

| Path | What it does |
| --- | --- |
| `src/lib/caldav.ts` | CalDAV client: discovery, list calendars, fetch, create, update and delete events |
| `src/lib/ics.ts` | iCalendar parsing, time zones, RRULE expansion, writing and patching events |
| `src/lib/icsio.ts` | Splitting imported `.ics` files into events, merging events into one file for export |
| `src/lib/kinds.ts`, `src/screens/AddMenu.tsx` | Event / reminder / birthday / note marks and ages; the long-press add menu |
| `src/lib/xml.ts` | Small XML parser for WebDAV responses (React Native has no DOMParser) |
| `src/store.tsx` | Accounts, calendars, offline cache, sync loop, writes |
| `src/reminders.ts`, `src/lib/reminderPlan.ts` | Schedules event alerts as local notifications |
| `src/ui/Glass.tsx` | Liquid Glass primitives and fallbacks |
| `src/ui/Paper.tsx`, `src/ui/TearPad.tsx` | Paper colours, grain, twin-wire binding; the tear-off pad gesture and animation |
| `src/screens/DailyPage.tsx` | Daily tear-off sheet |
| `src/lib/astro.ts`, `src/lib/panchang.ts` | Sun/Moon positions (Meeus), sunrise/sunset, Tamil date and panchangam |
| `src/lib/hijri.ts`, `src/lib/holidays.ts` | Hijri (Umm al-Qura) dates; national days and festivals with emoji |
| `src/lib/prayer.ts`, `src/widget/*` | AlAdhan prayer times (cached per month) and the Android home-screen widget |
| `src/i18n.ts`, `src/i18n.hi.ts`, `src/i18n.ml.ts`, `src/settings.tsx` | English, Tamil, Arabic, Hindi and Malayalam text; saved settings |
| `src/lib/names.ts`, `src/lib/pname.ts`, `src/lib/cityNames.ts` | Panchangam, holiday, Hijri-month, prayer and city names in each language |
| `src/ui/layout.ts` | Phone / tablet / landscape-tablet size classes |
| `src/screens/*` | Year, month and day views, event detail and editor, calendars/iCloud/import sheet |
| `website/`, `.github/workflows/pages.yml` | Landing page; GitHub Actions publishes it with the web build of the app (at `/app/`) to GitHub Pages on every push |
| `plugins/withShortCmakePaths.js` | Keeps native build paths under Windows' 260-character limit |

## Known limits

- Editing a repeating event changes the whole series. "This event only" is supported for delete, not for edit.
- Events are synced from 12 months back to 24 months ahead.
- Android reminders are scheduled for the next 14 days each time the app opens or syncs. If the app isn't opened for over two weeks, later reminders won't fire until it is. Restarting the phone keeps them.
- On iPhone, alerts on iCloud events come from Apple's Calendar app (so you don't get them twice); the app only schedules alerts for its "On My Phone" calendar.
- The editor sets one alert per event. Events with two alerts from other devices keep both unless you change the alert.
- Repeating events are expanded in the phone's time zone. If the event's time zone has different daylight-saving rules, an instance can be an hour off near DST changes.
- Custom repeat rules from other devices are shown and kept, but the editor only creates simple ones.
- Panchangam times use Thirukanitha (Drik) astronomy. Printed Tamil calendars that use the Vakya method can differ by about an hour for tithi and nakshatra end times, and occasionally by a day for Thai 1 / Pongal.
- Lunar festival dates (Deepavali, Vinayagar Chathurthi) and Islamic days are calculated, not announced; local moon-sighting can move Eid by a day. Use the Hijri adjustment in Settings if your country differs.
- Prayer notifications are scheduled 7 days ahead whenever the app opens.
- Subscribed calendar links are read-only: change their events at the source. Links must be public (or carry their own secret, like Google Calendar's "secret address in iCal format").
- Export includes your visible calendars on the device and in iCloud, not subscriptions.
