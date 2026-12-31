import { cn } from "cn";
import type { ComponentProps } from "react";

/** A figure on a graph canvas, beside the card or the link it is of; `warn` where a person should look into it. */
export function NodeGraphFigure({ tone = "plain", className, ...rest }: { tone?: "plain" | "warn" } & ComponentProps<"span">) {
  return <span className={cn("rounded-sm bg-studio-graph-tools px-1 font-mono whitespace-nowrap tabular-nums", tone === "warn" ? "text-2xs text-warn" : "text-xs text-fg-2", className)} {...rest} />;
}
