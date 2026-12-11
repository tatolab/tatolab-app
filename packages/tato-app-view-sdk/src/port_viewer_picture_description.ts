// What a picture a port viewer reads states of its color and how the window shows it, and both in words: the color space it
// names, whether it is 8-bit or float, and whether it is shown as stored, through the sRGB display encoding or through a display view.

/** A display of the project's OpenColorIO setup and a view onto it, by their names as `list_color_spaces` lists them. */
export type PortViewerDisplayView = { display: string; view: string };

/** The color space a picture names, by the runtime's table of color space names: one of its names, with how it encodes light as OCIO spells it (`scene-linear`, `log`, `sdr-video`, …); an id a newer runtime's table has and this Studio's lacks; or none. */
export type PortViewerPictureColorSpace = { names: "a_color_space"; name: string; encoding: string | null } | { names: "an_unknown_color_space"; id: number } | { names: "no_color_space" };

/**
 * How the window shows a picture: its values as they are stored; for a float picture in Linear Rec.709 (sRGB) read as the node
 * writes it, through the sRGB display encoding, which turns linear light into display color with no tone mapping, so values
 * above 1 clip; or, for a picture the runtime drew through the display view the port viewer asked for, as that view drew it.
 */
export type PortViewerPictureShownThrough = "stored_values" | "srgb_display_encoding" | "display_view";

/** What the runtime states of a picture a port viewer reads, beside its pixels: the color space it names, whether its format holds 8 bits a channel (`null` for a format the runtime's table lacks; every format of the runtime's table that is not 8-bit is float), and how the window shows it. */
export type PortViewerPictureDescription = {
  color_space: PortViewerPictureColorSpace;
  holds_8_bit_channels: boolean | null;
  shown_through: PortViewerPictureShownThrough;
};

/** The color space a picture names, in words: its name, an id this Studio does not know, or that it names none. */
export function colorSpaceWords(colorSpace: PortViewerPictureColorSpace): string {
  if (colorSpace.names === "a_color_space") return colorSpace.name;
  if (colorSpace.names === "an_unknown_color_space") return `color space ${colorSpace.id}, unknown to this Studio`;
  return "no color space named";
}

/** Whether a picture's format holds 8 bits a channel or float, in a word, as every format of the runtime's texture table is one or the other; `null` for a format the runtime did not state. */
export function channelDepthWords(holds8BitChannels: boolean | null): string | null {
  if (holds8BitChannels === null) return null;
  return holds8BitChannels ? "8-bit" : "float";
}

/** What a picture is, as its wire and the port viewer write it: its color space, then 8-bit or float, as `Linear Rec.709 (sRGB) · float`. */
export function pictureDescriptionWords(picture: Pick<PortViewerPictureDescription, "color_space" | "holds_8_bit_channels">): string {
  const depthWords = channelDepthWords(picture.holds_8_bit_channels);
  return depthWords === null ? colorSpaceWords(picture.color_space) : `${colorSpaceWords(picture.color_space)} · ${depthWords}`;
}

/** The encodings, as OCIO spells them, whose values are not display color on an SDR display, so a picture in one that is shown as stored does not look as it will once taken to a display. */
const ENCODINGS_THAT_ARE_NOT_DISPLAY_COLOR: ReadonlySet<string> = new Set(["scene-linear", "display-linear", "log", "hdr-video", "edr-video"]);

/**
 * How the window shows a picture, as the port viewer says it, and what that means: through `displayView`, the display view the
 * port viewer asked for, through the sRGB display encoding, or as stored where the color space it names is not display color,
 * such as ACEScg, a camera's log or Rec.2100-PQ; `null` for a picture shown as stored that is display color already, or that
 * names no color space to tell.
 */
export function pictureShownThroughWords(picture: Pick<PortViewerPictureDescription, "color_space" | "shown_through">, displayView?: PortViewerDisplayView): { words: string; meaning: string } | null {
  if (picture.shown_through === "display_view") {
    return {
      words: displayView === undefined ? "Shown through the display's view" : `Shown through ${displayView.view} · ${displayView.display}`,
      meaning: "Studio shows this picture through the project's display and view, as an Output transform on this port would show it.",
    };
  }
  if (picture.shown_through === "srgb_display_encoding") {
    return {
      words: "Shown through the sRGB display encoding",
      meaning: "Studio turns this picture's linear light into display color with the sRGB encoding, not tone mapped: values above 1 clip. Link an Output transform to see it through a view.",
    };
  }
  const { color_space: colorSpace } = picture;
  if (colorSpace.names !== "a_color_space" || colorSpace.encoding === null || !ENCODINGS_THAT_ARE_NOT_DISPLAY_COLOR.has(colorSpace.encoding)) return null;
  return {
    words: "Shown as stored, not as display color",
    meaning: `Studio shows this picture's ${colorSpace.encoding} values as they are stored, so it does not look as it will on a display. Link an Output transform to see it through a view.`,
  };
}

/** What a picture that needs the display view says once the runtime refused to show its port through `displayView`: that it is not, how the window shows it instead, as `shownThrough` says, and why, in the runtime's words. */
export function displayViewRefusedWords(displayView: PortViewerDisplayView, because: string, shownThrough: PortViewerPictureShownThrough): { words: string; meaning: string } {
  const shownInstead = shownThrough === "srgb_display_encoding" ? "through the sRGB display encoding, not tone mapped," : "as stored";
  return {
    words: `Not shown through ${displayView.view} · ${displayView.display}`,
    meaning: `Studio shows this picture ${shownInstead} since the runtime did not show it through the project's display and view: ${because}`,
  };
}
