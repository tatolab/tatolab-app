// A stand-in Scene Render, Colour transform and Output transform on the every-pin-kind sample's graph, since no graph recording
// holds them: `render` sends a float picture in Linear Rec.709 (sRGB) on `scene_linear`, as Scene Render names its scene-linear
// output, and `output_transform` takes it to `displayed` as an 8-bit sRGB - Display picture. `colour_transform` takes the same
// picture to a display through a view, its colour spaces, display, view and look each a String naming one of the project's
// OCIO config, annotated with the control the runtime's Colour transform states, and its `changed` plays the displayed render. Their port viewers play the same drawn
// render both ways: the float one as its half-float pixels, which Studio shows through the sRGB display encoding, and the
// display one as those pixels already taken to the display. The runtime's Output transform draws through an OCIO view
// with ACES tone mapping; the stand-in rolls highlights off with a plain x / (1 + x) curve before the same encoding, only
// so the two pictures differ where a real view transform and a display encoding differ: above 1.

import type { PortViewerPictureDescription } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort, MockStreamGraph } from "./mock_stream_fixtures";
import { mockRecordedGraphOfTheEveryPinKindSample } from "./mock_recordings";

/** What a stand-in port of a picture plays, by the picture it carries. */
export type MockPicturePlayed = "test_pattern" | "linear_render" | "displayed_render";

const SCENE_RENDER_TYPE = "tatolab.scene:SceneRender";
const OUTPUT_TRANSFORM_TYPE = "core_nodes.output_transform:OutputTransform";
const COLOUR_TRANSFORM_TYPE = "core_nodes.colour_transform:ColourTransform";

/** The picture the stand-in's float output names, as the runtime describes it. */
export const MOCK_LINEAR_RENDER_PICTURE: PortViewerPictureDescription = {
  colour_space: { names: "a_colour_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" },
  holds_8_bit_channels: false,
  shown_through: "srgb_display_encoding",
};

/** The picture the stand-in Output transform sends, as the runtime describes it. */
export const MOCK_DISPLAYED_RENDER_PICTURE: PortViewerPictureDescription = {
  colour_space: { names: "a_colour_space", name: "sRGB - Display", encoding: "sdr-video" },
  holds_8_bit_channels: true,
  shown_through: "stored_values",
};

/** What the port `portName` of a node of `nodeType` plays: the stand-ins' render, or the test pattern every other Image port plays. */
export function mockPicturePlayedBy(nodeType: string, portName: string): MockPicturePlayed {
  if (nodeType === SCENE_RENDER_TYPE && portName === "scene_linear") return "linear_render";
  if (nodeType === OUTPUT_TRANSFORM_TYPE && portName === "displayed") return "displayed_render";
  if (nodeType === COLOUR_TRANSFORM_TYPE && portName === "changed") return "displayed_render";
  return "test_pattern";
}

const TEXTURE_STREAM = { pin_type: { type: "texture" }, flow: "stream" } as const;

function texturePort(name: string): MockGraphPort {
  return { name, family: "image", stream_facts: null, values_checked: null, pin: TEXTURE_STREAM, value_read: null, takes_a_wire: true };
}

const STAND_IN_SCENE_RENDER: MockGraphNode = {
  name: "render",
  type: SCENE_RENDER_TYPE,
  kind: "process",
  state: "Running",
  config: {},
  input_ports: [],
  output_ports: [texturePort("scene_linear")],
};

const STAND_IN_OUTPUT_TRANSFORM: MockGraphNode = {
  name: "output_transform",
  type: OUTPUT_TRANSFORM_TYPE,
  kind: "process",
  state: "Running",
  config: {},
  input_ports: [texturePort("picture")],
  output_ports: [texturePort("displayed")],
};

/** A String input of the stand-in Colour transform holding `value`, drawn with the control `control` names, when it names one. */
function stringInput(name: string, value: string, control?: string): MockGraphPort {
  return {
    name,
    family: null,
    stream_facts: null,
    values_checked: null,
    pin: { pin_type: { type: "string" }, flow: "value" },
    value_read: { value, comes_from: "default" },
    takes_a_wire: true,
    ...(control === undefined ? {} : { annotations: { control } }),
  };
}

const STAND_IN_COLOUR_TRANSFORM: MockGraphNode = {
  name: "colour_transform",
  type: COLOUR_TRANSFORM_TYPE,
  kind: "process",
  state: "Running",
  config: {},
  input_defaults: { change: "display and view", source: "", destination: "ACEScg", display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)", look: "", config: "" },
  input_ports: [
    texturePort("picture"),
    {
      name: "change",
      family: null,
      stream_facts: null,
      values_checked: null,
      pin: { pin_type: { type: "menu", option_names: ["colour space", "display and view", "look"] }, flow: "value" },
      value_read: { value: "display and view", comes_from: "default" },
      takes_a_wire: true,
    },
    stringInput("source", "", "ocio_colour_space"),
    stringInput("destination", "ACEScg", "ocio_colour_space"),
    stringInput("display", "sRGB - Display", "ocio_display"),
    stringInput("view", "ACES 2.0 - SDR 100 nits (Rec.709)", "ocio_view"),
    stringInput("look", "", "ocio_look"),
    stringInput("config", ""),
  ],
  output_ports: [texturePort("changed")],
};

const RENDER_INTO_THE_COLOUR_TRANSFORM: MockGraphLink = { id: "render-into-the-colour-transform-link", source_node: "render", source_port: "scene_linear", target_node: "colour_transform", target_port: "picture", state: "wired" };

const RENDER_INTO_THE_OUTPUT_TRANSFORM: MockGraphLink = { id: "render-scene-linear-link", source_node: "render", source_port: "scene_linear", target_node: "output_transform", target_port: "picture", state: "wired" };

/** The every-pin-kind sample's graph with the stand-in `render` linked into the stand-in `colour_transform` and `output_transform`. */
export function mockEveryPinKindGraphWithAStandInSceneRender(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    nodes: [...graph.nodes, STAND_IN_SCENE_RENDER, STAND_IN_COLOUR_TRANSFORM, STAND_IN_OUTPUT_TRANSFORM],
    links: [...graph.links, RENDER_INTO_THE_COLOUR_TRANSFORM, RENDER_INTO_THE_OUTPUT_TRANSFORM],
  };
}

/** The IEEE 754 half-precision bits nearest `value`, for the finite, non-negative light the stand-in draws. */
function halfFloatBitsOf(value: number): number {
  if (!(value > 0)) return 0;
  if (value >= 65504) return 0x7bff;
  const exponent = Math.floor(Math.log2(value));
  if (exponent < -14) return Math.round(value / 2 ** -24);
  const fraction = Math.round((value / 2 ** exponent - 1) * 1024);
  return fraction === 1024 ? ((exponent + 16) << 10) : ((exponent + 15) << 10) | fraction;
}

/** The colours of the render's bands, as linear light at an exposure of 1: grey, then a warm, a red, a green and a blue surface. */
const BAND_COLOURS: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1, 0.55, 0.2],
  [0.9, 0.08, 0.05],
  [0.08, 0.7, 0.12],
  [0.05, 0.12, 0.9],
];

/** The brightest light the render's exposure ramp reaches at its right edge, past what a display shows. */
const RAMP_REACHES = 4;

/** The linear light at pixel (`x`, `y`) of the stand-in render `width` by `height`, its sun at `sunX`: bands of colour lit from 0 at the left to `RAMP_REACHES` at the right, and a sun far brighter than the display. */
function linearLightAt(x: number, y: number, width: number, height: number, sunX: number): [number, number, number] {
  const band = BAND_COLOURS[Math.min(BAND_COLOURS.length - 1, Math.floor((y / height) * BAND_COLOURS.length))] ?? [1, 1, 1];
  const exposure = (x / (width - 1)) * RAMP_REACHES;
  const sunDistance = Math.hypot(x - sunX, y - height / 2) / (height / 6);
  const sun = sunDistance < 1 ? 16 * (1 - sunDistance * sunDistance) : 0;
  return [band[0] * exposure + sun, band[1] * exposure + sun, band[2] * exposure + sun];
}

/** Where the render's sun stands on frame `framesDrawn`, moving across and back. */
function sunXOn(framesDrawn: number, width: number): number {
  return width * (0.5 + 0.35 * Math.sin(framesDrawn / 40));
}

/** The stand-in render's frame `framesDrawn`, `width` by `height`, as `rgba16_float` pixels in Linear Rec.709, rows unpadded. */
export function mockLinearRenderPixels(width: number, height: number, framesDrawn: number): Uint8Array {
  const halves = new Uint16Array(width * height * 4);
  const sunX = sunXOn(framesDrawn, width);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sample = (y * width + x) * 4;
      const light = linearLightAt(x, y, width, height, sunX);
      halves[sample] = halfFloatBitsOf(light[0]);
      halves[sample + 1] = halfFloatBitsOf(light[1]);
      halves[sample + 2] = halfFloatBitsOf(light[2]);
      halves[sample + 3] = 0x3c00;
    }
  }
  return new Uint8Array(halves.buffer);
}

/** The sRGB display encoding of linear light 0–1. */
function srgbEncoded(linear: number): number {
  return linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
}

/** The stand-in Output transform's frame `framesDrawn`: the same render with its highlights rolled off, as `rgba8_unorm` pixels in sRGB - Display, rows unpadded. */
export function mockDisplayedRenderPixels(width: number, height: number, framesDrawn: number): Uint8Array {
  const bytes = new Uint8ClampedArray(width * height * 4);
  const sunX = sunXOn(framesDrawn, width);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = (y * width + x) * 4;
      const light = linearLightAt(x, y, width, height, sunX);
      for (let channel = 0; channel < 3; channel += 1) {
        const value = light[channel] ?? 0;
        bytes[pixel + channel] = 255 * srgbEncoded(value / (1 + value));
      }
      bytes[pixel + 3] = 255;
    }
  }
  return new Uint8Array(bytes.buffer);
}
