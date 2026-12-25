import { lastNameOfThePath } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import type { TatolabPlatform } from "../src/shared/tatolab_backend_contract";

/** The machine the mock runtime runs on: its name and home, and the lines only its platform logs. */
export interface MockMachine {
  /** A hostname cast as the runtime casts one. */
  name: string;
  homeDirectory: string;
  /** Where the app links the `tatolab` command, or why it offers no link. */
  commandLineToolLink: { path: string } | { notOfferedBecause: string };
  /** Where the mock runtime serves its local API. */
  localApiSocket: string;
  /** The folder the mock runtime writes its own log to, under its state directory. */
  runtimeLogDirectory: string;
  vulkanLoaderLibrary: string;
  vulkanDeviceSelectedMessage: string;
  cameraOpenedAttrs: Record<string, string>;
  microphoneDevice: string;
  cameraFailure: string;
}

/** The machine `?platform=` stands for. */
export const MOCK_MACHINES: Record<TatolabPlatform, MockMachine> = {
  macos: {
    name: "jonathanf-macbook",
    homeDirectory: "/Users/jonathanf",
    commandLineToolLink: { path: "/Users/jonathanf/.local/bin/tatolab" },
    localApiSocket: "/tmp/streamlib-501/local-api.sock",
    runtimeLogDirectory: "/Users/jonathanf/Library/Application Support/Tatolab/logs",
    vulkanLoaderLibrary: "/Applications/Tato Studio.app/Contents/Frameworks/tatolab-runtime/_vulkan_driver/libvulkan.1.dylib",
    vulkanDeviceSelectedMessage: "Selected Vulkan device: Apple M1 Max (type: Integrated GPU)",
    cameraOpenedAttrs: { device: "FaceTime HD Camera", format: "1920x1080 nv12" },
    microphoneDevice: "MacBook Pro Microphone",
    cameraFailure:
      "the project's CameraSource could not open camera 0x1420000: camera access is denied for Tatolab — allow it in System Settings › Privacy & Security › Camera",
  },
  linux: {
    name: "jonathanf-workstation",
    homeDirectory: "/home/jonathanf",
    commandLineToolLink: { path: "/home/jonathanf/.local/bin/tatolab" },
    localApiSocket: "/run/user/1000/streamlib/local-api.sock",
    runtimeLogDirectory: "/home/jonathanf/.local/state/tatolab/logs",
    vulkanLoaderLibrary: "/usr/lib/x86_64-linux-gnu/libvulkan.so.1",
    vulkanDeviceSelectedMessage: "Selected Vulkan device: NVIDIA GeForce RTX 4090 (type: Discrete GPU)",
    cameraOpenedAttrs: { device: "/dev/video0", format: "1920x1080 yuyv" },
    microphoneDevice: "alsa_input.usb-Blue_Yeti",
    cameraFailure:
      "the project's CameraSource could not open camera /dev/video0: permission denied — add your user to the video group, then log in again",
  },
  windows: {
    name: "jonathanf-pc",
    homeDirectory: "C:\\Users\\jonathanf",
    commandLineToolLink: {
      notOfferedBecause: "Run C:\\Users\\jonathanf\\AppData\\Local\\Programs\\Tato Studio\\resources\\tatolab-runtime\\bin\\tatolab.exe, or add its folder to your Path to type tatolab in any terminal.",
    },
    localApiSocket: "\\\\.\\pipe\\tatolab-local-api-bfb866834a5b9661",
    runtimeLogDirectory: "C:\\Users\\jonathanf\\AppData\\Local\\Tatolab\\logs",
    vulkanLoaderLibrary: "vulkan-1.dll",
    vulkanDeviceSelectedMessage: "Selected Vulkan device: NVIDIA GeForce GTX 1080 (type: Discrete GPU)",
    cameraOpenedAttrs: { device: "Logitech BRIO", format: "1920x1080 mjpeg" },
    microphoneDevice: "Microphone (Yeti Stereo Microphone)",
    cameraFailure:
      "the project's CameraSource could not open camera Logitech BRIO: camera access is off for desktop apps — turn it on in Windows Settings › Privacy › Camera",
  },
};

/** The folder that holds the file or folder at `path`. */
export function mockParentFolderOf(path: string): string {
  return path.slice(0, path.length - lastNameOfThePath(path).length - 1);
}
