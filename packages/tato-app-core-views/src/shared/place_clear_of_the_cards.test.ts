import { expect, test } from "vitest";
import { aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { placeClearOfTheCards } from "./place_clear_of_the_cards";

const cardAt = (name: string, x: number, y: number) => aGraphNode(name, { outputs: [aGraphPort("out")], studio: { position: [x, y] } });

test("keeps the place asked for where it is free, and goes below every card in the way otherwise", () => {
  const wanted = { x: 100, y: 200 };
  expect(placeClearOfTheCards([], wanted, 9)).toEqual(wanted);
  expect(placeClearOfTheCards([cardAt("beside", 400, 200), cardAt("above", 100, -100)], wanted, 9)).toEqual(wanted);
  // A card of one pin is 184 high, and 24 are kept between two.
  expect(placeClearOfTheCards([cardAt("under it", 180, 500), cardAt("there", 60, 150)], wanted, 9)).toEqual({ x: 100, y: 708 });
});
