import type { TrayIconImage } from "../tray_icon_image.js";

/** The Tatolab mark at 64×64 in its own colors, which Windows scales to the notification area's icon size. */
export const WINDOWS_TRAY_ICON_IMAGE: TrayIconImage = { pngFileName: "tray-colored.png", isATemplate: false, theSystemShowsItsMenuOnALeftClick: false };
