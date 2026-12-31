import { cleanup, render } from "@testing-library/react";
import { Position, ReactFlow, ReactFlowProvider } from "@xyflow/react";
import { afterEach, expect, it } from "vitest";
import { NodeGraphLinkView } from "./node_graph_link_view";
import { NodeGraphLinksMarked } from "./node_graph_links_marked";
import type { NodeGraphLinkLook, NodeGraphLinkMark } from "./support/node_graph_canvas_contract";

afterEach(cleanup);

function linkMarked(marks: ReadonlyMap<string, NodeGraphLinkMark>, look: NodeGraphLinkLook = "carrying") {
  return (
    <NodeGraphLinksMarked marks={marks}>
      <ReactFlowProvider>
        <ReactFlow nodes={[]} edges={[]} />
        <svg>
          <NodeGraphLinkView
            id="L1"
            source="a"
            target="b"
            sourceX={0}
            sourceY={0}
            targetX={100}
            targetY={40}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            data={{ graphLink: { link_id: "L1", source_node_id: "a", source_pin: "out", source_member: null, target_node_id: "b", target_pin: "in", target_member: null, look, description: "a.out → b.in, wired", warning_words: [] }, pin_type_key: "texture" }}
          />
        </svg>
      </ReactFlowProvider>
    </NodeGraphLinksMarked>
  );
}

it("draws a link with a mark amber, its words below its middle and its sentence after its description, and no other link", () => {
  const { container, rerender } = render(linkMarked(new Map([["L1", { words: "14 dropped", description: "14 messages dropped in the last minute" }]])));
  const drawn = () => {
    const link = container.querySelector('[data-node-graph-link="L1"]');
    return [link?.getAttribute("data-warned"), link?.querySelector("title")?.textContent, container.querySelector("[data-node-graph-link-mark]")?.textContent];
  };
  expect(drawn()).toEqual(["true", "a.out → b.in, wired\n14 messages dropped in the last minute", "14 dropped"]);
  expect(container.querySelector<HTMLElement>("[data-node-graph-link-mark]")?.style.transform).toBe("translate(50px, 20px) translate(-50%, 8px)");
  rerender(linkMarked(new Map([["L2", { words: "1 dropped", description: "1 message dropped in the last minute" }]])));
  expect(drawn()).toEqual([null, "a.out → b.in, wired", undefined]);
});

it("draws a failed link's cross and its mark both", () => {
  const { container } = render(linkMarked(new Map([["L1", { words: "14 dropped", description: "14 messages dropped in the last minute" }]]), "failed"));
  expect(container.querySelector("[data-node-graph-link-failed-mark]")).not.toBeNull();
  expect(container.querySelector("[data-node-graph-link-mark]")?.textContent).toBe("14 dropped");
});
