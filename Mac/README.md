# Rhythm for macOS

Rhythm uses SwiftUI and AppKit. The app runs offline on macOS 15 or later. Building requires Xcode 16 or later and the macOS command line tools.

## Build and run

Run these commands from the repository root.

```sh
cd Mac
./build.sh test
./build.sh
open Build/Rhythm.app
```

The build targets the current Mac architecture and signs locally. Drag the app into Applications to keep it. The build script also copies the shared Amber Dusk theme from `public/amber-dusk.css` for export.

## Use

- Click an empty slot or press Command-N to add an event. Click an event to edit it.
- Drag the middle to move. Drag either side to change the day range. Drag the top or bottom of one day to change its hours.
- Press Escape to cancel a drag. Pinch to zoom vertically. Command-0 fits the day.
- Command-Z and Control-Z undo changes. Add Shift to redo. History holds up to 150 changes per session.
- Command-F finds events. Command-T opens time totals. Command-comma opens settings.
- Click the rhythm name to switch, copy, rename or delete rhythms.

## Local data

Changes save automatically to `~/Library/Application Support/Rhythm/Library.json`. The browser and Mac apps keep separate libraries. To copy a browser schedule, export rhythms from the browser settings and use **File → Import Rhythms** on the Mac. Use **File → Export Rhythms** to back up the library. Keep exported files private.

Tests use a disposable library and render a window with synthetic data in the ignored `Build` directory.
