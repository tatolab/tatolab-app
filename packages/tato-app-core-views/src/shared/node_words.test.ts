import { expect, test } from "vitest";
import { isANameTheCodeGave, nameInWords, nodeTitle, nodeTypeClassName, wordsForTheSeveralSelectedNodes } from "./node_words";

test("a_node_type_names_its_class_after_its_module", () => {
  expect(nodeTypeClassName("tatolab.sdk:TestPatternSource")).toBe("TestPatternSource");
  expect(nodeTypeClassName("nodes.stage_shaders:Kaleidoscope")).toBe("Kaleidoscope");
});

test("a_class_name_or_a_key_reads_as_capitalized_words", () => {
  expect(nameInWords("TestPatternSource")).toBe("Test Pattern Source");
  expect(nameInWords("H264Encoder")).toBe("H264 Encoder");
  expect(nameInWords("FacePointsTo3D")).toBe("Face Points To 3D");
  expect(nameInWords("Model3DLoader")).toBe("Model 3D Loader");
  expect(nameInWords("device_id")).toBe("Device ID");
  expect(nameInWords("vsync")).toBe("Vsync");
});

test("an_unnamed_node_is_titled_by_its_type_and_a_named_one_by_its_own_name", () => {
  expect(nodeTitle("testpatternsource", "tatolab.sdk:TestPatternSource")).toBe("Test Pattern Source");
  expect(nodeTitle("testpatternsource-2", "tatolab.sdk:TestPatternSource")).toBe("Test Pattern Source 2");
  expect(nodeTitle("entrance_cam", "tatolab.sdk:CameraSource")).toBe("entrance_cam");
  expect(isANameTheCodeGave("testpatternsource", "tatolab.sdk:TestPatternSource")).toBe(false);
  expect(isANameTheCodeGave("entrance_cam", "tatolab.sdk:CameraSource")).toBe(true);
});

test("several_selected_nodes_are_counted_and_titled_as_their_cards_are_and_a_node_not_in_the_graph_by_its_name", () => {
  const graphNodes = [
    { name: "testpatternsource", type: "tatolab.sdk:TestPatternSource" },
    { name: "lobby_screen", type: "tatolab.sdk:DisplayWindow" },
  ];
  expect(wordsForTheSeveralSelectedNodes(["testpatternsource", "lobby_screen", "gone"], graphNodes)).toEqual({
    title: "3 nodes selected",
    explanation: "Test Pattern Source, lobby_screen, gone. Select one node to edit its config.",
  });
});
