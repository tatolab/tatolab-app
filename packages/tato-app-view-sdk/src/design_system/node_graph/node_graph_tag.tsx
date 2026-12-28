import { cn } from "cn";
import type { HTMLAttributes, ReactNode } from "react";

/** A small tag of words on a card or a pin's card, as a condition or a fact of a pin's comp; `className` gives its colors. */
export function NodeGraphTag({ className, children, ...attributes }: { className: string; children: ReactNode } & Omit<HTMLAttributes<HTMLSpanElement>, "className" | "children">) {
  return (
    <span className={cn("rounded-sm px-1.5 text-[10px] leading-4", className)} {...attributes}>
      {children}
    </span>
  );
}
