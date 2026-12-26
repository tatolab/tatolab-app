import { ActionButton } from "../action_button";
import type { NodeGraphCardChangedValue } from "../support/node_graph_canvas_contract";
import { NodeGraphTag } from "./node_graph_tag";

/** The tag on the header of a card an agent added that nobody has accepted or undone yet. */
export function NodeGraphCardAddedTag() {
  return (
    <NodeGraphTag className="shrink-0 bg-studio-agent-avatar font-medium text-studio-agent-text" title="Added by an agent, not accepted yet" data-node-graph-added-tag="">
      added
    </NodeGraphTag>
  );
}

/** The values an agent set on a card that nobody has accepted or undone yet, a line each above the card: the input, "was 0.4 → 0.8", and a button that puts it back. */
export function NodeGraphCardChangedValues({ changedValues, canPutBack }: { changedValues: readonly NodeGraphCardChangedValue[]; canPutBack: boolean }) {
  return (
    <ul className="node-graph-card-changed-values nodrag" aria-label="Values an agent changed" data-node-graph-changed-values="">
      {changedValues.map(({ value_key: valueKey, input_words: inputWords, change_words: changeWords, onPutBack }) => (
        <li key={valueKey} className="flex min-w-0 items-center gap-1.5 text-2xs text-studio-agent-text" data-node-graph-changed-value={valueKey}>
          <span className="min-w-0 truncate" title={`${inputWords} ${changeWords}`}>
            <b className="font-semibold">{inputWords}</b> {changeWords}
          </span>
          <ActionButton appearance="quiet" size="small" className="ml-auto h-5 shrink-0 px-1.5 text-2xs text-studio-agent-text" label={`Put back ${inputWords}`} isDisabled={!canPutBack} onPressed={onPutBack} data-node-graph-put-back={valueKey}>
            Put back
          </ActionButton>
        </li>
      ))}
    </ul>
  );
}
