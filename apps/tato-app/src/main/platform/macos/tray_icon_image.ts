import type { TrayIconImage } from "../tray_icon_image.js";

/** The tray's mark, shown at 18pt in the menu bar from its @2x file and tinted to it as a template image. */
export const MACOS_TRAY_ICON_IMAGE: TrayIconImage = { pngFileName: "tray-template.png", isATemplate: true, theSystemShowsItsMenuOnALeftClick: true };
