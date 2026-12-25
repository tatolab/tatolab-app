// Makes the Windows installer from the app folder build-tatolab-windows-app.sh packaged: one NSIS
// program that installs for the person who runs it, with no administrator prompt, into
// %LOCALAPPDATA%\Programs, and puts the `tatolab` command on their Path. Prints the installer's path
// as its last line.
//
// Usage: node scripts/make_tatolab_windows_installer.mjs <packaged app folder> <X.Y.Z> <output dir> --unsigned
//   --unsigned  leave the installer unsigned, which Windows warns about; no build signs one yet
import { build, Platform, Arch } from "electron-builder";
import { access, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const tatoAppRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [packagedAppArgument, appVersion, outputDirectoryArgument, signing, ...remainingArguments] = process.argv.slice(2);
if (packagedAppArgument === undefined || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(appVersion ?? "") || outputDirectoryArgument === undefined || signing !== "--unsigned" || remainingArguments.length !== 0) {
  process.stderr.write("usage: make_tatolab_windows_installer.mjs <packaged app folder> <X.Y.Z> <output dir> --unsigned\n");
  process.exit(2);
}
const packagedApp = path.resolve(packagedAppArgument);
const outputDirectory = path.resolve(outputDirectoryArgument);
for (const carriedProgram of ["Tato Studio.exe", path.join("resources", "tatolab-runtime", "bin", "tatolabd.exe"), path.join("resources", "tatolab-runtime", "bin", "tatolab.exe")]) {
  await access(path.join(packagedApp, carriedProgram)).catch(() => {
    process.stderr.write(`${packagedApp} carries no ${carriedProgram}: make it with build-tatolab-windows-app.sh\n`);
    process.exit(1);
  });
}

const electronVersion = JSON.parse(await readFile(createRequire(import.meta.url).resolve("electron/package.json"), "utf8")).version;
const installerFileName = `Tato-Studio-${appVersion}-x64-setup.exe`;
const buildDirectory = await mkdtemp(path.join(os.tmpdir(), "tato-studio-installer-"));
try {
  // electron-builder names the install folder, %LOCALAPPDATA%\Programs\tato-studio, from a package.json; the app folder it wraps is already packaged.
  await writeFile(
    path.join(buildDirectory, "package.json"),
    JSON.stringify({ name: "tato-studio", productName: "Tato Studio", version: appVersion, description: "Tato Studio", author: "Tatolab LLC" }),
  );
  await build({
    projectDir: buildDirectory,
    prepackaged: packagedApp,
    targets: Platform.WINDOWS.createTarget("nsis", Arch.x64),
    publish: "never",
    config: {
      // The app's own user model ID: the Start menu entry carries it, which Windows shows notifications under.
      appId: "com.tatolab.tatolab",
      productName: "Tato Studio",
      copyright: `Copyright (c) ${new Date().getFullYear()} Tatolab LLC`,
      electronVersion,
      directories: { output: path.join(buildDirectory, "made"), buildResources: path.join(tatoAppRoot, "packaging", "windows") },
      win: { icon: path.join(tatoAppRoot, "packaging", "icons", "icon.ico"), signAndEditExecutable: false, signExecutable: false },
      nsis: {
        oneClick: true,
        perMachine: false,
        artifactName: installerFileName,
        include: path.join(tatoAppRoot, "packaging", "windows", "tato-studio-installer.nsh"),
        shortcutName: "Tato Studio",
        uninstallDisplayName: "Tato Studio",
        deleteAppDataOnUninstall: false,
        // Updates download whole, so the installer carries no map of its blocks.
        differentialPackage: false,
      },
    },
  });
  await mkdir(outputDirectory, { recursive: true });
  const madeInstaller = path.join(outputDirectory, installerFileName);
  await copyFile(path.join(buildDirectory, "made", installerFileName), madeInstaller);
  process.stdout.write(`${madeInstaller}\n`);
} finally {
  await rm(buildDirectory, { recursive: true, force: true });
}
