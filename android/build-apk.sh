#!/bin/sh
# Build APK pribadi SEPATUKITA — butuh JDK 17 + Android SDK (atau Android Studio)
set -e
cd "$(dirname "$0")"
chmod +x gradlew
./gradlew assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk ../SEPATUKITA.apk
echo "SELESAI! ../SEPATUKITA.apk siap di-install di HP (sideload)."
