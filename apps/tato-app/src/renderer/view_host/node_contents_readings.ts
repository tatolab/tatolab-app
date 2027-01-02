// What the nodes of one comp's graph hold inside them, such as the prims of a scene, read apart from the graph: a node's rows
// are read as the graph first names them, and again only once it names another revision of them. Until the read lands the node
// shows the rows it held before, or none, so a graph is never held up by a big scene.

import { everyNodeAmong, graphWithEachNodeChanged } from "@tatolab/tato-app-view-sdk/contents_of_nodes_held";
import type { CompGraph, NodeContentsOfOneRevision } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { TatolabBackend } from "../backend/tatolab_backend";

/** How long after a read that failed a node's rows are read again. */
const PAUSE_BEFORE_READING_A_NODES_CONTENTS_AGAIN_MS = 1_000;

/** What is read of one node. */
interface ContentsOfOneNode {
  /** The rows last read; `null` before the first read lands. */
  read: NodeContentsOfOneRevision | null;
  /** The revision the graph read last names. */
  revisionNamed: string;
  isReadInFlight: boolean;
  readAgainTimer: ReturnType<typeof setTimeout> | undefined;
}

/** The rows of every node of one comp's graph, read through `backend`; `someLanded` is told as the rows of one are read. */
export class NodeContentsReadings {
  private readonly ofEachNode = new Map<string, ContentsOfOneNode>();

  constructor(
    private readonly backend: Pick<TatolabBackend, "readNodeContents">,
    private readonly someLanded: () => void,
  ) {}

  /** Take `graph`, just read: read the rows of each node it names another revision of, and let go of the nodes it no longer holds. */
  graphLanded(graph: CompGraph): void {
    const projectId = graph.project_id;
    const holding = projectId == null ? [] : everyNodeAmong(graph.nodes).filter((node) => node.components.contents_held != null);
    const idsHolding = new Set(holding.map((node) => node.id));
    for (const [nodeId, contents] of this.ofEachNode) {
      if (idsHolding.has(nodeId)) continue;
      clearTimeout(contents.readAgainTimer);
      this.ofEachNode.delete(nodeId);
    }
    if (projectId == null) return;
    for (const { id: nodeId, components } of holding) {
      if (components.contents_held == null) continue;
      const contents = this.ofEachNode.get(nodeId) ?? { read: null, revisionNamed: "", isReadInFlight: false, readAgainTimer: undefined };
      contents.revisionNamed = components.contents_held.revision;
      this.ofEachNode.set(nodeId, contents);
      this.readUnlessItIsHeld(projectId, nodeId, contents);
    }
  }

  /** `graph` with the rows read of each of its nodes, each naming the revision those rows are of. */
  graphWithWhatIsRead(graph: CompGraph): CompGraph {
    return graphWithEachNodeChanged(graph, (node) => {
      const read = this.ofEachNode.get(node.id)?.read;
      if (read == null || node.components.contents_held == null) return node;
      return { ...node, components: { ...node.components, contents: read.rows, contents_held: { rows: read.rows.length, revision: read.revision } } };
    });
  }

  /** Read nothing again until the next graph lands. */
  stop(): void {
    for (const contents of this.ofEachNode.values()) clearTimeout(contents.readAgainTimer);
  }

  private readUnlessItIsHeld(projectId: string, nodeId: string, contents: ContentsOfOneNode): void {
    if (contents.isReadInFlight || contents.read?.revision === contents.revisionNamed) return;
    clearTimeout(contents.readAgainTimer);
    contents.isReadInFlight = true;
    const revisionAskedFor = contents.revisionNamed;
    const isStillHeld = () => this.ofEachNode.get(nodeId) === contents;
    void this.backend.readNodeContents(projectId, nodeId).then(
      ({ revision, contents: rows }) => {
        contents.isReadInFlight = false;
        if (!isStillHeld()) return;
        contents.read = revision === null ? null : { revision, rows };
        // The node may have reported again since the graph named what was asked for, which the next graph names; only a graph that landed meanwhile calls for another read now.
        if (contents.revisionNamed !== revisionAskedFor) this.readUnlessItIsHeld(projectId, nodeId, contents);
        this.someLanded();
      },
      () => {
        contents.isReadInFlight = false;
        if (isStillHeld()) contents.readAgainTimer = setTimeout(() => this.readUnlessItIsHeld(projectId, nodeId, contents), PAUSE_BEFORE_READING_A_NODES_CONTENTS_AGAIN_MS);
      },
    );
  }
}
