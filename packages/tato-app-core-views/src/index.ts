// The panels Tato Studio ships with itself, each a view in a folder of its own with its `tatolab_view.json`, made
// with the view SDK exactly as a project's view is and held to the same boundary: nothing here
// imports the app. A core view's type id is its folder's name.

import outlinerManifestText from "./outliner/tatolab_view.json?raw";
import libraryManifestText from "./library/tatolab_view.json?raw";
import propertiesManifestText from "./properties/tatolab_view.json?raw";
import compGraphManifestText from "./comp_graph/tatolab_view.json?raw";
import viewerManifestText from "./viewer/tatolab_view.json?raw";
import sceneManifestText from "./scene/tatolab_view.json?raw";
import historyManifestText from "./history/tatolab_view.json?raw";
import codeManifestText from "./code/tatolab_view.json?raw";
import filesManifestText from "./files/tatolab_view.json?raw";
import controlsManifestText from "./controls/tatolab_view.json?raw";
import performanceManifestText from "./performance/tatolab_view.json?raw";
import transactionsManifestText from "./transactions/tatolab_view.json?raw";

/** One core view: its folder, which names it, and its `tatolab_view.json` as written, for Studio to read like any view's. */
export interface CoreView {
  readonly folder: string;
  readonly manifest_text: string;
}

/** The core views in the order the view-type menu lists Studio's own. */
export const CORE_VIEWS: readonly CoreView[] = [
  { folder: "comp_graph", manifest_text: compGraphManifestText },
  { folder: "outliner", manifest_text: outlinerManifestText },
  { folder: "library", manifest_text: libraryManifestText },
  { folder: "properties", manifest_text: propertiesManifestText },
  { folder: "history", manifest_text: historyManifestText },
  { folder: "viewer", manifest_text: viewerManifestText },
  { folder: "scene", manifest_text: sceneManifestText },
  { folder: "code", manifest_text: codeManifestText },
  { folder: "files", manifest_text: filesManifestText },
  { folder: "controls", manifest_text: controlsManifestText },
  { folder: "performance", manifest_text: performanceManifestText },
  { folder: "transactions", manifest_text: transactionsManifestText },
];
