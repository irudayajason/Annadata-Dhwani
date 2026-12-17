#!/bin/bash
set -eu
cd "$(dirname "$0")"
sdk=${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}
[[ -d "$sdk/build-tools/35.0.0" ]] || sdk=/opt/homebrew/share/android-commandlinetools
tools="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
"$tools/aapt2" compile --dir res -o "$d/res.zip"
"$tools/aapt2" link -o "$d/app.apk" -I "$jar" --manifest AndroidManifest.xml -A assets "$d/res.zip"
mkdir "$d/classes"
javac --release 8 -classpath "$jar" -d "$d/classes" Farmer.java
"$tools/d8" --lib "$jar" --min-api 26 --output "$d" "$d"/classes/in/annadata/dhwani/farmer/*.class
(cd "$d"; zip -q app.apk classes.dex)
"$tools/zipalign" -f 4 "$d/app.apk" "$d/ready.apk"
key="$HOME/.android/dhwani-farmer-test.jks"
mkdir -p "$HOME/.android"
if [[ ! -f "$key" ]]; then
 keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias farmer -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Dhwani Farmer Test'
fi
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --out Dhwani-Farmer.apk "$d/ready.apk"
"$tools/apksigner" verify --verbose Dhwani-Farmer.apk
