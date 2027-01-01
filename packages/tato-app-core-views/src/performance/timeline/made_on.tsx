import { KeyValueRows } from "@tatolab/tato-app-view-sdk/design_system/key_value_rows";
import type { SavedRecordingOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { countsGraphicsWorkWords, packageWords, whatItWasMadeOf } from "../performance_recording_words";

/** What a recording is of and was made on, with the version of each installed package it was made with. */
export function MadeOn({ recording }: { recording: SavedRecordingOnTheWire }) {
  const { packages } = recording;
  const stated = Object.entries({ ...whatItWasMadeOf(recording), "Recorded with": countsGraphicsWorkWords(recording) }).filter(([, value]) => value !== null);
  return (
    <div className="grid h-52 min-h-0 scrollbar-thin content-start gap-x-6 gap-y-2.5 overflow-y-auto border-t border-studio-area-header-line px-3 py-2.5 text-2xs tabular-nums @2xl/recording-timeline:grid-cols-2" data-recording-made-on="">
      <KeyValueRows rows={stated} />
      {packages == null ? (
        <p className="text-fg-3">This recording doesn't say which installed packages it was made with.</p>
      ) : packages.length === 0 ? (
        <p className="text-fg-3">No node came from an installed package.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-fg-3">Installed packages</h3>
          <KeyValueRows look="fields" rows={packages.map((made) => [made.name, packageWords(made)])} />
        </div>
      )}
    </div>
  );
}
