import { useEffect, useState } from "react";
import { ProgressDialog } from "@tatolab/tato-app-view-sdk/design_system/progress_dialog";

/** How long a project's close runs before the window shows it under way, so a close that ends quickly shows nothing before the window goes. */
export const PROJECT_CLOSING_SHOWN_AFTER_MS = 400;

/** The project `projectName` closing as its window closes, shown once it has run `PROJECT_CLOSING_SHOWN_AFTER_MS`, until it ends. */
export function ProjectClosingView({ isClosing, projectName }: { isClosing: boolean; projectName: string }) {
  const [hasRunLongEnoughToShow, setHasRunLongEnoughToShow] = useState(false);
  if (!isClosing && hasRunLongEnoughToShow) setHasRunLongEnoughToShow(false);
  useEffect(() => {
    if (!isClosing) return;
    const showTimer = window.setTimeout(() => setHasRunLongEnoughToShow(true), PROJECT_CLOSING_SHOWN_AFTER_MS);
    return () => window.clearTimeout(showTimer);
  }, [isClosing]);
  return <ProgressDialog isOpen={isClosing && hasRunLongEnoughToShow} label={`Closing ${projectName}`} detail="Ending its streams and letting go of what they hold." data-project-closing="" />;
}
