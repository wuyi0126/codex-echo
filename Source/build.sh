#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="outputs/回声.app"
if [[ "${1:-}" == "verify" ]]; then
  app=".build/Verify.app"
  export SWIFT_OPTIONS="-DVERIFY"
fi
dir="$app/Contents"
mkdir -p "$dir/MacOS" "$dir/Resources/Web" "$dir/Resources/Licenses" "$dir/Frameworks"
cp Source/Info.plist "$dir/"
cp Source/Echo.icns "$dir/Resources/"
cp -R Source/Web/. "$dir/Resources/Web/"
cp Source/Vendor/*LICENSE* "$dir/Resources/Licenses/"
cp Source/Vendor/libzstd.1.dylib "$dir/Frameworks/"
bash Source/compile.sh Source/App.swift '@executable_path/../Frameworks' "$dir/MacOS/Echo"
codesign --force -s - "$dir/Frameworks/libzstd.1.dylib"
codesign --force -s - "$app"
codesign --verify --strict --deep "$app"
