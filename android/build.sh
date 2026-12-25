#!/bin/sh
# Builds public/parea.apk. On Ubuntu or Debian it needs only:
#   apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java android-framework-res
set -e
cd "$(dirname "$0")"
SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
RES=${FRAMEWORK_RES:-/usr/share/android-framework-res/framework-res.apk}
unset _JAVA_OPTIONS JAVA_TOOL_OPTIONS
rm -rf out && mkdir -p out/stubs out/classes out/gen out/assets/web

# the demo inside the app is a copy of the web app
cp assets/start.html out/assets/
(cd ../public && tar cf - --exclude=parea.apk --exclude=_headers --exclude=sw.js --exclude=icon-512.png --exclude=icon-mask.png .) | (cd out/assets/web && tar xf -)

aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -I "$RES"
javac -nowarn --release 8 -Xlint:-options -cp "$SDK" -d out/stubs $(find stubs -name '*.java')
javac -nowarn --release 8 -Xlint:-options -Xlint:deprecation -Xlint:-deprecation -cp "out/stubs:$SDK" -d out/classes $(find src out/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=out/classes.dex out/classes
aapt package -f -M AndroidManifest.xml -S res -A out/assets -I "$RES" -F out/raw.apk
(cd out && zip -q -j raw.apk classes.dex)
zipalign -f 4 out/raw.apk out/aligned.apk

# The key must stay the same, or phones refuse the update.
if [ ! -f parea.keystore ]; then
  if [ "$NEW_KEY" != 1 ]; then
    echo "parea.keystore is missing. Copy it here from parea.zip, or run NEW_KEY=1 ./build.sh (everyone will then have to reinstall the app)." >&2
    exit 1
  fi
  keytool -genkeypair -keystore parea.keystore -storepass pareapass -keypass pareapass -alias parea -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=Parea"
fi
apksigner sign --ks parea.keystore --ks-pass pass:pareapass --ks-key-alias parea --min-sdk-version 24 --out ../public/parea.apk out/aligned.apk
rm -f ../public/parea.apk.idsig
apksigner verify --min-sdk-version 24 --print-certs ../public/parea.apk | head -3
ls -la ../public/parea.apk
