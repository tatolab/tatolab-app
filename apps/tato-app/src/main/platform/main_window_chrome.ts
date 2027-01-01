/** The main window's title bar: macOS's hidden one the window draws under, or the desktop's own. */
export type MainWindowChrome =
  | { titleBarStyle: "hidden"; trafficLightPosition: { x: number; y: number } }
  | { titleBarStyle: "default" };

/**
 * How a window fills a display: the system's own full screen, or a borderless window of the display's size above everything
 * else, which on macOS covers the menu bar and the Dock without the system moving it to a Space of its own, where it
 * would leave the display whenever that display switched Spaces.
 */
export type FullScreenWindowMechanism = "the_systems_full_screen" | "borderless_above_everything";

/** Whether macOS shows the app in the Dock and the app switcher (`regular`) or only in the menu bar (`accessory`). */
export type MacosActivationPolicy = "regular" | "accessory";

/** Where the app's Dock presence is set. */
export interface DockIconHost {
  setActivationPolicy(activationPolicy: MacosActivationPolicy): void;
}
