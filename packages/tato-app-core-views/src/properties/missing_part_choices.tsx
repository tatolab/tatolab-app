// What Properties shows of a Model whose part its scene no longer holds: where it was looked for, the objects in its
// place now, each one click from being the part, and a pick in the Scene view as another way to choose one.

import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { Crosshair, TriangleAlert } from "lucide-react";
import type { MissingObjectOfAModel } from "../scene/missing_object_of_a_model";

/** A Model's part asked for by a pick: the next prim of `holder` selected, as a pick in the Scene view selects one, becomes its part. */
export interface PartPickAwaited {
  readonly stream: string;
  /** The Model's name, selected again once the pick is taken. */
  readonly model: string;
  /** The Model's part input, which the pick sets. */
  readonly part: InputAddress;
  /** The node whose prims a pick chooses among. */
  readonly holder: string;
}

const CHOICE_CLASS_NAMES =
  "inline-flex h-6 items-center gap-1 rounded-[4px] border border-line bg-raised px-2 text-xs text-fg outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/** The part `missing` names, gone from its file, with a button per object now in its place and one to pick it in the Scene view instead. */
export function MissingPartChoices({
  missing,
  isPicking,
  onUsed,
  onPickAskedFor,
  onPickCancelled,
}: {
  missing: MissingObjectOfAModel;
  /** Whether a pick in the Scene view is awaited for this Model. */
  isPicking: boolean;
  onUsed: (path: string) => void;
  onPickAskedFor: () => void;
  onPickCancelled: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 border-b px-3 py-2.5" data-properties-missing-part={missing.model.name}>
      <p className="flex items-start gap-1.5 text-xs text-warn-text">
        <TriangleAlert className="mt-px size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
        <span>
          {missing.name} not found in {missing.file}, so this Model drives nothing. {missing.objectsThere.length === 0 ? `Nothing is under ${missing.parent} now.` : `Under ${missing.parent} there is now:`}
        </span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {missing.objectsThere.map((object) => (
          <button key={object.path} type="button" className={CHOICE_CLASS_NAMES} title={`Set part to ${object.path}`} onClick={() => onUsed(object.path)} data-properties-use-object={object.path}>
            Use {object.name}
          </button>
        ))}
        {isPicking ? (
          <button type="button" className={CHOICE_CLASS_NAMES} onClick={onPickCancelled} data-properties-pick-in-the-scene-view="picking">
            <Crosshair className="size-3.5" strokeWidth={1.75} aria-hidden />
            Picking in the Scene view… Cancel
          </button>
        ) : (
          <button type="button" className={CHOICE_CLASS_NAMES} onClick={onPickAskedFor} data-properties-pick-in-the-scene-view="">
            <Crosshair className="size-3.5" strokeWidth={1.75} aria-hidden />
            Pick in Scene view
          </button>
        )}
      </div>
    </div>
  );
}
