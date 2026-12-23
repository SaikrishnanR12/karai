#!/bin/sh
# Builds app/karai-alarm.apk with only the Android SDK and a JDK. No Gradle, no libraries, no downloads.
# Needs ANDROID_HOME, JAVA_HOME, KARAI_KEYSTORE and KARAI_KEYSTORE_PASS. The signing key never goes in this folder.
set -e
cd "$(dirname "$0")"; T="$ANDROID_HOME/build-tools/${BUILD_TOOLS:-36.0.0}"; P="$ANDROID_HOME/platforms/android-34/android.jar"; J="$JAVA_HOME/bin"; O=../../_relay-tools/android-build
rm -rf "$O"; mkdir -p "$O/gen" "$O/classes" ../app
"$T/aapt2" compile --dir res -o "$O/res.zip"
"$T/aapt2" link -o "$O/base.apk" -I "$P" --manifest AndroidManifest.xml --java "$O/gen" --auto-add-overlay "$O/res.zip"
"$J/javac" -nowarn -encoding UTF-8 --release 11 -classpath "$P" -d "$O/classes" "$O"/gen/in/karai/alarm/R.java src/in/karai/alarm/*.java
"$J/java" -cp "$T/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$P" --output "$O" "$O"/classes/in/karai/alarm/*.class
(cd "$O" && "$J/jar" uf base.apk classes.dex)
"$T/zipalign" -f 4 "$O/base.apk" "$O/aligned.apk"
"$J/java" -jar "$T/lib/apksigner.jar" sign --ks "$KARAI_KEYSTORE" --ks-pass env:KARAI_KEYSTORE_PASS --out ../app/karai-alarm.apk "$O/aligned.apk"
rm -f ../app/karai-alarm.apk.idsig; ls -l ../app/karai-alarm.apk
