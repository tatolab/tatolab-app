// Searches a recording for the blocks whose name holds some words, one of them at a time.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { findIndexAfterAStep, findProgressWords } from "@tatolab/tato-app-view-sdk/design_system/find_bar";
import type { FoundInAPerformanceRecording } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useEffect, useRef, useState } from "react";

/** How long typing pauses before what was typed is searched for. */
const PAUSE_BEFORE_A_SEARCH_MS = 150;

export type BlockSearchedFor = NonNullable<FoundInAPerformanceRecording["block"]>;

/** The words searched for, and what was found last. */
interface SearchUnderWay {
  words: string;
  found: FoundInAPerformanceRecording | null;
  refusal: string | null;
}

export interface RecordingSearch {
  /** `null` while no search is open. */
  words: string | null;
  progressWords: string;
  hasMatches: boolean;
  refusal: string | null;
  open: () => void;
  close: () => void;
  /** Searches for `words`, finding the first that began at `fromNs` or later. */
  changeWords: (words: string, fromNs: number) => void;
  step: (step: 1 | -1) => void;
}

/** A search of `recording`, `onFound` hearing each block it finds. */
export function useRecordingSearch(connection: TatoAppViewConnection, recording: string, onFound: (block: BlockSearchedFor) => void): RecordingSearch {
  const [search, setSearch] = useState<SearchUnderWay | null>(null);
  const timesAsked = useRef(0);
  const placeAskedFor = useRef(0);
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tellFound = useRef(onFound);
  useEffect(() => {
    tellFound.current = onFound;
  });
  const forgetWhatWasAsked = useCallback(() => {
    clearTimeout(pause.current);
    timesAsked.current += 1;
  }, []);
  useEffect(() => forgetWhatWasAsked, [forgetWhatWasAsked]);

  const ask = async (words: string, number: number | null, fromNs: number) => {
    timesAsked.current += 1;
    const asked = timesAsked.current;
    const reading = await connection.findABlockOfAPerformanceRecording(recording, { words, number, from_ns: fromNs });
    if (timesAsked.current !== asked) return;
    if (reading.kind === "not_read") return setSearch({ words, found: null, refusal: reading.because });
    setSearch({ words, found: reading.read, refusal: null });
    const { block } = reading.read;
    if (block === null) return;
    placeAskedFor.current = block.number - 1;
    tellFound.current(block);
  };
  const found = search?.found ?? null;
  return {
    words: search?.words ?? null,
    progressWords: found === null ? "" : findProgressWords((found.block?.number ?? 1) - 1, found.block_count),
    hasMatches: found !== null && found.block_count > 0,
    refusal: search?.refusal ?? null,
    open: () => setSearch((before) => before ?? { words: "", found: null, refusal: null }),
    close: () => {
      forgetWhatWasAsked();
      setSearch(null);
    },
    changeWords: (words, fromNs) => {
      forgetWhatWasAsked();
      setSearch({ words, found: null, refusal: null });
      if (words.trim() !== "") pause.current = setTimeout(() => void ask(words, null, Math.floor(fromNs)), PAUSE_BEFORE_A_SEARCH_MS);
    },
    step: (step) => {
      if (search === null || found === null || found.block_count === 0) return;
      placeAskedFor.current = findIndexAfterAStep(placeAskedFor.current, found.block_count, step);
      void ask(search.words, placeAskedFor.current + 1, 0);
    },
  };
}
