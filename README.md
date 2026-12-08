# Calendar

**Website:** <https://shatheitguy.github.io/calendar/> · **Download for Android:** [Calendar.apk](https://github.com/shatheitguy/calendar/releases/latest/download/Calendar.apk)

A calendar app for **iPhone, Android phones and tablets** that looks like Apple's Calendar in iOS 26/27 (Liquid Glass) and **syncs both ways with iCloud Calendar**.

- Year, month and day views; swipe between months, weeks and days
- Floating glass toolbars: real Liquid Glass on iOS 26+, a matching blurred translucent style on Android and older iOS
- Create, edit and delete events: all-day, repeating (daily, weekly, monthly, yearly), location, URL, notes; pick which calendar
- Delete a single instance of a repeating event or the whole series
- iCloud sync over CalDAV: the same calendars as your iPhone, iPad and Mac. Syncs on launch, when the app opens, every 5 minutes, and on pull-to-refresh
- Edits made somewhere else are detected (ETags), so the app never silently overwrites another device's changes
- **Reminders**: set an alert on any event ("15 minutes before", "1 day before (9 AM)"…). On Android the app shows a notification for every alert, including alerts you set on your iPhone or Mac. Tap a notification to open the event
- **Tablets**: the month grid shows event titles in each day, the selected day's events appear in a side panel in landscape, sheets open as centered cards, and the app rotates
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

The app ID is `com.shatheitguy.calendar` (`bundleIdentifier` and `package` in `app.json`).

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
| `src/lib/xml.ts` | Small XML parser for WebDAV responses (React Native has no DOMParser) |
| `src/store.tsx` | Accounts, calendars, offline cache, sync loop, writes |
| `src/reminders.ts`, `src/lib/reminderPlan.ts` | Schedules event alerts as local notifications |
| `src/ui/Glass.tsx` | Liquid Glass primitives and fallbacks |
| `src/ui/layout.ts` | Phone / tablet / landscape-tablet size classes |
| `src/screens/*` | Year, month and day views, event detail and editor, calendars/iCloud sheet |
| `website/`, `.github/workflows/pages.yml` | Landing page; GitHub Actions publishes it with the web build of the app (at `/app/`) to GitHub Pages on every push |
| `plugins/withShortCmakePaths.js` | Keeps native build paths under Windows' 260-character limit |

## Known limits (v1)

- Editing a repeating event changes the whole series. "This event only" is supported for delete, not for edit.
- Events are synced from 12 months back to 24 months ahead.
- Android reminders are scheduled for the next 14 days each time the app opens or syncs. If the app isn't opened for over two weeks, later reminders won't fire until it is. Restarting the phone keeps them.
- On iPhone, alerts on iCloud events come from Apple's Calendar app (so you don't get them twice); the app only schedules alerts for its "On My Phone" calendar.
- The editor sets one alert per event. Events with two alerts from other devices keep both unless you change the alert.
- Repeating events are expanded in the phone's time zone. If the event's time zone has different daylight-saving rules, an instance can be an hour off near DST changes.
- Custom repeat rules from other devices are shown and kept, but the editor only creates simple ones.
