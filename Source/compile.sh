#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p .build
if [[ -d "/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk" ]]; then
  export SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk
else
  SDKROOT="$(xcrun --sdk macosx --show-sdk-path)"
  export SDKROOT
fi
export MACOSX_DEPLOYMENT_TARGET=14.0
export CLANG_MODULE_CACHE_PATH="$PWD/.build/modules"
clang -O3 -Wall -Wextra -c Source/Scan.c -o .build/Scan.o
swiftc ${SWIFT_OPTIONS:-} -O -swift-version 5 -module-cache-path "$PWD/.build/modules" -import-objc-header Source/Scan.h .build/Scan.o Source/Library.swift -L "$PWD/Source/Vendor" -lzstd.1 -Xlinker -rpath -Xlinker "$2" "$1" -o "$3"
