#!/bin/sh
# Builds public/parea.apk, the one that everybody is offered. To try a new one out first, without
# telling anybody:  OUT=/somewhere/parea.apk ./build.sh
# And for a second app next to the real one, "Parea test", which belongs to another server:
#   TEST=https://parea-test.example.workers.dev OUT=/somewhere/parea-test.apk ./build.sh
# On Ubuntu or Debian it needs only:
#   apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java android-framework-res
set -e
[ -z "$OUT" ] || OUT=$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")
cd "$(dirname "$0")"
[ -z "$TEST" ] || [ -n "$OUT" ] || { echo "Say with OUT= where the test app should go: public/parea.apk is the real one." >&2; exit 1; }
OUT=${OUT:-../public/parea.apk}
SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
RES=${FRAMEWORK_RES:-/usr/share/android-framework-res/framework-res.apk}
unset _JAVA_OPTIONS JAVA_TOOL_OPTIONS
rm -rf out && mkdir -p out/stubs out/classes out/gen out/assets/web

MANIFEST=AndroidManifest.xml; LOOKS=res; PACK=
if [ -n "$TEST" ]; then
  cp -r res out/res; LOOKS=out/res; MANIFEST=out/AndroidManifest.xml; PACK="--custom-package gr.parea.app"     # the code stays the same, only its name on the phone is another
  sed -e 's/package="gr\.parea\.app"/package="gr.parea.app.test"/' -e 's/android:name="\./android:name="gr.parea.app./' AndroidManifest.xml > $MANIFEST
  sed -i -e "s#\(<string name=\"server\"[^>]*>\)[^<]*#\1$TEST#" -e 's#\(<string name="app"[^>]*>\)[^<]*#\1Parea test#' out/res/values/strings.xml
  sed -i -e 's#</resources>#<string name="app">Parea δοκιμή</string></resources>#' out/res/values-el/strings.xml
fi

# the demo inside the app is a copy of the web app
cp assets/start.html out/assets/
(cd ../public && tar cf - --exclude=parea.apk --exclude=_headers --exclude=sw.js --exclude=icon-512.png --exclude=icon-mask.png .) | (cd out/assets/web && tar xf -)

aapt package -f -m -J out/gen $PACK -M $MANIFEST -S $LOOKS -I "$RES"
javac -nowarn --release 8 -Xlint:-options -cp "$SDK" -d out/stubs $(find stubs -name '*.java')
javac -nowarn --release 8 -Xlint:-options -Xlint:deprecation -Xlint:-deprecation -cp "out/stubs:$SDK" -d out/classes $(find src out/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=out/classes.dex out/classes
aapt package -f $PACK -M $MANIFEST -S $LOOKS -A out/assets -I "$RES" -F out/raw.apk
(cd out && zip -q -j raw.apk classes.dex)
zipalign -f 4 out/raw.apk out/aligned.apk

# The key must stay the same, or phones refuse the update. Neither it nor its password belongs into the repo.
if [ ! -f parea.keystore ]; then
  if [ "$NEW_KEY" != 1 ]; then
    echo "parea.keystore is missing. Copy it and keystore.pass here from parea-key.zip, or run NEW_KEY=1 ./build.sh (everyone will then have to reinstall the app)." >&2
    exit 1
  fi
  [ -s keystore.pass ] || (umask 077 && head -c 24 /dev/urandom | base64 | tr -d '/+=\n' > keystore.pass)
  PAREA_KEY_PASS=${PAREA_KEY_PASS:-$(cat keystore.pass)} && export PAREA_KEY_PASS
  keytool -genkeypair -keystore parea.keystore -storepass:env PAREA_KEY_PASS -keypass:env PAREA_KEY_PASS -alias parea -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=Parea"
fi
if [ -z "$PAREA_KEY_PASS" ]; then
  [ -s keystore.pass ] || { echo "The password of parea.keystore is missing: put it into android/keystore.pass, or into PAREA_KEY_PASS." >&2; exit 1; }
  PAREA_KEY_PASS=$(cat keystore.pass)
fi
export PAREA_KEY_PASS
apksigner sign --ks parea.keystore --ks-pass env:PAREA_KEY_PASS --ks-key-alias parea --min-sdk-version 24 --out "$OUT" out/aligned.apk
rm -f "$OUT.idsig"
apksigner verify --min-sdk-version 24 --print-certs "$OUT" | head -3
ls -la "$OUT"
