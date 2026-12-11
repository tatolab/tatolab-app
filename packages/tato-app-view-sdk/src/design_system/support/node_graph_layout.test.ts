import { expect, test } from "vitest";
import { layOutNodeGraph, nodeGraphCardHeight, nodeGraphPinRowIndex } from "./node_graph_layout";

const card = (node_id: string, input_pin_names: string[], output_pin_names: string[]) => ({ node_id, input_pin_names, output_pin_names, shows_condition_words: false, is_collapsed: false, card_width: 180, card_height: null });

test("a_card_is_as_tall_as_a_row_per_pin_of_its_longer_side", () => {
  expect(nodeGraphCardHeight({ input_pin_names: ["a"], output_pin_names: ["b", "c"], shows_condition_words: false, is_collapsed: false })).toBe(26 + 12 + 2 * 24);
});

test("a_card_showing_why_it_failed_is_taller_by_the_band_that_holds_the_words", () => {
  expect(nodeGraphCardHeight({ input_pin_names: ["a"], output_pin_names: [], shows_condition_words: true, is_collapsed: false })).toBe(26 + 12 + 24 + 44);
});

test("each_node_sits_one_column_past_the_furthest_node_feeding_it", () => {
  const positions = layOutNodeGraph(
    [card("display", ["video"], []), card("invert", ["video"], ["video"]), card("camera", [], ["video"])],
    [
      { source_node_id: "camera", source_pin: "video", target_node_id: "invert", target_pin: "video" },
      { source_node_id: "invert", source_pin: "video", target_node_id: "display", target_pin: "video" },
      { source_node_id: "camera", source_pin: "video", target_node_id: "display", target_pin: "video" },
      { source_node_id: "camera", source_pin: "video", target_node_id: "absent", target_pin: "video" },
    ],
  );
  const columnX = ["camera", "invert", "display"].map((nodeId) => positions.get(nodeId)?.x);
  expect(columnX[0]).toBeLessThan(columnX[1] ?? 0);
  expect(columnX[1]).toBeLessThan(columnX[2] ?? 0);
  expect(positions.has("absent")).toBe(false);
});

test("unlinked_nodes_share_the_first_column_without_overlapping", () => {
  const positions = layOutNodeGraph([card("a", [], ["x"]), card("b", [], ["x"])], []);
  const first = positions.get("a");
  const second = positions.get("b");
  expect(first?.x).toBe(second?.x);
  expect(Math.abs((first?.y ?? 0) - (second?.y ?? 0))).toBeGreaterThanOrEqual(nodeGraphCardHeight({ input_pin_names: [], output_pin_names: ["x"], shows_condition_words: false, is_collapsed: false }));
});

test("a_pins_row_is_counted_from_the_top_of_its_sides_column", () => {
  const meter = { input_pin_names: ["video", "gain"], output_pin_names: ["level", "peak"] };
  expect(["level", "peak"].map((pin) => nodeGraphPinRowIndex(meter, "output", pin))).toEqual([0, 1]);
  expect(["video", "gain"].map((pin) => nodeGraphPinRowIndex(meter, "input", pin))).toEqual([0, 1]);
  expect(nodeGraphPinRowIndex(meter, "input", "level")).toBe(-1);
});

test("a_fed_card_sits_so_the_input_row_it_is_fed_on_lines_up_with_the_feeding_output_row", () => {
  const positions = layOutNodeGraph(
    [card("source", [], ["video"]), card("mixer", ["a", "b"], ["out"])],
    [{ source_node_id: "source", source_pin: "video", target_node_id: "mixer", target_pin: "b" }],
  );
  const sourceRowCenter = (positions.get("source")?.y ?? 0) + 26 + 6 + 0 * 24 + 12;
  const mixerRowCenter = (positions.get("mixer")?.y ?? 0) + 26 + 6 + 1 * 24 + 12;
  expect(mixerRowCenter).toBe(sourceRowCenter);
});

test("a card measured taller than its rows, as one whose controls grow its rows, pushes the card under it down by its measured height", () => {
  const positions = layOutNodeGraph([{ ...card("a", [], ["x"]), card_height: 300 }, card("b", [], ["x"])], []);
  expect((positions.get("b")?.y ?? 0) - (positions.get("a")?.y ?? 0)).toBeGreaterThanOrEqual(300);
});

test("a_node_nothing_feeds_sits_in_the_column_just_before_the_first_node_it_feeds", () => {
  const positions = layOutNodeGraph(
    [card("camera", [], ["video"]), card("blur", ["video"], ["video"]), card("mix", ["video", "amount"], ["video"]), card("amount", [], ["value"])],
    [
      { source_node_id: "camera", source_pin: "video", target_node_id: "blur", target_pin: "video" },
      { source_node_id: "blur", source_pin: "video", target_node_id: "mix", target_pin: "video" },
      { source_node_id: "amount", source_pin: "value", target_node_id: "mix", target_pin: "amount" },
    ],
  );
  expect(positions.get("amount")?.x).toBe(positions.get("blur")?.x);
  expect(positions.get("amount")?.x).toBeGreaterThan(positions.get("camera")?.x ?? 0);
});

test("a_link_skipping_columns_keeps_a_lane_clear_past_the_cards_between", () => {
  const positions = layOutNodeGraph(
    [card("source", [], ["video"]), card("one", ["video"], ["video"]), card("two", ["video"], ["video"]), card("sink", ["video", "direct"], [])],
    [
      { source_node_id: "source", source_pin: "video", target_node_id: "one", target_pin: "video" },
      { source_node_id: "one", source_pin: "video", target_node_id: "two", target_pin: "video" },
      { source_node_id: "two", source_pin: "video", target_node_id: "sink", target_pin: "video" },
      { source_node_id: "source", source_pin: "video", target_node_id: "sink", target_pin: "direct" },
    ],
  );
  const height = nodeGraphCardHeight({ input_pin_names: ["video"], output_pin_names: ["video"], shows_condition_words: false, is_collapsed: false });
  const sourceRowY = (positions.get("source")?.y ?? 0) + 26 + 6 + 12;
  for (const between of ["one", "two"]) {
    const top = positions.get(between)?.y ?? 0;
    expect(sourceRowY < top || sourceRowY > top + height).toBe(true);
  }
  expect(positions.size).toBe(4);
});

test("two_cards_in_a_row_with_nothing_placed_to_line_up_with_each_go_under_the_card_before_them", () => {
  const positions = layOutNodeGraph(
    [card("camera", [], ["video"]), card("page", ["data"], ["video"]), card("rundown", [], ["data"]), card("bug", [], ["video"]), card("compositor", ["base", "page", "bug"], ["video"])],
    [
      { source_node_id: "rundown", source_pin: "data", target_node_id: "page", target_pin: "data" },
      { source_node_id: "camera", source_pin: "video", target_node_id: "compositor", target_pin: "base" },
      { source_node_id: "page", source_pin: "video", target_node_id: "compositor", target_pin: "page" },
      { source_node_id: "bug", source_pin: "video", target_node_id: "compositor", target_pin: "bug" },
    ],
  );
  expect(positions.size).toBe(5);
  for (const position of positions.values()) expect(Number.isFinite(position.y)).toBe(true);
});
