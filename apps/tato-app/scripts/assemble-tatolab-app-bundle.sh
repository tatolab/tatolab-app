#!/usr/bin/env bash
# Lays streamlib's runtime unit into a Tatolab.app that @electron/packager produced, as the helper
# bundle Contents/Helpers/Tatolab Runtime.app, whose tatolabd the app runs as its child:
#   <helper>/Contents/Info.plist                          its own bundle id, com.tatolab.runtime, the
#                                                         app's name, and the usage strings macOS
#                                                         credits it for
#   <helper>/Contents/Resources/icon.icns                 the app's icon, which macOS shows beside it
#   <helper>/Contents/MacOS/tatolabd, tatolab-cli          the runtime and the CLI (bin/tatolab: the
#                                                         filesystem is case-insensitive, so "tatolab"
#                                                         would fold onto the app's own "Tatolab")
#   <helper>/Contents/MacOS/uv                            the uv tatolabd runs from beside itself
#   <helper>/Contents/MacOS/tatolab-video-poster-frame    the poster frame helper tatolabd runs from
#                                                         beside itself
#   <helper>/Contents/MacOS/tatolab-video-codec-host      the video codec host tatolabd finds beside
#                                                         itself to offer its codec nodes
#   <helper>/Contents/MacOS/oxlint                        the linter tatolabd checks a project's views
#                                                         and controls with, from beside itself
#   <helper>/Contents/MacOS/trace_processor_shell         Perfetto's trace processor, which tatolabd
#                                                         answers questions of a performance recording
#                                                         with, from beside itself
#   <helper>/Contents/MacOS/typescript/tsc                the TypeScript compiler it checks them with,
#                                                         beside a relative link to each library file
#                                                         it reads from beside its own real path
#   <helper>/Contents/Resources/typescript/               those library files, and the compiler's
#                                                         LICENSE and NOTICE.txt
#   <helper>/Contents/Frameworks/tatolab-runtime/<path>   every Mach-O of lend/tatolab/runtime
#   <helper>/Contents/Frameworks/tatolab-browser-host.app the CEF browser host BrowserSource opens
#                                                         pages in, where tatolabd finds it from the lend
#   <helper>/Contents/Library/SystemExtensions/com.tatolab.runtime.camera.systemextension
#                                                         Tato Studio Camera, the Camera Extension
#                                                         behind the virtual camera, which tatolabd
#                                                         asks macOS to activate from there, the one
#                                                         place macOS takes it from; a unit built
#                                                         before streamlib carried it has none
#   <helper>/Contents/Resources/lend/                     the lend, each Mach-O a relative symlink
#                                                         into Frameworks/tatolab-runtime, precompiled
#                                                         for each CPython its Requires-Python admits
#   <helper>/Contents/Resources/imports/                  the unit's first-party module wheels, beside
#                                                         the lend, where tatolabd finds them; each is
#                                                         pure Python, so Resources/ holds no code
#   <helper>/Contents/Resources/samples/<name>/           the sample projects a new project can copy,
#                                                         beside the lend, where tatolabd finds them;
#                                                         each is data, so it holds no Mach-O
#   <helper>/Contents/Resources/core-projects/<name>/     the core projects every project depends on,
#                                                         beside the lend, where tatolabd finds them;
#                                                         each is data, so it holds no Mach-O
#   <helper>/Contents/Resources/carried-wheels/           the third-party wheels a new project syncs
#                                                         offline, beside the lend, where tatolabd finds
#                                                         them; each Mach-O inside them is signed with
#                                                         the Developer ID when the unit is built
#   <helper>/Contents/Resources/python-downloads/         the CPython archive tatolabd installs from as a
#                                                         uv mirror, and uv-python-downloads.json, which
#                                                         names its sha256 to uv
#   <helper>/Contents/Resources/extension-sdk/            the extension SDK kit this app's SDK build
#                                                         wrote, beside the lend, where tatolabd finds it
#                                                         first to check a project's views and controls
#                                                         against; it is data, so it holds no code
#   <helper>/Contents/Resources/streamlib-commit          the streamlib commit the runtime was built from
# Code signing requires code under MacOS/ or Frameworks/; the lend keeps its shape through the links.
#
# Usage: assemble-tatolab-app-bundle.sh <Tatolab.app> <runtime unit dir> --streamlib-commit SHA
#                                      --extension-sdk-kit DIR [--local-proof-test-root]
#   --streamlib-commit SHA   the streamlib commit the build resolved; the unit's streamlib-commit
#                            must name it
#   --extension-sdk-kit DIR  the kit this app's SDK build wrote, placed beside the lend
#   --local-proof-test-root  the unit must carry the machine-directories-under-a-test-root marker,
#                            which the helper carries too
set -euo pipefail

usage() { awk '/^# Usage:/{p=1} p&&/^#/{sub(/^# ?/,""); print; next} p{exit}' "$0" >&2; exit 2; }
[ $# -ge 2 ] || usage
app_bundle="$(cd "$1" && pwd)"
runtime_unit_directory="$(cd "$2" && pwd)"
shift 2
local_proof_test_root=false
resolved_streamlib_commit=""
extension_sdk_kit=""
while [ $# -gt 0 ]; do
  case "$1" in
    --streamlib-commit) [ $# -ge 2 ] || usage; resolved_streamlib_commit="$2"; shift ;;
    --extension-sdk-kit) [ $# -ge 2 ] || usage; extension_sdk_kit="$2"; shift ;;
    --local-proof-test-root) local_proof_test_root=true ;;
    *) usage ;;
  esac
  shift
done
[[ "$resolved_streamlib_commit" =~ ^[0-9a-f]{40}$ ]] || usage
[ -n "$extension_sdk_kit" ] || usage

tato_app_root="$(cd "$(dirname "$0")/.." && pwd)"
runtime_helper_info_plist_template="$tato_app_root/packaging/runtime-helper/Info.plist"
runtime_helper_bundle_name="Tatolab Runtime.app"
marker_file_name="machine-directories-under-a-test-root"
streamlib_commit_file_name="streamlib-commit"
lend_source="$runtime_unit_directory/lib/tatolab/lend"
first_party_modules_source="$runtime_unit_directory/lib/tatolab/imports"
carried_wheels_source="$runtime_unit_directory/lib/tatolab/carried-wheels"
sample_projects_source="$runtime_unit_directory/lib/tatolab/samples"
core_projects_source="$runtime_unit_directory/lib/tatolab/core-projects"
carried_python_downloads_source="$runtime_unit_directory/lib/tatolab/python-downloads"
browser_host_app_bundle_relative_to_the_unit="lib/tatolab/browser-host/tatolab-browser-host.app"
lent_runtime_package_relative_to_the_lend="tatolab/runtime"

contents="$app_bundle/Contents"
[ -x "$contents/MacOS/Tato Studio" ] || { echo "$app_bundle has no Contents/MacOS/Tato Studio: not a packaged Tato Studio.app" >&2; exit 1; }
for required in bin/tatolabd bin/tatolab bin/uv bin/tatolab-video-poster-frame bin/tatolab-video-codec-host "lib/tatolab/lend/$lent_runtime_package_relative_to_the_lend" lib/tatolab/imports \
  lib/tatolab/samples lib/tatolab/core-projects/tatolab-core-nodes/tatolab-project.json lib/tatolab/carried-wheels \
  lib/tatolab/python-downloads/uv-python-downloads.json "$browser_host_app_bundle_relative_to_the_unit/Contents/MacOS/tatolab-browser-host"; do
  [ -e "$runtime_unit_directory/$required" ] || { echo "runtime unit $runtime_unit_directory is missing $required" >&2; exit 1; }
done
# Anything streamlib adds to the unit would otherwise be left out of the bundle without a word.
for runtime_unit_entry in "$runtime_unit_directory"/bin/* "$runtime_unit_directory"/lib/tatolab/*; do
  case "${runtime_unit_entry#"$runtime_unit_directory/"}" in
    bin/tatolabd|bin/tatolab|bin/uv|bin/tatolab-video-poster-frame|bin/tatolab-video-codec-host|bin/oxlint|bin/typescript|bin/trace_processor_shell|lib/tatolab/lend|lib/tatolab/imports|lib/tatolab/samples|lib/tatolab/core-projects|lib/tatolab/carried-wheels|lib/tatolab/python-downloads) ;;
    # The TypeScript control client is what Studio is built against; nothing in the bundle runs it.
    lib/tatolab/runtime-client) ;;
    lib/tatolab/browser-host) ;;
    lib/tatolab/camera-extension) ;;
    *) echo "runtime unit $runtime_unit_directory ships ${runtime_unit_entry#"$runtime_unit_directory/"}, which this script does not place in the bundle" >&2; exit 1 ;;
  esac
done
for browser_host_entry in "$runtime_unit_directory"/lib/tatolab/browser-host/* "$runtime_unit_directory"/lib/tatolab/browser-host/.[!.]*; do
  [ -e "$browser_host_entry" ] || continue
  [ "${browser_host_entry#"$runtime_unit_directory/"}" = "$browser_host_app_bundle_relative_to_the_unit" ] \
    || { echo "runtime unit $runtime_unit_directory ships ${browser_host_entry#"$runtime_unit_directory/"}, which this script does not place in the bundle" >&2; exit 1; }
done
camera_extension_bundle_name="com.tatolab.runtime.camera.systemextension"
camera_extension_bundle_relative_to_the_unit="lib/tatolab/camera-extension/$camera_extension_bundle_name"
for camera_extension_entry in "$runtime_unit_directory"/lib/tatolab/camera-extension/* "$runtime_unit_directory"/lib/tatolab/camera-extension/.[!.]*; do
  [ -e "$camera_extension_entry" ] || continue
  [ "${camera_extension_entry#"$runtime_unit_directory/"}" = "$camera_extension_bundle_relative_to_the_unit" ] \
    || { echo "runtime unit $runtime_unit_directory ships ${camera_extension_entry#"$runtime_unit_directory/"}, which this script does not place in the bundle" >&2; exit 1; }
done
lend_python_versions="$("$tato_app_root/scripts/lend-python-versions.sh" "$lend_source")"
read -r -a processor_interpreter_python_versions <<<"$(tr '\n' ' ' <<<"$lend_python_versions")"
is_mach_o() { [[ "$(file -b "$1")" == Mach-O* ]]; }

# Resources/ is sealed as data, so a wheel carrying a native extension would ship unsigned code.
first_party_module_wheel_count=0
unpacked_first_party_module_wheel="$(mktemp -d)"
trap 'rm -rf "$unpacked_first_party_module_wheel"' EXIT
for first_party_modules_entry in "$first_party_modules_source"/* "$first_party_modules_source"/.[!.]*; do
  [ -e "$first_party_modules_entry" ] || continue
  first_party_modules_entry_in_the_unit="${first_party_modules_entry#"$runtime_unit_directory/"}"
  [[ -f "$first_party_modules_entry" && "$first_party_modules_entry" == *.whl ]] \
    || { echo "runtime unit $runtime_unit_directory ships $first_party_modules_entry_in_the_unit, which is not a wheel" >&2; exit 1; }
  rm -rf "${unpacked_first_party_module_wheel:?}"/*
  unzip -q "$first_party_modules_entry" -d "$unpacked_first_party_module_wheel" \
    || { echo "runtime unit $runtime_unit_directory ships $first_party_modules_entry_in_the_unit, which unzip cannot unpack" >&2; exit 1; }
  while IFS= read -r -d '' wheel_member; do
    wheel_member_name="${wheel_member#"$unpacked_first_party_module_wheel/"}"
    if [[ "$wheel_member_name" =~ \.(so(\.[0-9]+)*|dylib|bundle|pyd|node)$ ]] || is_mach_o "$wheel_member"; then
      echo "runtime unit $runtime_unit_directory ships $first_party_modules_entry_in_the_unit, whose $wheel_member_name is native code Resources/imports cannot carry" >&2
      exit 1
    fi
  done < <(find "$unpacked_first_party_module_wheel" -type f -print0)
  first_party_module_wheel_count=$((first_party_module_wheel_count + 1))
done
[ "$first_party_module_wheel_count" -gt 0 ] || { echo "runtime unit $runtime_unit_directory carries no first-party module wheel in lib/tatolab/imports" >&2; exit 1; }
# A unit built before streamlib carried the code checkers holds neither, and is placed without them.
# One that holds either holds both, and the compiler's folder holds the compiler.
typescript_compiler_source="$runtime_unit_directory/bin/typescript"
if [ -e "$runtime_unit_directory/bin/oxlint" ] || [ -e "$typescript_compiler_source" ]; then
  unit_carries_the_code_checkers=true
  for required in bin/oxlint bin/typescript/tsc; do
    [ -f "$runtime_unit_directory/$required" ] || { echo "runtime unit $runtime_unit_directory is missing $required, which it carries with the other code checker" >&2; exit 1; }
  done
  # Resources/ is sealed as data, so the compiler's folder holds no Mach-O but the compiler.
  while IFS= read -r -d '' typescript_compiler_file; do
    [ "$typescript_compiler_file" = "$typescript_compiler_source/tsc" ] && continue
    if [ ! -f "$typescript_compiler_file" ] || is_mach_o "$typescript_compiler_file"; then
      echo "runtime unit $runtime_unit_directory ships ${typescript_compiler_file#"$runtime_unit_directory/"}, which Resources/typescript cannot carry" >&2
      exit 1
    fi
  done < <(find "$typescript_compiler_source" -mindepth 1 -print0)
else
  unit_carries_the_code_checkers=false
fi
# A unit built before streamlib carried the trace processor is placed without it.
unit_carries_the_trace_processor=false
[ -e "$runtime_unit_directory/bin/trace_processor_shell" ] && unit_carries_the_trace_processor=true
# Resources/ is sealed as data, so a sample carrying a Mach-O would ship unsigned code.
sample_project_count=0
for sample_project in "$sample_projects_source"/*/; do
  [ -f "$sample_project/tatolab-project.json" ] || continue
  sample_project_count=$((sample_project_count + 1))
done
[ "$sample_project_count" -gt 0 ] || { echo "runtime unit $runtime_unit_directory carries no sample project in lib/tatolab/samples" >&2; exit 1; }
while IFS= read -r -d '' sample_project_file; do
  if is_mach_o "$sample_project_file"; then
    echo "runtime unit $runtime_unit_directory ships ${sample_project_file#"$runtime_unit_directory/"}, native code Resources/samples cannot carry" >&2
    exit 1
  fi
done < <(find "$sample_projects_source" -type f -print0)
# Resources/ is sealed as data, so a core project carrying a Mach-O would ship unsigned code.
while IFS= read -r -d '' core_project_file; do
  if is_mach_o "$core_project_file"; then
    echo "runtime unit $runtime_unit_directory ships ${core_project_file#"$runtime_unit_directory/"}, native code Resources/core-projects cannot carry" >&2
    exit 1
  fi
done < <(find "$core_projects_source" -type f -print0)
"$(dirname "$0")/place-the-extension-sdk-kit.sh" "$extension_sdk_kit" >/dev/null
unit_streamlib_commit="$(cat "$runtime_unit_directory/$streamlib_commit_file_name" 2>/dev/null || true)"
[ -n "$unit_streamlib_commit" ] || {
  echo "runtime unit $runtime_unit_directory names no streamlib commit ($streamlib_commit_file_name): build it with build-tatolab-runtime-unit.sh" >&2
  exit 1
}
[ "$unit_streamlib_commit" = "$resolved_streamlib_commit" ] || {
  echo "runtime unit $runtime_unit_directory was built from streamlib $unit_streamlib_commit, not $resolved_streamlib_commit, the commit this build resolved" >&2
  exit 1
}
if $local_proof_test_root; then
  [ -f "$runtime_unit_directory/$marker_file_name" ] || {
    echo "--local-proof-test-root needs a unit built with --machine-directories-under-a-test-root (no $marker_file_name marker)" >&2
    exit 1
  }
else
  [ ! -e "$runtime_unit_directory/$marker_file_name" ] || {
    echo "refusing to ship a test-root runtime unit: $runtime_unit_directory/$marker_file_name exists" >&2
    echo "rebuild without --machine-directories-under-a-test-root, or pass --local-proof-test-root" >&2
    exit 1
  }
fi


# The symlink target from Contents/<link_path_relative_to_contents> to Contents/<target_relative_to_contents>.
relative_path_from_contents_link() {
  local link_path_relative_to_contents="$1" target_relative_to_contents="$2"
  local link_directory="${link_path_relative_to_contents%/*}" climb=""
  local remaining="$link_directory"
  while [ -n "$remaining" ]; do
    climb="../$climb"
    case "$remaining" in
      */*) remaining="${remaining%/*}" ;;
      *) remaining="" ;;
    esac
  done
  printf '%s%s' "$climb" "$target_relative_to_contents"
}

helper_bundle="$contents/Helpers/$runtime_helper_bundle_name"
helper_contents="$helper_bundle/Contents"
rm -rf "$contents/Helpers" "$contents/Frameworks/tatolab-runtime" "$contents/Resources/lend" "$contents/Resources/watch" \
  "$contents/Library/LaunchAgents" "$contents/Resources/$marker_file_name" "$contents/Resources/$streamlib_commit_file_name" \
  "$contents/MacOS/tatolabd" "$contents/MacOS/tatolab-cli" "$contents/MacOS/moq-relay" "$contents/Resources/install.sh" \
  "$contents/MacOS/uv" "$contents/Frameworks/tatolab-python" "$contents/Resources/python"
mkdir -p "$helper_contents/MacOS" "$helper_contents/Frameworks/tatolab-runtime" "$helper_contents/Resources"

app_version="$(plutil -extract CFBundleShortVersionString raw -o - "$contents/Info.plist")"
cp "$runtime_helper_info_plist_template" "$helper_contents/Info.plist"
plutil -replace CFBundleShortVersionString -string "$app_version" "$helper_contents/Info.plist"
plutil -replace CFBundleVersion -string "$app_version" "$helper_contents/Info.plist"
plutil -lint -s "$helper_contents/Info.plist"
cp "$tato_app_root/packaging/icons/icon.icns" "$helper_contents/Resources/icon.icns"

install -m 0755 "$runtime_unit_directory/bin/tatolabd" "$helper_contents/MacOS/tatolabd"
install -m 0755 "$runtime_unit_directory/bin/tatolab" "$helper_contents/MacOS/tatolab-cli"
install -m 0755 "$runtime_unit_directory/bin/uv" "$helper_contents/MacOS/uv"
install -m 0755 "$runtime_unit_directory/bin/tatolab-video-poster-frame" "$helper_contents/MacOS/tatolab-video-poster-frame"
install -m 0755 "$runtime_unit_directory/bin/tatolab-video-codec-host" "$helper_contents/MacOS/tatolab-video-codec-host"
if $unit_carries_the_code_checkers; then
  install -m 0755 "$runtime_unit_directory/bin/oxlint" "$helper_contents/MacOS/oxlint"
  mkdir -p "$helper_contents/MacOS/typescript" "$helper_contents/Resources/typescript"
  install -m 0755 "$typescript_compiler_source/tsc" "$helper_contents/MacOS/typescript/tsc"
  # tsc reads its library files from beside its own real path, and MacOS/ holds only code: each is
  # data in Resources/, read through a link beside the compiler.
  for typescript_compiler_file in "$typescript_compiler_source"/*; do
    typescript_compiler_file_name="${typescript_compiler_file##*/}"
    [ "$typescript_compiler_file_name" = tsc ] && continue
    install -m 0644 "$typescript_compiler_file" "$helper_contents/Resources/typescript/$typescript_compiler_file_name"
    ln -s "../../Resources/typescript/$typescript_compiler_file_name" "$helper_contents/MacOS/typescript/$typescript_compiler_file_name"
  done
fi
if $unit_carries_the_trace_processor; then
  install -m 0755 "$runtime_unit_directory/bin/trace_processor_shell" "$helper_contents/MacOS/trace_processor_shell"
fi

ditto "$lend_source" "$helper_contents/Resources/lend"
ditto "$first_party_modules_source" "$helper_contents/Resources/imports"
ditto "$sample_projects_source" "$helper_contents/Resources/samples"
ditto "$core_projects_source" "$helper_contents/Resources/core-projects"
ditto "$carried_wheels_source" "$helper_contents/Resources/carried-wheels"
ditto "$carried_python_downloads_source" "$helper_contents/Resources/python-downloads"
extension_sdk_kit_placed="$("$(dirname "$0")/place-the-extension-sdk-kit.sh" "$extension_sdk_kit" "$helper_contents/Resources/extension-sdk")"
# A CEF app bundle is code, which signing takes only under MacOS/ or Frameworks/.
ditto "$runtime_unit_directory/$browser_host_app_bundle_relative_to_the_unit" "$helper_contents/Frameworks/tatolab-browser-host.app"
if [ -d "$runtime_unit_directory/$camera_extension_bundle_relative_to_the_unit" ]; then
  mkdir -p "$helper_contents/Library/SystemExtensions"
  ditto "$runtime_unit_directory/$camera_extension_bundle_relative_to_the_unit" \
    "$helper_contents/Library/SystemExtensions/$camera_extension_bundle_name"
fi
carried_wheel_count="$(find "$helper_contents/Resources/carried-wheels" -name '*.whl' -type f | wc -l | tr -d ' ')"
cp "$runtime_unit_directory/$streamlib_commit_file_name" "$helper_contents/Resources/$streamlib_commit_file_name"
find "$helper_contents/Resources/lend" -name __pycache__ -type d -prune -exec rm -rf {} +

relocated_mach_o_count=0
while IFS= read -r -d '' lend_file; do
  is_mach_o "$lend_file" || continue
  path_in_the_lend="${lend_file#"$helper_contents/Resources/lend/"}"
  case "$path_in_the_lend" in
    "$lent_runtime_package_relative_to_the_lend"/*) ;;
    *) echo "Mach-O outside lend/$lent_runtime_package_relative_to_the_lend: $path_in_the_lend" >&2; exit 1 ;;
  esac
  path_in_the_runtime_package="${path_in_the_lend#"$lent_runtime_package_relative_to_the_lend/"}"
  framework_copy="$helper_contents/Frameworks/tatolab-runtime/$path_in_the_runtime_package"
  mkdir -p "$(dirname "$framework_copy")"
  mv "$lend_file" "$framework_copy"
  ln -s "$(relative_path_from_contents_link "Resources/lend/$path_in_the_lend" \
    "Frameworks/tatolab-runtime/$path_in_the_runtime_package")" "$lend_file"
  [ -f "$lend_file" ] || { echo "the link at $lend_file does not resolve" >&2; exit 1; }
  relocated_mach_o_count=$((relocated_mach_o_count + 1))
done < <(find "$helper_contents/Resources/lend" -type f -print0)
[ "$relocated_mach_o_count" -gt 0 ] || { echo "the lend carried no Mach-O: is $runtime_unit_directory a macOS unit?" >&2; exit 1; }

# Processor interpreters (the user's venv Python) import tatolab.runtime from this lend with every
# PYTHON* variable stripped, so a missing .pyc would be written into the signed bundle, breaking its
# seal. unchecked-hash bytecode is never revalidated against the source, so it is never rewritten.
for python_version in "${processor_interpreter_python_versions[@]}"; do
  uv run --no-project --python "$python_version" python -m compileall -q --invalidation-mode unchecked-hash \
    "$helper_contents/Resources/lend"
done

if $local_proof_test_root; then
  cp "$runtime_unit_directory/$marker_file_name" "$helper_contents/Resources/$marker_file_name"
fi

echo "assembled $app_bundle from streamlib $resolved_streamlib_commit: $runtime_helper_bundle_name with tatolabd, tatolab-cli, uv, tatolab-video-poster-frame, tatolab-video-codec-host, $($unit_carries_the_code_checkers && echo 'oxlint and typescript/tsc with its library files in Resources/typescript, ')$($unit_carries_the_trace_processor && echo 'trace_processor_shell, ')$relocated_mach_o_count Mach-O in Frameworks/tatolab-runtime, the lend in Resources/lend (bytecode for CPython ${processor_interpreter_python_versions[*]}) $first_party_module_wheel_count first-party module wheel(s) in Resources/imports, $sample_project_count sample project(s) in Resources/samples, the core projects in Resources/core-projects, and $carried_wheel_count carried wheel(s) and the carried Python in Resources/carried-wheels and Resources/python-downloads, and the extension SDK kit in Resources/extension-sdk ($extension_sdk_kit_placed)$($local_proof_test_root && echo ' (local proof)')"
