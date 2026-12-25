#!/bin/sh
# Compiles the real Android sources (all but the WebView screen) against a pretend phone.
# On Ubuntu or Debian: apt install default-jdk-headless aapt libandroid-23-java android-framework-res libandroid-json-org-java
set -e
cd "$(dirname "$0")"
APP=../../android
SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
RES=${FRAMEWORK_RES:-/usr/share/android-framework-res/framework-res.apk}
JSON=${JSON_JAR:-/usr/share/java/json-android.jar}
for f in "$SDK" "$RES" "$JSON"; do [ -f "$f" ] || { echo "missing: $f" >&2; exit 3; }; done
unset _JAVA_OPTIONS JAVA_TOOL_OPTIONS
rm -rf out && mkdir -p out/tool out/fake out/src out/gen out/app
OPEN="--add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED"
javac -nowarn $OPEN -d out/tool tool/Mockable.java 2>/dev/null
java $OPEN -cp out/tool Mockable "$SDK" out/mock.jar
javac -nowarn -cp out/mock.jar -d out/fake $(find fake -name '*.java')
aapt package -f -m -J out/gen -M $APP/AndroidManifest.xml -S $APP/res -I "$RES"
# The only change to the app's code: it asks the pretend phone for the time.
for f in $APP/src/gr/parea/app/*.java; do
  [ "$(basename $f)" = Main.java ] || sed -e 's/System\.currentTimeMillis()/android.os.Rig.now()/g' -e 's/bell\.wait(\(ms\))/android.os.Rig.nap(bell, \1)/' -e 's/ wait(nap)/ android.os.Rig.nap(this, nap)/' -e 's/plain\.connect(/android.os.Rig.takes(3000); plain.connect(/' -e 's/OutputStream out = c\.getOutputStream()/android.os.Rig.takes(1200); OutputStream out = c.getOutputStream()/' $f > out/src/$(basename $f)
done
javac -nowarn -cp "out/fake:out/mock.jar:$JSON" -d out/app out/src/*.java out/gen/gr/parea/app/R.java Phone.java Main.java
echo "$PWD/out/app:$PWD/out/fake:$PWD/out/mock.jar:$JSON"
