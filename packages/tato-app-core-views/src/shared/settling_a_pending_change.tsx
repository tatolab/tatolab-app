import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import type { PendingChange, PendingChangeSettling } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useState } from "react";
import { useRefusalOfTheLatestAsk, type RefusalOfTheLatestAsk } from "./refusal_of_the_latest_ask";

const REFUSAL_LEAD_OF_EACH_SETTLING: Readonly<Record<PendingChangeSettling["kind"], string>> = {
  accept: "Didn't accept the change:",
  undo: "Didn't undo the change:",
  put_values_back: "Didn't put the value back:",
};

/** Accepts, undoes or puts back values of a pending change of the project at `projectFolder`, one at a time, and the refusal of the latest; `null` for a project the runtime lists no folder of. */
export function useSettlingAPendingChange(
  connection: TatoAppViewConnection,
  projectFolder: string | null,
): { isSettling: boolean; settle: (change: PendingChange, settling: PendingChangeSettling) => void; settlingRefusal: RefusalOfTheLatestAsk | null } {
  const [isSettling, setIsSettling] = useState(false);
  const [settlingRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const settle = useCallback(
    (change: PendingChange, settling: PendingChangeSettling) => {
      if (projectFolder === null) return;
      setIsSettling(true);
      const settled = connection.settleThePendingChange(projectFolder, change.change, settling);
      showTheRefusalOf(
        REFUSAL_LEAD_OF_EACH_SETTLING[settling.kind],
        settled.then((applying) => {
          setIsSettling(false);
          return applying.kind === "applied" ? { kind: "done" } : { kind: "refused", because: applying.because };
        }),
      );
    },
    [connection, projectFolder, showTheRefusalOf],
  );
  return { isSettling, settle, settlingRefusal };
}

/** Accept and Undo for one pending change, as History's entry and the bar on the graph both offer them. */
export function PendingChangeButtons({ change, isDisabled, settle }: { change: PendingChange; isDisabled: boolean; settle: (change: PendingChange, settling: PendingChangeSettling) => void }) {
  return (
    <>
      <ActionButton size="small" appearance="primary" tooltip="Keeps every edit of it and takes the marks off the graph." isDisabled={isDisabled} onPressed={() => settle(change, { kind: "accept" })} data-pending-change-action="accept">
        Accept
      </ActionButton>
      <ActionButton size="small" tooltip="Takes back every edit of it at once, as one step your own Undo brings back." isDisabled={isDisabled} onPressed={() => settle(change, { kind: "undo" })} data-pending-change-action="undo">
        Undo
      </ActionButton>
    </>
  );
}
