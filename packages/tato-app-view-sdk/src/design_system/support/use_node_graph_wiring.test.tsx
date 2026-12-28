// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { Position, type Connection, type FinalConnectionState } from "@xyflow/react";
import { afterEach, expect, test, vi } from "vitest";
import { nodeGraphPinKey, type NodeGraphCanvasEditing, type NodeGraphWireFits } from "./node_graph_canvas_contract";
import { useNodeGraphWiring } from "./use_node_graph_wiring";

afterEach(cleanup);

/** A wire let go as React Flow reports one it holds no connection for, so nothing is placed for it. */
const LET_GO: FinalConnectionState = { isValid: null, from: null, fromHandle: null, fromPosition: null, fromNode: null, to: null, toHandle: null, toPosition: null, toNode: null, pointer: null };
const MOUSE_UP = new MouseEvent("mouseup");
const LET_GO_AT_90_40 = new MouseEvent("mouseup", { clientX: 90, clientY: 40 });
const LET_GO_HALFWAY_FROM_10_20 = { at: { on_the_canvas: { x: 90, y: 40 }, in_the_element: { x: 90, y: 40 } }, halfway_along_the_wire: { x: 50, y: 30 } };

/** A wire dragged off the handle `from`, at 10, 20 on the canvas, and let go on the handle `to`, each by its card and handle id, as React Flow reports it. */
function letGoOn(from: [string, string], to: [string, string]): FinalConnectionState {
  const handle = ([nodeId, id]: [string, string]) => ({ id, nodeId, x: 0, y: 0, width: 10, height: 10, position: Position.Left, type: id.startsWith("output:") ? ("source" as const) : ("target" as const) });
  const node = { id: from[0], position: { x: 0, y: 0 }, data: {}, measured: {}, internals: { positionAbsolute: { x: 0, y: 0 }, z: 0, userNode: { id: from[0], position: { x: 0, y: 0 }, data: {} } } };
  return { isValid: true, from: { x: 10, y: 20 }, fromHandle: handle(from), fromPosition: Position.Right, fromNode: node, to: { x: 90, y: 40 }, toHandle: handle(to), toPosition: Position.Left, toNode: { ...node, id: to[0] }, pointer: { x: 90, y: 40 } };
}

/** The wiring over an editing whose `fitsOfAWireFrom` answers only when the test says, each answer resolving the drag it was asked for. */
function wiringAnsweredByTheTest() {
  const answers: ((fits: NodeGraphWireFits) => void)[] = [];
  const fitsOfAWireFrom = vi.fn(() => new Promise<NodeGraphWireFits>((resolve) => answers.push(resolve)));
  const applied = async () => "applied" as const;
  const editing: NodeGraphCanvasEditing = {
    onCardsMoved: applied,
    fitsOfAWireFrom,
    onPinsWired: vi.fn(),
    onWireLetGoOverTheCanvas: vi.fn(),
    onNodeAskedFor: vi.fn(),
    onNodeTypeDropped: vi.fn(),
    doesItTakeTheSceneObject: () => true,
    onSceneObjectDropped: vi.fn(),
    onNoteAskedFor: vi.fn(),
    onDeleted: vi.fn(),
    onFrameAskedFor: applied,
    onSubgraphAskedFor: vi.fn(),
    onFrameChanged: vi.fn(),
    onFrameRemoved: vi.fn(),
    onCardCollapsed: vi.fn(),
    onBundleOpened: vi.fn(),
    onArrayEdited: vi.fn(),
    onNoteChanged: applied,
    onTidiedUp: applied,
  };
  const canvasPointOf = (point: { x: number; y: number }) => ({ on_the_canvas: point, in_the_element: point });
  const { result } = renderHook(() => useNodeGraphWiring(editing, canvasPointOf));
  return { result, answers, fitsOfAWireFrom, onPinsWired: editing.onPinsWired };
}

const connection = (source: [string, string], target: [string, string]): Connection => ({ source: source[0], sourceHandle: `output:${source[1]}`, target: target[0], targetHandle: `input:${target[1]}` });

const FITS_OF_THE_PATTERN_OUTPUT: NodeGraphWireFits = new Map([
  [nodeGraphPinKey("blur", "input", "video_in", null), { outcome: "connects", words: null }],
  [nodeGraphPinKey("blur", "input", "gain", null), { outcome: "refused", words: "cannot link pattern.video (Image) to blur.gain (Channels)", takes_the_wire_though_refused: false }],
]);

test("a wire dragged off a pin asks once how it fits, judges nothing until the answer arrives, then refuses only the pins the answer refuses", async () => {
  const { result, answers, fitsOfAWireFrom } = wiringAnsweredByTheTest();

  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "pattern", handleId: "output:video", handleType: "source" }));
  expect(fitsOfAWireFrom).toHaveBeenCalledWith({ node_id: "pattern", side: "output", pin: "video", member: null });
  expect(result.current.wireFits).toBeNull();
  expect(result.current.canTheConnectionBeWired(connection(["pattern", "video"], ["blur", "gain"]))).toBe(true);

  await act(async () => answers[0]?.(FITS_OF_THE_PATTERN_OUTPUT));
  expect(result.current.wireFits).toBe(FITS_OF_THE_PATTERN_OUTPUT);
  expect(result.current.canTheConnectionBeWired(connection(["pattern", "video"], ["blur", "gain"]))).toBe(false);
  expect(result.current.canTheConnectionBeWired(connection(["pattern", "video"], ["blur", "video_in"]))).toBe(true);
  expect(result.current.canTheConnectionBeWired(connection(["pattern", "video"], ["tally", "picture"]))).toBe(true);

  act(() => result.current.followTheWireLetGo(MOUSE_UP, LET_GO));
  expect(result.current.wireFits).toBeNull();
  expect(result.current.canTheConnectionBeWired(connection(["pattern", "video"], ["blur", "gain"]))).toBe(true);
  expect(fitsOfAWireFrom).toHaveBeenCalledTimes(1);
});

test("a wire dragged off an input is judged by the output at its other end", async () => {
  const { result, answers } = wiringAnsweredByTheTest();

  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "glow", handleId: "input:image", handleType: "target" }));
  await act(async () => answers[0]?.(new Map([[nodeGraphPinKey("tally", "output", "tally", null), { outcome: "refused", words: "a link joins two ports of one family", takes_the_wire_though_refused: false }]])));

  expect(result.current.canTheConnectionBeWired(connection(["tally", "tally"], ["glow", "image"]))).toBe(false);
  expect(result.current.canTheConnectionBeWired(connection(["glow", "result"], ["glow", "image"]))).toBe(true);
});

test("an answer that arrives after its wire is let go is dropped, and a later drag's answer is kept", async () => {
  const { result, answers } = wiringAnsweredByTheTest();

  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "pattern", handleId: "output:video", handleType: "source" }));
  act(() => result.current.followTheWireLetGo(MOUSE_UP, LET_GO));
  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "pattern", handleId: "output:video", handleType: "source" }));
  await act(async () => answers[0]?.(FITS_OF_THE_PATTERN_OUTPUT));
  expect(result.current.wireFits).toBeNull();

  const fitsOfTheSecondDrag: NodeGraphWireFits = new Map();
  await act(async () => answers[1]?.(fitsOfTheSecondDrag));
  expect(result.current.wireFits).toBe(fitsOfTheSecondDrag);
});

test("a wire dragged off a member's socket asks from the member, is judged at the member it ends on, and wires the members it joins", async () => {
  const { result, answers, fitsOfAWireFrom, onPinsWired } = wiringAnsweredByTheTest();

  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "meter", handleId: "output:levels/left", handleType: "source" }));
  expect(fitsOfAWireFrom).toHaveBeenCalledWith({ node_id: "meter", side: "output", pin: "levels", member: "left" });
  await act(async () => answers[0]?.(new Map([[nodeGraphPinKey("mix", "input", "levels", "right"), { outcome: "refused", words: "a Float member does not take a Texture", takes_the_wire_though_refused: false }]])));

  expect(result.current.canTheConnectionBeWired(connection(["meter", "levels/left"], ["mix", "levels/right"]))).toBe(false);
  expect(result.current.canTheConnectionBeWired(connection(["meter", "levels/left"], ["mix", "levels/left"]))).toBe(true);
  act(() => result.current.followTheWireLetGo(LET_GO_AT_90_40, letGoOn(["meter", "output:levels/left"], ["mix", "input:levels/left"])));
  expect(onPinsWired).toHaveBeenCalledWith({ node_id: "meter", pin: "levels", member: "left" }, { node_id: "mix", pin: "levels", member: "left" }, LET_GO_HALFWAY_FROM_10_20);
});

test("a refused pin whose refusal suggests an edit that fixes it takes the wire, so the link is sent and its refusal offers the fix", async () => {
  const { result, answers } = wiringAnsweredByTheTest();

  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "sweep", handleId: "output:result", handleType: "source" }));
  await act(async () =>
    answers[0]?.(
      new Map([
        [nodeGraphPinKey("beat", "input", "beats_per_minute", null), { outcome: "refused", words: "To fix: place a `nodes.sweep:SweepPosition` node between them", takes_the_wire_though_refused: true }],
        [nodeGraphPinKey("glow", "input", "image", null), { outcome: "refused", words: "no node type converts between them", takes_the_wire_though_refused: false }],
      ]),
    ),
  );

  expect(result.current.canTheConnectionBeWired(connection(["sweep", "result"], ["beat", "beats_per_minute"]))).toBe(true);
  expect(result.current.canTheConnectionBeWired(connection(["sweep", "result"], ["glow", "image"]))).toBe(false);
});

test("a wire let go on a pin the runtime refuses is sent with where it was let go, so its refusal shows there, and onConnect of the same drag sends nothing more", async () => {
  const { result, answers, onPinsWired } = wiringAnsweredByTheTest();

  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "blur", handleId: "input:gain", handleType: "target" }));
  await act(async () => answers[0]?.(new Map([[nodeGraphPinKey("pattern", "output", "video", null), { outcome: "refused", words: "no node type converts between them", takes_the_wire_though_refused: false }]])));
  act(() => result.current.wireThePinsClicked(connection(["pattern", "video"], ["blur", "gain"])));
  expect(onPinsWired).not.toHaveBeenCalled();
  act(() => result.current.followTheWireLetGo(LET_GO_AT_90_40, letGoOn(["blur", "input:gain"], ["pattern", "output:video"])));
  expect(onPinsWired).toHaveBeenCalledExactlyOnceWith({ node_id: "pattern", pin: "video", member: null }, { node_id: "blur", pin: "gain", member: null }, LET_GO_HALFWAY_FROM_10_20);
});

test("a wire let go on a pin of its own side links nothing, and two pins clicked one after the other are wired with no place let go", () => {
  const { result, onPinsWired } = wiringAnsweredByTheTest();

  act(() => result.current.askHowTheWireFits(MOUSE_UP, { nodeId: "pattern", handleId: "output:video", handleType: "source" }));
  act(() => result.current.followTheWireLetGo(LET_GO_AT_90_40, letGoOn(["pattern", "output:video"], ["tally", "output:tally"])));
  expect(onPinsWired).not.toHaveBeenCalled();
  act(() => result.current.wireThePinsClicked(connection(["pattern", "video"], ["blur", "video_in"])));
  expect(onPinsWired).toHaveBeenCalledExactlyOnceWith({ node_id: "pattern", pin: "video", member: null }, { node_id: "blur", pin: "video_in", member: null }, null);
});
