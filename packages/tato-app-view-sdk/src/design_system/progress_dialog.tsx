import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { ProgressMeter } from "./progress_meter";
import type { ControlDataAttributes } from "./support/control_data_attributes";

/**
 * A small panel over the window holding the sweep of one piece of work of unknown length, its name and a line of detail, while the window waits on it.
 * Neither a click outside nor Escape dismisses it: the work ending closes it.
 */
export function ProgressDialog({ isOpen, label, detail, ...controlDataAttributes }: { isOpen: boolean; label: string; detail: string } & ControlDataAttributes) {
  return (
    <Dialog open={isOpen} disablePointerDismissal onOpenChange={() => undefined}>
      <DialogContent showCloseButton={false} className="gap-0 py-3 sm:max-w-sm" {...controlDataAttributes}>
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <ProgressMeter label={label} detail={detail} percent={null} outcome="in_progress" />
      </DialogContent>
    </Dialog>
  );
}
