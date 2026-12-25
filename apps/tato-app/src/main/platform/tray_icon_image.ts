/** The tray's icon as a platform shows it, by its file name in the app's icons directory. */
export interface TrayIconImage {
  pngFileName: string;
  /** Whether the system tints it to the menu bar's appearance, as macOS does a template image. */
  isATemplate: boolean;
  /** What a left click does: the system shows the menu on either click on macOS and Linux; Windows shows it on a right click alone, and a left click opens the app. */
  aLeftClick: "shows_the_menu" | "opens_the_app";
}
