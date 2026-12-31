import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";

/** Goes from what is chosen here to where it is on the comp graph. */
export function ShowOnTheGraphButton({ onShown }: { onShown: () => void }) {
  return (
    <div className="mt-2 flex first:mt-0">
      <ActionButton size="small" onPressed={onShown} data-performance-show-on-the-graph="">
        Show on the graph
      </ActionButton>
    </div>
  );
}
