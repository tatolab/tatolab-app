# CLAUDE.md

## Licensing

`LICENSE` covers every file in the repository, so a source file carries no license header.

---

Tatolab.app is the desktop app for the Tatolab runtime (`tatolabd`). It is a **consumer** of the
runtime: it reads the runtime's local API and runs the runtime it carries as its own child
process, the way an editor runs a language server, and it never grows runtime behavior of its own. ONE system per concern — extend the existing one, never build
a parallel one. Search first.

Write American English everywhere, window text and names included: `color`, not the British
spelling. `npm run lint` fails on a British spelling; a name someone else owns goes in
`british_spelling_exceptions.txt`.

## How work happens

- **Every ask to work on something goes through `dev-plugin:ship`**: an issue, a project by id, name or description, or a request in plain words. It runs to merged on its own; use `dev-plugin:ship-for-review` only when the owner says they will verify and merge it, or the issue or project says so.
- **Work is tracked in Linear**: team Tatolab, issues `TAT-n`, this repository's titled
  `studio:`. Never write a GitHub issue; GitHub Issues is only for outside reports.
- Skills, agents, the repository rules and hooks come from `dev-plugin` in
  [tatolab/tato-plugins-official](https://github.com/tatolab/tato-plugins-official), which
  `.claude/settings.json` enables; change them there, never in this repository.
- Never write documentation, plans or ADRs, and never create Linear projects or milestones; planning happens in Linear, in separate sessions.
- Code is the only source of truth.
