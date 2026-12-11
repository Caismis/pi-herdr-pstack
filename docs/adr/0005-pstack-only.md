---
status: accepted
---

# The pack ships pstack only

From 1.0.0 the pack also shipped skills adapted from Matt Pocock's `mattpocock/skills` in `skills/mattpocock/`, and `skills/merged/` combined `tdd`, `teach`, `prototype` and `poteto-help` with Matt's skills of the same name (ADR-0003). The maintainer decided the pack should ship only Cursor pstack. Every Matt Pocock skill is removed, along with the merged folder and every pstack edit that routed to a Matt skill. `tdd`, `teach` and `poteto-help` return to `skills/pstack/` as their pstack versions with the Pi adaptations. The Prototype playbook gets its own steps back.

The pack now has one synced upstream, `cursor/plugins` at `pstack/skills`. Its pi-mimir provenance stays frozen at its pin (ADR-0004).

## Consequences

- `docs/skill-inventory.json`, `test/fixtures/skill-provenance/` and `test/fixtures/upstream-scope.json` have no `mattpocock` source and no `merged` block. The drift and scope scripts still accept several upstreams, but only `cursor` has a record.
- The Matt Pocock skills stop shipping: `setup-repo`, the spec, ticket and triage flow (`to-spec`, `to-tickets`, `triage`, `wayfinder`, `implement`, `implement-spec`), the gap skills (`research`, `handoff`, `to-questionnaire`, `wizard`, `codebase-design`, `improve-codebase-architecture`, `pr`), and `code-review`, `diagnosing-bugs`, `retro` and `writing-for-agents`. `teach` no longer has a workspace mode, `tdd` no longer has Matt's seams and red-green reference, and `setup-pstack` is again the only skill Pi lists for the model.
- This repository's own `docs/agents/*.md` and its `## Agent skills` section in `AGENTS.md` stay as repository docs. No shipped skill reads them now.
- The history of the Matt Pocock port (issues #32 to #37) is in git and in `CHANGELOG.md`.
