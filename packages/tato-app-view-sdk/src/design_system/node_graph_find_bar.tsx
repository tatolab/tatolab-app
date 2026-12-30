import { createContext } from "react";
import { FindBar, findProgressWords } from "./find_bar";
import { whereTheSearchMatches } from "./matched_words";

/** The nodes a find over the graph highlights, and the one it is on, which reads more strongly; nothing outside a find. */
export interface NodeGraphNodesFound {
  found_node_ids: ReadonlySet<string>;
  current_node_id: string | null;
}

/** No find open: no node highlighted. */
export const NO_NODE_GRAPH_NODE_FOUND: NodeGraphNodesFound = { found_node_ids: new Set(), current_node_id: null };

/** The nodes a find highlights, which each card reads to draw itself found. */
export const NodeGraphNodesFoundContext = createContext<NodeGraphNodesFound>(NO_NODE_GRAPH_NODE_FOUND);

/** The ids of `nodes` whose title or type name matches `findWords`, ignoring case, in their order; none for blank words. */
export function nodeGraphNodeIdsMatching(nodes: readonly { node_id: string; title: string; type_name: string | null }[], findWords: string): string[] {
  if (findWords.trim() === "") return [];
  return nodes
    .filter((graphNode) => whereTheSearchMatches(graphNode.title, findWords) !== null || (graphNode.type_name !== null && whereTheSearchMatches(graphNode.type_name, findWords) !== null))
    .map((graphNode) => graphNode.node_id);
}

/** The find bar over a graph's top right. */
export function NodeGraphFindBar({
  findWords,
  onFindWordsChanged,
  currentIndex,
  matchCount,
  onStepped,
  onClosed,
}: {
  findWords: string;
  onFindWordsChanged: (findWords: string) => void;
  currentIndex: number;
  matchCount: number;
  onStepped: (step: 1 | -1) => void;
  onClosed: () => void;
}) {
  return (
    <FindBar
      label="Find nodes"
      findWords={findWords}
      onFindWordsChanged={onFindWordsChanged}
      progressWords={findWords.trim() === "" ? "" : findProgressWords(currentIndex, matchCount)}
      hasMatches={matchCount > 0}
      onStepped={onStepped}
      onClosed={onClosed}
      className="nodrag nopan absolute top-2 right-2 z-10 shadow-lg"
      data-node-graph-find-bar=""
    />
  );
}
