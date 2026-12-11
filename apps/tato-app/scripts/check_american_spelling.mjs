// Fails on a British spelling anywhere in the repository's own text and file paths: the app is
// written in American English, window text, identifiers, comments and docs alike (`color`,
// `behavior`, `gray`, `center`, `license`, `normalize`, `canceled`). A British spelling is found
// inside identifiers too (`colour_space`, `ColourPicker`, `HDR_COLOUR`, `recoloured`); letters
// whose case changes partway (`propertyRead` holds `tyRe`) are no word, and pass.
//
// Names other people own pass: WAI-ARIA's aria-labelledby, GitHub Actions' cancelled(), the Web
// Audio API's AnalyserNode, the H.264/H.265 syntax elements, and a pin's former names. Third-party
// text is not read: node_modules, lock files, the changelog and license files, nor this check
// and its test, which spell out the words it refuses. Anything else is
// named in british_spelling_exceptions.txt at the repository's root, one `<path> <spelling>` per
// line.
//
// Usage: node scripts/check_american_spelling.mjs
//   exits 1, naming each British spelling and the American one to write, when it finds any
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Found anywhere in a word: no American word holds one of these. */
const FOUND_ANYWHERE_IN_A_WORD = [
  ["colour", "color"], ["behaviour", "behavior"], ["favour", "favor"], ["neighbour", "neighbor"],
  ["honour", "honor"], ["flavour", "flavor"], ["harbour", "harbor"], ["humour", "humor"],
  ["rumour", "rumor"], ["labour", "labor"], ["vapour", "vapor"], ["armour", "armor"],
  ["savour", "savor"], ["odour", "odor"], ["centred", "centered"], ["centring", "centering"],
  ["centre", "center"], ["fibre", "fiber"], ["theatre", "theater"], ["calibre", "caliber"],
  ["spectre", "specter"], ["sombre", "somber"], ["metred", "metered"], ["metre", "meter"],
  ["litre", "liter"], ["licencing", "licensing"], ["licence", "license"], ["defence", "defense"],
  ["offence", "offense"], ["pretence", "pretense"], ["cancelled", "canceled"],
  ["cancelling", "canceling"], ["labelled", "labeled"], ["labelling", "labeling"],
  ["travelled", "traveled"], ["travelling", "traveling"], ["traveller", "traveler"],
  ["signalled", "signaled"], ["signalling", "signaling"], ["modelled", "modeled"],
  ["modelling", "modeling"], ["levelled", "leveled"], ["levelling", "leveling"],
  ["fuelled", "fueled"], ["fuelling", "fueling"], ["totalled", "totaled"],
  ["channelled", "channeled"], ["tunnelled", "tunneled"], ["judgement", "judgment"],
  ["acknowledgement", "acknowledgment"], ["catalogued", "cataloged"], ["cataloguing", "cataloging"],
  ["catalogue", "catalog"], ["analogue", "analog"], ["dialogue", "dialog"], ["artefact", "artifact"],
  ["aluminium", "aluminum"], ["greyscale", "grayscale"],
];

/** Found only as a whole word or one part of an identifier: `programme` starts `programmer`. */
const FOUND_AS_A_WHOLE_WORD = [
  ["grey", "gray"], ["greys", "grays"], ["greyed", "grayed"], ["greyish", "grayish"],
  ["greying", "graying"], ["greyer", "grayer"], ["programme", "program"], ["programmes", "programs"],
  ["tyre", "tire"], ["tyres", "tires"], ["whilst", "while"], ["amongst", "among"],
  ["analyse", "analyze"], ["analysed", "analyzed"], ["analysing", "analyzing"],
  ["analyser", "analyzer"], ["analysers", "analyzers"], ["paralyse", "paralyze"],
  ["paralysed", "paralyzed"], ["catalyse", "catalyze"], ["catalysed", "catalyzed"],
  ["fulfil", "fulfill"], ["fulfils", "fulfills"], ["fulfilment", "fulfillment"], ["enrol", "enroll"],
  ["enrolment", "enrollment"], ["instalment", "installment"], ["skilful", "skillful"],
  ["wilful", "willful"], ["ageing", "aging"], ["cheque", "check"], ["plough", "plow"],
  ["sceptical", "skeptical"],
];

/** The stems that end in `-ise` in British spelling and `-ize` in American. */
const ISE_STEMS = [
  "normal", "initial", "serial", "optim", "recogn", "organ", "synchron", "real", "final", "minim",
  "maxim", "custom", "priorit", "summar", "visual", "util", "author", "special", "material",
  "categor", "emphas", "apolog", "central", "standard", "sanit", "token", "quant", "parameter",
  "parametr", "character", "general", "local", "memor", "virtual", "capital", "stabil", "equal",
  "linear", "raster", "vector", "discret", "random", "digital", "legal", "modern", "critic",
  "sympath", "polar", "harmon", "jeopard", "neutral", "rational", "regular", "scrutin", "subsid",
  "symbol", "theor", "trivial", "uniform",
];
const ISE_ENDINGS = ["isational", "isations", "isation", "ising", "ised", "ises", "isers", "iser", "isable", "ise"];

/** Names others own, kept as they spell them wherever they appear. */
const NAMES_OTHERS_OWN = [
  "aria-labelledby", "ariaLabelledBy",
  "!cancelled()", "${{ cancelled()", ".cancelled(", ".cancelled_owned(", "is_cancelled",
  "createAnalyser", "AnalyserNode",
  "separate_colour_plane_flag", "colour_primaries", "colour_description_present_flag",
  "colour_description_present", "mastering_display_colour_volume", "colour_plane_id",
  "residual_adaptive_colour_transform_enabled_flag",
];

/** Text on a line naming a pin's former names, which a saved project still uses. */
const MARKS_OF_A_PINS_FORMER_NAMES = ["FormerlyNamed(", "former_names"];

const ALLOWED_SPELLINGS_FILE = "british_spelling_exceptions.txt";

/** Every British spelling, each with the American spelling and whether it is found only as a word. */
export function everyBritishSpelling() {
  const spellings = [
    ...FOUND_ANYWHERE_IN_A_WORD.map(([british, american]) => ({ british, american, onlyAsAWord: false })),
    ...FOUND_AS_A_WHOLE_WORD.map(([british, american]) => ({ british, american, onlyAsAWord: true })),
  ];
  for (const stem of ISE_STEMS) {
    for (const ending of ISE_ENDINGS) {
      spellings.push({ british: stem + ending, american: stem + ending.replace("is", "iz"), onlyAsAWord: false });
    }
  }
  return spellings;
}

const SPELLINGS = everyBritishSpelling();
const BRITISH_SPELLING_PATTERN = new RegExp(
  `(?=(${[...SPELLINGS].sort((left, right) => right.british.length - left.british.length).map((spelling) => spelling.british).join("|")}))`,
  "gi",
);
const SPELLING_BY_BRITISH = new Map(SPELLINGS.map((spelling) => [spelling.british, spelling]));

const isLowercase = (character) => character !== undefined && /[a-z]/.test(character);
const isUppercase = (character) => character !== undefined && /[A-Z]/.test(character);
const isLetter = (character) => isLowercase(character) || isUppercase(character);

/** `american` in the case `asWritten` is in, or `null` when `asWritten` is not one word. */
function americanInTheCaseWritten(asWritten, american) {
  if (asWritten === asWritten.toLowerCase()) return american;
  if (asWritten === asWritten.toUpperCase()) return american.toUpperCase();
  if (isUppercase(asWritten[0]) && asWritten.slice(1) === asWritten.slice(1).toLowerCase()) {
    return american[0].toUpperCase() + american.slice(1);
  }
  return null;
}

/** Whether `text.slice(start, end)` is a whole word or one part of an identifier. */
function standsAsAWordOrIdentifierPart(text, start, end) {
  const word = text.slice(start, end);
  const before = text[start - 1];
  const after = text[end];
  if (word === word.toUpperCase()) return !isUppercase(before) && !isUppercase(after);
  const startsAPart = !isLetter(before) || (isUppercase(word[0]) && isLowercase(before));
  return startsAPart && !isLowercase(after);
}

/** Every British spelling in one line of text, as `{ asWritten, american }`, in order. */
export function britishSpellingsIn(text) {
  if (MARKS_OF_A_PINS_FORMER_NAMES.some((mark) => text.includes(mark))) return [];
  const spansOthersOwn = NAMES_OTHERS_OWN.flatMap((name) => {
    const spans = [];
    for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) spans.push([at, at + name.length]);
    return spans;
  });
  const found = [];
  let coveredUntil = 0;
  for (const match of text.matchAll(BRITISH_SPELLING_PATTERN)) {
    const start = match.index;
    if (start < coveredUntil) continue;
    const asWritten = match[1];
    const end = start + asWritten.length;
    const spelling = SPELLING_BY_BRITISH.get(asWritten.toLowerCase());
    const american = americanInTheCaseWritten(asWritten, spelling.american);
    if (american === null) continue;
    if (spelling.onlyAsAWord && !standsAsAWordOrIdentifierPart(text, start, end)) continue;
    if (spansOthersOwn.some(([ownedStart, ownedEnd]) => ownedStart <= start && end <= ownedEnd)) continue;
    found.push({ asWritten, american });
    coveredUntil = end;
  }
  return found;
}

/** Whether the file at `repositoryPath` is read: every file but third-party text and the lists. */
export function isReadByThisCheck(repositoryPath) {
  const fileName = path.posix.basename(repositoryPath);
  return !(
    repositoryPath.split("/").includes("node_modules") ||
    repositoryPath === ALLOWED_SPELLINGS_FILE ||
    repositoryPath === "apps/tato-app/scripts/check_american_spelling.mjs" ||
    repositoryPath === "apps/tato-app/scripts/tests/american_spelling_check_refuses_british_spellings.test.ts" ||
    fileName === "CHANGELOG.md" ||
    fileName === "package-lock.json" ||
    fileName.endsWith(".lock") ||
    /^(LICEN[CS]E|THIRD-PARTY-NOTICES)/.test(fileName)
  );
}

/** The `<path> <spelling>` pairs each file may keep, lowercased. */
export function allowedSpellingsOf(text) {
  const allowed = new Set();
  text.split("\n").forEach((rawLine, lineIndex) => {
    const line = rawLine.split("#")[0].trim();
    if (line === "") return;
    const fields = line.split(/\s+/);
    if (fields.length !== 2) throw new Error(`${ALLOWED_SPELLINGS_FILE}:${lineIndex + 1}: \`${line}\` is not \`<path> <spelling>\``);
    allowed.add(`${fields[0]} ${fields[1].toLowerCase()}`);
  });
  return allowed;
}

function main() {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const allowed = allowedSpellingsOf(readFileSync(path.join(repositoryRoot, ALLOWED_SPELLINGS_FILE), "utf8"));
  const repositoryPaths = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: repositoryRoot, encoding: "utf8" })
    .split("\0")
    .filter((repositoryPath) => repositoryPath !== "");
  const failures = [];
  let filesScanned = 0;
  const report = (repositoryPath, place, text) => {
    for (const { asWritten, american } of britishSpellingsIn(text)) {
      if (!allowed.has(`${repositoryPath} ${asWritten.toLowerCase()}`)) {
        failures.push(`${place}: \`${asWritten}\` is British spelling; write \`${american}\``);
      }
    }
  };
  for (const repositoryPath of repositoryPaths) {
    if (!isReadByThisCheck(repositoryPath)) continue;
    report(repositoryPath, `${repositoryPath} (its path)`, repositoryPath);
    let text;
    try {
      const bytes = readFileSync(path.join(repositoryRoot, repositoryPath));
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      continue; // not UTF-8, or gone from the worktree since git listed it
    }
    filesScanned += 1;
    text.split("\n").forEach((line, lineIndex) => report(repositoryPath, `${repositoryPath}:${lineIndex + 1}`, line));
  }
  if (filesScanned === 0) {
    console.error("check_american_spelling scanned no file; the repository root moved out from under it");
    process.exit(1);
  }
  if (failures.length > 0) {
    console.error(
      `${failures.length} British spelling(s); the app is written in American English. A name someone else owns goes in ${ALLOWED_SPELLINGS_FILE}:\n${failures.join("\n")}`,
    );
    process.exit(1);
  }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
