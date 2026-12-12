import type { ReactNode } from "react";
import type { ProjectCondition } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { compDiagnosticLines, type CompDiagnosticLine } from "./project_condition_words";

/**
 * A bar per diagnostic of a project's condition: where it applies and what is wrong in the window's words, the runtime's words behind Details, what recovers from it under them, with the
 * action that does when there is one: `whyTheActionCannotRun` says why an action cannot run now, `null` when it can.
 */
export function CompDiagnosticBars({
  condition,
  compWords,
  onActionChosen,
  whyTheActionCannotRun,
}: {
  condition: ProjectCondition | null;
  compWords: string;
  onActionChosen: (line: CompDiagnosticLine) => void;
  whyTheActionCannotRun: (line: CompDiagnosticLine) => string | null;
}) {
  return compDiagnosticLines(condition, compWords).map((line) => (
    <RefusalLine
      key={line.key}
      layout="bar"
      tone={line.tone}
      lead={line.lead}
      words={line.words}
      wordsBehindDetails={line.wordsBehindDetails}
      whatRecoversFromIt={line.whatRecoversFromIt}
      action={
        line.action.kind === "none" ? undefined : (
          <ActionButton size="small" disabledReason={whyTheActionCannotRun(line)} onPressed={() => onActionChosen(line)} data-comp-diagnostic-action={line.diagnostic.recovery}>
            {line.action.label}
          </ActionButton>
        )
      }
      data-comp-diagnostic={line.diagnostic.kind}
    />
  ));
}

/**
 * Where a project's condition bars sit above what a view shows: as tall as they are up to a third of the view, then scrolled, so
 * the view under them stays in sight however many problems the project has. Chromium lets the keyboard into a scroller with no
 * control of its own, so bars without an action still scroll from the keyboard.
 */
export function ProjectConditionBarsHolder({ compWords, children }: { compWords: string; children: ReactNode }) {
  return (
    <section aria-label={`${compWords}'s condition`} className="scrollbar-thin max-h-1/3 shrink-0 overflow-y-auto empty:hidden" data-comp-condition-bars="">
      {children}
    </section>
  );
}
