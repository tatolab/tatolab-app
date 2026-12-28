#!/usr/bin/env bash
# Builds Tato Studio for Windows as an unpacked folder, run in Git's bash on an x86_64 Windows
# machine: the Electron window and tray, carrying in its resources\ the runtime unit streamlib's
# `cargo xtask build-runtime` makes (tatolab-runtime\: bin\, lib\, streamlib-commit), whose
# tatolabd.exe the app runs as its own child process. Beside the unit's lend,
# lib\tatolab\extension-sdk\ holds the extension SDK kit this app's SDK build wrote.
# The viewer addon is compiled from the streamlib commit the unit was built from, so it reads the
# frames of the runtime the app carries; that takes Rust's MSVC toolchain and libclang.
# Prints the folder, whose "Tato Studio.exe" opens the app, as its last line; with --unsigned-installer,
# the installer it made of that folder, build\windows\Tato-Studio-<version>-x64-setup.exe, whose feed
# manifest latest.yml is beside it.
#
# Usage: build-tatolab-windows-app.sh --runtime-unit DIR [--app-version X.Y.Z] [--unsigned-installer] [--local-proof-test-root]
#   --runtime-unit DIR       the runtime unit to carry; its streamlib-commit names the commit it was
#                            built from
#   --app-version X.Y.Z      the app's version, in place of the carried tatolabd's
#   --unsigned-installer     make the installer too, unsigned: Windows warns whoever opens it
#   --local-proof-test-root  read the runtime under TATOLAB_TEST_MACHINE_ROOT, whose unit was built
#                            with --machine-directories-under-a-test-root; never shipped
set -euo pipefail

usage() { awk '/^# Usage:/{p=1} p&&/^#/{sub(/^# ?/,""); print; next} p{exit}' "$0" >&2; exit 2; }
tato_app_root="$(cd "$(dirname "$0")/.." && pwd)"
scripts_directory="$tato_app_root/scripts"
runtime_unit_directory=""
requested_app_version=""
makes_the_installer=false
build_arguments=()
build_features_read_arguments=(--shipping)
while [ $# -gt 0 ]; do
  case "$1" in
    --runtime-unit) [ $# -ge 2 ] || usage; runtime_unit_directory="$2"; shift ;;
    --app-version) [ $# -ge 2 ] || usage; requested_app_version="${2#v}"; shift ;;
    --unsigned-installer) makes_the_installer=true ;;
    --local-proof-test-root) build_arguments=(--local-proof-test-root); build_features_read_arguments=() ;;
    *) usage ;;
  esac
  shift
done
[ -n "$runtime_unit_directory" ] || usage
if [ "$makes_the_installer" = true ] && [ ${#build_arguments[@]} -gt 0 ]; then
  echo "a local-proof build gets no installer: it would replace the installed Tato Studio" >&2
  exit 2
fi

case "$(uname -s)-$(uname -m)" in
  MINGW*-x86_64|MSYS*-x86_64) ;;
  *) echo "this builds the Windows app in Git's bash on x86_64 Windows, not $(uname -s) $(uname -m)" >&2; exit 1 ;;
esac
runtime_unit_directory="$(cd "$runtime_unit_directory" && pwd)"
for required in bin/tatolabd.exe bin/tatolab.exe bin/uv.exe lib/tatolab/lend lib/tatolab/runtime-client/package.json lib/tatolab/virtual-camera/x64/tato_studio_camera.dll lib/tatolab/virtual-camera/x86/tato_studio_camera.dll streamlib-commit; do
  [ -e "$runtime_unit_directory/$required" ] || { echo "runtime unit $runtime_unit_directory is missing $required" >&2; exit 1; }
done
tatolabd_version_output="$("$runtime_unit_directory/bin/tatolabd.exe" --version | tr -d '\r')"
app_version="${requested_app_version:-${tatolabd_version_output##* }}"
[[ "$app_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "the app's version is not X.Y.Z: $app_version" >&2; exit 1; }

streamlib_commit="$(tr -d '\r\n' < "$runtime_unit_directory/streamlib-commit")"
echo "    $runtime_unit_directory: streamlib $streamlib_commit, app version $app_version"

cd "$tato_app_root"
echo "==> Electron app $app_version"
npm ci
node "$scripts_directory/place_tatolab_runtime_client.mjs" --from-runtime-unit "$(cygpath -w "$runtime_unit_directory")"
npm run build -- ${build_arguments[@]+"${build_arguments[@]}"}
echo "==> the core projects' extensions, checked against the kit"
# streamlib's build has no kit, so this is the only check of a core project's .ts before a release.
node "$tato_app_root/../../packages/tato-app-view-sdk/scripts/check_extensions_against_the_kit.ts" "$runtime_unit_directory"/lib/tatolab/core-projects/*/
echo "==> viewer addon (streamlib $streamlib_commit)"
fetched_streamlib="$tato_app_root/build/windows-streamlib"
"$scripts_directory/fetch-streamlib-for-the-app-build.sh" "$fetched_streamlib" --streamlib-ref "$streamlib_commit"
"$scripts_directory/build-tatolab-runtime-viewer-frame-import.sh" "$fetched_streamlib" --release
packaged_app_directory="$(node scripts/package_tatolab_electron_app.mjs win32 "$app_version" build/windows/packaged | tail -1)"
packaged_app_directory="$(cygpath -u "$packaged_app_directory")"
[ -f "$packaged_app_directory/Tato Studio.exe" ] || { echo "packaging left no Tato Studio.exe in $packaged_app_directory" >&2; exit 1; }
"$scripts_directory/verify-packaged-electron-fuses.sh" "$packaged_app_directory/Tato Studio.exe"
node scripts/tatolab_app_build_features.mjs read "$packaged_app_directory/resources/app.asar" ${build_features_read_arguments[@]+"${build_features_read_arguments[@]}"} \
  || { echo "the packaged app's build features carry no build id, are unreadable, or are not the shipping ones" >&2; exit 1; }

echo "==> the runtime unit"
carried_runtime_unit="$packaged_app_directory/resources/tatolab-runtime"
mkdir -p "$carried_runtime_unit"
cp -R "$runtime_unit_directory/bin" "$runtime_unit_directory/lib" "$runtime_unit_directory/streamlib-commit" "$carried_runtime_unit/"
# Beside the lend, where the carried tatolabd finds it first to check a project's views and controls.
"$scripts_directory/place-the-extension-sdk-kit.sh" "$tato_app_root/../../packages/tato-app-view-sdk/dist/kit" \
  "$carried_runtime_unit/lib/tatolab/extension-sdk"
if [ "$makes_the_installer" = false ]; then
  cygpath -w "$packaged_app_directory"
  exit 0
fi

echo "==> the installer"
installer="$(node scripts/make_tatolab_windows_installer.mjs "$(cygpath -w "$packaged_app_directory")" "$app_version" build/windows --unsigned | tail -1)"
node scripts/write_tatolab_app_update_manifest.mjs build/windows/latest.yml "$app_version" "$installer"
printf '%s\n' "$installer"
