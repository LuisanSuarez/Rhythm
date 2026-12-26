#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p Build
target="$(uname -m)-apple-macosx15.0"
flags=(-target "$target" -swift-version 5 -module-cache-path "$PWD/Build/Modules")
if [[ "${1:-}" == test ]]; then
    files=()
    for f in Sources/*.swift; do
        if [[ "$f" != Sources/RhythmApp.swift ]]; then files+=("$f"); fi
    done
    xcrun swiftc "${flags[@]}" "${files[@]}" Tests/*.swift -o Build/RhythmTests
    Build/RhythmTests
    exit
fi
app="$PWD/Build/Rhythm.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" Build/Rhythm.iconset
xcrun swiftc "${flags[@]}" -O Sources/*.swift -o "$app/Contents/MacOS/Rhythm"
cp Info.plist "$app/Contents/"
cp ../public/amber-dusk.css "$app/Contents/Resources/"
xcrun swift Icon.swift Build/Rhythm.iconset
iconutil -c icns Build/Rhythm.iconset -o "$app/Contents/Resources/Rhythm.icns"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
echo "$app"
