#!/usr/bin/env bash
# Signs an assembled Tatolab.app inside-out with the Developer ID, the hardened runtime and a secure
# timestamp. The runtime's helper, Contents/Helpers/Tatolab Runtime.app, first: every Mach-O in its
# Frameworks (the runtime's dylibs), the CEF browser host in its Frameworks inside-out (CEF's
# libraries, its framework, its helper apps, the host app), its tatolab-cli, uv,
# tatolab-video-poster-frame, tatolab-video-codec-host, oxlint, typescript/tsc and trace_processor_shell, Tato Studio Camera
# (the Camera Extension in its Library/SystemExtensions, sandboxed, with its own provisioning profile),
# then the helper itself, whose main executable is tatolabd, with the device, keychain access group and
# system extension entitlements and the provisioning profile that authorizes the latter two. Then the app: every loose Mach-O
# in Contents/Frameworks (Electron's libraries), each framework, each Electron helper app, then the
# app.
#
# Usage: sign-tatolab-app-bundle.sh <Tatolab.app> <identity> <runtime-provisioning-profile>
#                                   <camera-extension-provisioning-profile>
#   identity  the "Developer ID Application: … (TEAMID)" identity from Infisical, in a keychain
#             build-tatolab-app.sh imported it into; the script refuses any other
#   runtime-provisioning-profile  the Developer ID provisioning profile for com.tatolab.runtime,
#             embedded in the helper; the script refuses one for any other application identifier
#   camera-extension-provisioning-profile  the Developer ID provisioning profile for
#             com.tatolab.runtime.camera, embedded in the Camera Extension when the helper carries one;
#             the script refuses one for any other application identifier
set -euo pipefail

usage() { awk '/^# Usage:/{p=1} p&&/^#/{sub(/^# ?/,""); print; next} p{exit}' "$0" >&2; exit 2; }
[ $# -eq 4 ] || usage
signing_identity="$2"
runtime_provisioning_profile="$3"
camera_extension_provisioning_profile="$4"
case "$signing_identity" in
  "Developer ID Application: "*) ;;
  *) echo "'$signing_identity' is not a 'Developer ID Application: …' identity: Tatolab.app is signed with the Developer ID and nothing else" >&2; exit 1 ;;
esac
app_bundle="$(cd "$1" && pwd)"
contents="$app_bundle/Contents"
tato_app_root="$(cd "$(dirname "$0")/.." && pwd)"
app_entitlements="$tato_app_root/packaging/entitlements/tatolab-app.entitlements"
renderer_helper_entitlements="$tato_app_root/packaging/entitlements/tatolab-renderer-helper.entitlements"
utility_helper_entitlements="$tato_app_root/packaging/entitlements/tatolab-utility-helper.entitlements"
tatolabd_entitlements="$tato_app_root/packaging/entitlements/tatolabd.entitlements"
camera_extension_entitlements="$tato_app_root/packaging/entitlements/tatolab-camera-extension.entitlements"
runtime_application_identifier="$(/usr/libexec/PlistBuddy -c 'Print :com.apple.application-identifier' "$tatolabd_entitlements")"
camera_extension_application_identifier="$(/usr/libexec/PlistBuddy -c 'Print :com.apple.application-identifier' "$camera_extension_entitlements")"

helper_bundle="$contents/Helpers/Tatolab Runtime.app"
helper_contents="$helper_bundle/Contents"
for required in "MacOS/Tato Studio" "Frameworks/Electron Framework.framework" \
  "Helpers/Tatolab Runtime.app/Contents/Info.plist" "Helpers/Tatolab Runtime.app/Contents/MacOS/tatolabd" \
  "Helpers/Tatolab Runtime.app/Contents/MacOS/tatolab-cli" \
  "Helpers/Tatolab Runtime.app/Contents/MacOS/uv" "Helpers/Tatolab Runtime.app/Contents/MacOS/tatolab-video-poster-frame" \
  "Helpers/Tatolab Runtime.app/Contents/MacOS/tatolab-video-codec-host" \
  "Helpers/Tatolab Runtime.app/Contents/Frameworks/tatolab-runtime" \
  "Helpers/Tatolab Runtime.app/Contents/Frameworks/tatolab-browser-host.app"; do
  [ -e "$contents/$required" ] || { echo "$app_bundle is not assembled: Contents/$required is missing" >&2; exit 1; }
done

# Prints the value the provisioning profile at $1 grants entitlement $2, or nothing where it grants none.
provisioning_profile_entitlement() {
  local profile_plist
  profile_plist="$(mktemp)"
  security cms -D -i "$1" > "$profile_plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Print :Entitlements:$2" "$profile_plist" 2>/dev/null || true
  rm -f "$profile_plist"
}

[ -f "$runtime_provisioning_profile" ] || { echo "no runtime provisioning profile at '$runtime_provisioning_profile'" >&2; exit 1; }
profile_application_identifier="$(provisioning_profile_entitlement "$runtime_provisioning_profile" com.apple.application-identifier)"
[ "$profile_application_identifier" = "$runtime_application_identifier" ] || {
  echo "the runtime provisioning profile is for '${profile_application_identifier:-no application identifier}', not $runtime_application_identifier" >&2
  exit 1
}
# Without it macOS kills tatolabd at launch for an entitlement its profile does not grant.
[ "$(provisioning_profile_entitlement "$runtime_provisioning_profile" com.apple.developer.system-extension.install)" = "true" ] || {
  echo "the runtime provisioning profile does not grant com.apple.developer.system-extension.install: turn on System Extension for $runtime_application_identifier and regenerate it" >&2
  exit 1
}
cp "$runtime_provisioning_profile" "$helper_contents/embedded.provisionprofile"

camera_extension_bundle="$helper_contents/Library/SystemExtensions/com.tatolab.runtime.camera.systemextension"
if [ -d "$camera_extension_bundle" ]; then
  [ -f "$camera_extension_provisioning_profile" ] || { echo "no Camera Extension provisioning profile at '$camera_extension_provisioning_profile'" >&2; exit 1; }
  camera_extension_profile_application_identifier="$(provisioning_profile_entitlement "$camera_extension_provisioning_profile" com.apple.application-identifier)"
  [ "$camera_extension_profile_application_identifier" = "$camera_extension_application_identifier" ] || {
    echo "the Camera Extension provisioning profile is for '${camera_extension_profile_application_identifier:-no application identifier}', not $camera_extension_application_identifier" >&2
    exit 1
  }
  cp "$camera_extension_provisioning_profile" "$camera_extension_bundle/Contents/embedded.provisionprofile"
fi

codesign_common_arguments=(--force --options runtime --timestamp --sign "$signing_identity")

is_mach_o() { [[ "$(file -b "$1")" == Mach-O* ]]; }

browser_host_app="$helper_contents/Frameworks/tatolab-browser-host.app"
helper_mach_o_count=0
while IFS= read -r -d '' helper_framework_file; do
  is_mach_o "$helper_framework_file" || continue
  # The browser host is signed bundle by bundle below.
  case "$helper_framework_file" in
    "$browser_host_app"/*) continue ;;
  esac
  codesign "${codesign_common_arguments[@]}" "$helper_framework_file"
  helper_mach_o_count=$((helper_mach_o_count + 1))
done < <(find "$helper_contents/Frameworks" -type f -print0)

browser_host_mach_o_count=0
while IFS= read -r -d '' browser_host_framework_file; do
  is_mach_o "$browser_host_framework_file" || continue
  # A helper app's own executable is signed with its helper app below.
  case "$browser_host_framework_file" in
    *.app/Contents/MacOS/*) continue ;;
  esac
  codesign "${codesign_common_arguments[@]}" "$browser_host_framework_file"
  browser_host_mach_o_count=$((browser_host_mach_o_count + 1))
done < <(find "$browser_host_app/Contents/Frameworks" -type f -print0)
while IFS= read -r -d '' browser_host_framework_bundle; do
  codesign "${codesign_common_arguments[@]}" "$browser_host_framework_bundle"
done < <(find "$browser_host_app/Contents/Frameworks" -maxdepth 1 -name '*.framework' -print0)
browser_host_helper_app_count=0
while IFS= read -r -d '' browser_host_helper_app; do
  # CEF's helpers run the same Chromium processes as Electron's, so each takes its Electron twin's entitlements.
  case "$browser_host_helper_app" in
    *"(Renderer).app") codesign "${codesign_common_arguments[@]}" --entitlements "$renderer_helper_entitlements" "$browser_host_helper_app" ;;
    *" Helper.app") codesign "${codesign_common_arguments[@]}" --entitlements "$utility_helper_entitlements" "$browser_host_helper_app" ;;
    *) codesign "${codesign_common_arguments[@]}" "$browser_host_helper_app" ;;
  esac
  browser_host_helper_app_count=$((browser_host_helper_app_count + 1))
done < <(find "$browser_host_app/Contents/Frameworks" -maxdepth 1 -name '*.app' -print0)
codesign "${codesign_common_arguments[@]}" "$browser_host_app"

codesign "${codesign_common_arguments[@]}" --identifier com.tatolab.tatolab-cli "$helper_contents/MacOS/tatolab-cli"
codesign "${codesign_common_arguments[@]}" --identifier com.tatolab.runtime-uv "$helper_contents/MacOS/uv"
codesign "${codesign_common_arguments[@]}" --identifier com.tatolab.video-poster-frame "$helper_contents/MacOS/tatolab-video-poster-frame"
codesign "${codesign_common_arguments[@]}" --identifier com.tatolab.video-codec-host "$helper_contents/MacOS/tatolab-video-codec-host"
# A runtime unit built before streamlib carried the code checkers holds neither.
if [ -e "$helper_contents/MacOS/typescript/tsc" ]; then
  codesign "${codesign_common_arguments[@]}" --identifier com.tatolab.runtime-oxlint "$helper_contents/MacOS/oxlint"
  codesign "${codesign_common_arguments[@]}" --identifier com.tatolab.runtime-tsc "$helper_contents/MacOS/typescript/tsc"
fi
# One built before streamlib carried the trace processor holds none.
if [ -e "$helper_contents/MacOS/trace_processor_shell" ]; then
  codesign "${codesign_common_arguments[@]}" --identifier com.tatolab.runtime-trace-processor "$helper_contents/MacOS/trace_processor_shell"
fi
if [ -d "$camera_extension_bundle" ]; then
  codesign "${codesign_common_arguments[@]}" --entitlements "$camera_extension_entitlements" "$camera_extension_bundle"
fi
codesign "${codesign_common_arguments[@]}" --entitlements "$tatolabd_entitlements" "$helper_bundle"
codesign --verify --deep --strict "$helper_bundle"

loose_framework_mach_o_count=0
while IFS= read -r -d '' framework_file; do
  is_mach_o "$framework_file" || continue
  # A helper app's own executable is signed with its helper below.
  case "$framework_file" in
    *.app/Contents/MacOS/*) continue ;;
  esac
  codesign "${codesign_common_arguments[@]}" "$framework_file"
  loose_framework_mach_o_count=$((loose_framework_mach_o_count + 1))
done < <(find "$contents/Frameworks" -type f -print0)

while IFS= read -r -d '' framework_bundle; do
  codesign "${codesign_common_arguments[@]}" "$framework_bundle"
done < <(find "$contents/Frameworks" -maxdepth 1 -name '*.framework' -print0)

helper_app_count=0
while IFS= read -r -d '' helper_app; do
  case "$helper_app" in
    *"(Renderer).app") codesign "${codesign_common_arguments[@]}" --entitlements "$renderer_helper_entitlements" "$helper_app" ;;
    *" Helper.app") codesign "${codesign_common_arguments[@]}" --entitlements "$utility_helper_entitlements" "$helper_app" ;;
    *) codesign "${codesign_common_arguments[@]}" "$helper_app" ;;
  esac
  helper_app_count=$((helper_app_count + 1))
done < <(find "$contents/Frameworks" -maxdepth 1 -name '*.app' -print0)

codesign "${codesign_common_arguments[@]}" --entitlements "$app_entitlements" "$app_bundle"

codesign --verify --deep --strict "$app_bundle"
echo "signed $app_bundle with the Developer ID: Tatolab Runtime.app ($helper_mach_o_count Mach-O in its Frameworks, tatolab-browser-host.app with $browser_host_mach_o_count Mach-O in its Frameworks and $browser_host_helper_app_count CEF helper apps, tatolab-cli, uv, tatolab-video-poster-frame, tatolab-video-codec-host$([ -e "$helper_contents/MacOS/typescript/tsc" ] && echo ", oxlint, typescript/tsc")$([ -e "$helper_contents/MacOS/trace_processor_shell" ] && echo ", trace_processor_shell")$([ -d "$camera_extension_bundle" ] && echo ", Tato Studio Camera"), tatolabd, the $runtime_application_identifier provisioning profile), $loose_framework_mach_o_count loose Mach-O in Frameworks, the frameworks, $helper_app_count Electron helper apps, the app"
