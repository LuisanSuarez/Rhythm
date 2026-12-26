# Rhythm

[Open Rhythm in your browser](https://luisansuarez.github.io/Rhythm/)

Rhythm is a weekly planner for macOS and the web. Sketch a repeating week without picking dates. Save different versions for different routines.

![A sample studio week in Rhythm with writing, production, outdoors, community and learning activities](docs/studio-week.png)

The screenshot shows a fictional week. A new library starts empty.

## Run the Mac app

On macOS 15 or later, install Xcode with the macOS SDK. Run these commands from the repository root.

```sh
bash Mac/build.sh
open Mac/Build/Rhythm.app
```

The native app uses SwiftUI and AppKit. It runs offline without a web server. See the [Mac guide](Mac/README.md) for shortcuts and backups.

## Run the web app

Use Node.js 22.12 or later and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` to create a production build in `dist/`.

GitHub Pages serves the static files. Pushing to `main` rebuilds the site. The deployment workflow only publishes `dist/`.

## Plan a week

- Drag across empty time to create an activity. Drag its body sideways to move it without changing the time.
- Drag either side to span weekdays. Drag the top or bottom edge on one day to adjust only that day's hours.
- Pinch to zoom vertically. Set the first weekday and visible hours in Settings.
- Choose a main category and any secondary categories. Open **Time totals** to see them separately. A two-hour pottery class can count toward Learning and Community while using only two hours of your week.
- Select the rhythm name to save a copy or start a blank week.

Press `N` for a new event, `/` to search, and `Cmd+Z` or `Ctrl+Z` to undo. Add Shift to redo.

## Where your data lives

The Mac app saves your library in `~/Library/Application Support/Rhythm/Library.json`. The web app uses local storage in the current browser for the current site. The two copies do not sync.

To move a web library to the Mac app, choose **Settings → Export rhythms** in the browser. In the Mac app, choose **File → Import Rhythms** and select the exported file.

Exports contain your schedules and notes. Keep them private. Use fictional data in bug reports and screenshots.

## Tests

```sh
# Web
npm ci
npx playwright install chromium
npm test

# macOS
bash Mac/build.sh test
```
