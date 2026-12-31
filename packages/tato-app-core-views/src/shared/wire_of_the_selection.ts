import type { CompGraph, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The selection of one wire of a comp's graph. */
export type SelectedWire = Extract<StudioSelection, { kind: "wire" }>;

type Link = CompGraph["links"][number];

/** The selection of `link`, drawn in the comp `comp` at `level`. */
export function selectionOfTheLink(comp: string, { source, target }: Pick<Link, "source" | "target">, level: readonly string[]): SelectedWire {
  const endOf = ({ node, port, member }: Link["source"]) => ({ node, port, ...(member === undefined || member === null ? {} : { member }) });
  return { kind: "wire", comp, source: endOf(source), target: endOf(target), ...(level.length === 0 ? {} : { level: [...level] }) };
}

const isTheSameEnd = (one: Link["source"], other: SelectedWire["source"]): boolean => one.node === other.node && one.port === other.port && (one.member ?? null) === (other.member ?? null);

/** The link of `links`, those at the level of `selection`, that it holds; `undefined` where they hold it no more. */
export const linkOfTheSelection = (links: readonly Link[], selection: SelectedWire): Link | undefined => links.find(({ source, target }) => isTheSameEnd(source, selection.source) && isTheSameEnd(target, selection.target));
