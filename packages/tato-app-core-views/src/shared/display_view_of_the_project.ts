import {
  displayViewOfTheProjectIn,
  watchThePortThroughTheDisplayView,
  type ColorSpacesReading,
  type DisplayViewOfTheProject,
  type PortPictureThroughTheDisplayView,
  type PortPicturesWatchedThroughTheDisplayView,
  type PortViewerEvent,
  type StopWatching,
  type TatoAppViewConnection,
  type WhenStudioRefuses,
} from "@tatolab/tato-app-view-sdk";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { watchTheColorSpacesOfTheProject } from "@tatolab/tato-app-view-sdk/pin_services/runtime_listing_watched";
import type { PortViewerTarget } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";

/** The display view the project at `projectFolder` shows a picture on unless a node names another, followed as its OpenColorIO setup changes; `not_listed_yet` until the runtime answers, or while the project itself is not known yet, `undefined`; `null` for no project, or where the runtime does not list it. */
export function useTheDisplayViewOfTheProject(connection: TatoAppViewConnection, projectFolder: string | null | undefined): DisplayViewOfTheProject {
  const watchTheColorSpaces = useCallback(
    (listener: (reading: ColorSpacesReading) => void): StopWatching => (projectFolder === null || projectFolder === undefined ? () => undefined : watchTheColorSpacesOfTheProject(connection, projectFolder, listener)),
    [connection, projectFolder],
  );
  const reading = useViewReading(watchTheColorSpaces);
  const displayView = reading?.kind === "listed" ? displayViewOfTheProjectIn(reading.listing) : null;
  const display = displayView?.display ?? null;
  const view = displayView?.view ?? null;
  const isStillAsked = projectFolder === undefined || (projectFolder !== null && reading === null);
  return useMemo(() => (display !== null && view !== null ? { display, view } : isStillAsked ? "not_listed_yet" : null), [display, view, isStillAsked]);
}

/** `watchThePortThroughTheDisplayView` with the display view left out: each watch starts on the one named last, and follows it as it changes. */
export type WatchThePortThroughTheDisplayView = (
  connection: Pick<TatoAppViewConnection, "watchPortViewer">,
  target: PortViewerTarget,
  onEvent: (event: PortViewerEvent, throughTheDisplayView: PortPictureThroughTheDisplayView | null) => void,
  whenRefused?: WhenStudioRefuses,
) => StopWatching;

/**
 * A stable way to watch a port's pictures through `displayView`: each watch it starts reads the display view named in the latest
 * render, and moves to each display view named after. The display view is kept as layout effects run, ahead of any effect that
 * starts a watch, so a watch never starts on one already replaced.
 */
export function useWatchingThroughTheDisplayView(displayView: DisplayViewOfTheProject): WatchThePortThroughTheDisplayView {
  const displayViewNamed = useRef(displayView);
  const watchesStarted = useRef(new Set<PortPicturesWatchedThroughTheDisplayView>());
  useLayoutEffect(() => {
    displayViewNamed.current = displayView;
    for (const watch of watchesStarted.current) watch.changeTheDisplayView(displayView);
  }, [displayView]);
  return useCallback((connection, target, onEvent, whenRefused) => {
    const watch = watchThePortThroughTheDisplayView(connection, target, displayViewNamed.current, onEvent, whenRefused);
    watchesStarted.current.add(watch);
    return () => {
      watchesStarted.current.delete(watch);
      watch.stop();
    };
  }, []);
}
