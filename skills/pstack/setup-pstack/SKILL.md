---
name: setup-pstack
description: Configure which models pstack's delegates use per task category and at what reasoning budget. Detects your authenticated models and writes the shared pi-herdr-agents task preferences, models and thinking, after you approve the change in the host's dialog. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

Write pi-herdr-agents' task preferences, `models.tasks` and `models.tasksThinking`, which set the models and the thinking level for each task category pstack's delegates launch with.

Pstack keeps no model configuration of its own. poteto-mode launches every ordinary delegate with a `task:<category>` model, and pi-herdr-agents resolves it from these shared preferences. A change affects every pi-herdr-agents workflow and role pack that uses the categories, not only pstack. The categories are `coding`, `review`, `recon`, `qa`, `architecture` and `docs`. An explicit `model` in the `subagent` call wins, whether it is an exact `provider/model-id` or a `task:<category>` selector that expands to these preferences. Only a call without `model` falls back to role, per-agent and default models, then the parent's model. Likewise an explicit `thinking` overrides a category's thinking.

Run this skill through `/setup-pstack [request]`. The command appends a setup brief that starts with "/setup-pstack started the setup flow." and makes the host writer `subagents_write_task_models` callable. Reached any other way, such as `/skill:setup-pstack`, there is no fresh command-generated brief, so the config revision, current choices and authenticated models are unknown: explain these steps, ask the user to run `/setup-pstack`, and do not call the writer even if it is loaded. Never edit the pi-herdr-agents config with the write, edit or bash tools. Paths here are relative to this skill directory.

## Steps

### 1. Detect available models

The brief's "Authenticated models" list is the dependable source: every exact `provider/model-id` with configured authentication in this session, with the thinking levels it supports. Each model is a JSON string, as in "Current choices", and the ID is that string's value. An ID shown with escapes such as `\n` or `\u200b` holds control or invisible characters: point it out and do not offer it. Never write a model you have not confirmed is in that list, and never write a remembered or guessed ID. If the list is `(none)`, ask the user to authenticate a provider and run `/setup-pstack` again. There are no model aliases: a category holds exact models only.

### 2. Load current state

The brief's "Current choices" are the saved choices: for each category, its ordered model list and its thinking level, where `null` means not set. There are no skill defaults, so an unset category needs a choice. A saved model that is not in the authenticated list cannot be written back. Drop it.

For any saved `max`, including one from the retired `unlimited` budget, propose `xhigh` and name each affected category. Do not write the change without approval.

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Use a supported budget named in the brief. For `unlimited` or `max`, explain the `xhigh` cap. If there is no supported choice, offer these three labels in a numbered list and wait for the answer. When every category has the same saved thinking and it is one of the three targets, name that budget as the current one; otherwise say the saved thinking is mixed or not set.

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) Apply it.** Build the working table from the current choices. The budget changes thinking only, never models: `large`, `medium` and `small` set every category's thinking to `xhigh`, `high` or `medium`. Use the levels in the brief to show what the host will run for each candidate: the target if supported, otherwise the nearest supported level above it, otherwise the highest one below. A non-reasoning model runs at `off`. If the effective level is `max`, offer a lower target or another model. Check every fallback before proposing the write.

**(c) Show the categories and confirm.** Show every category with its models in order, each with its effective thinking, and the seats it serves from the table below. Mark a category with no authenticated model, or one whose candidate would launch above `xhigh`, as needing a choice, and list each model step 2 dropped. Ask whether to accept as-is or change specific categories, offering the authenticated models and the thinking levels at `xhigh` or below. If the user asks for `max`, say no category runs above `xhigh` and offer `xhigh` instead. A category's list is ordered candidates: the first launches, and later ones are fallbacks when a launch fails. It is not a panel, and its length sets no fan-out count. Every category saved now stays in the proposal, changed or not. Removing one is an explicit user choice: do it only when the user asks to remove that category, and tell them the host's dialog will show it as removed. A saved category whose models step 2 dropped needs a new model or that explicit choice. Favor capability for `coding`, `review` and `architecture`, and efficiency for `recon` and `qa`.

| Seat | Category |
| --- | --- |
| explorers and investigators | `recon` |
| code candidates and writers | `coding` |
| design runners and judgment or prose synthesis (the how explainer, the why synthesizer, and reflect's judgment, divergent and synthesizer lenses) | `architecture` |
| reviewers and judges | `review` |
| verifiers and measurements | `qa` |
| documentation workers | `docs` |
| swarm workers | `qa` to verify or measure, `recon` to explore, `coding` to write |
| diversity seats (arena and architect runners, interrogate adversaries, a cross-judge, the show-me-your-work trail reviewer, and reflect's tooling lens) | none: each gets one exact model per family from the live catalog at launch, per `../poteto-mode/references/fan-out.md` section 3 |

### 4. Validate

Every model written must be in the brief's authenticated list, every category written needs at least one model, and every thinking level is one of `off`, `minimal`, `low`, `medium`, `high` or `xhigh`; nothing above `xhigh` is written. If a chosen model is not available, or a category's candidate would launch above `xhigh`, stop and ask again for a different model or budget.

### 5. Write the preferences

Call `subagents_write_task_models` once with:

- `tasks`: every category "Current choices" lists with models, changed or not, and each category the user added, each with its complete ordered list. The writer replaces the whole task map, so a category left out is deleted. Leave one out only when the user chose to remove it in step 3c.
- `tasksThinking`: the thinking for every category in `tasks`, unchanged ones included.
- `tasksMeta`: the brief's "tasksMeta for this write", exactly.
- `basis`: `{"kind":"registry-only"}`.
- `expectedConfigRevision`: the brief's value, exactly.

The writer replaces the task models and their thinking in one atomic write, so re-runs stay idempotent. The host shows the user the exact change and asks for approval. Nothing is saved unless the user chooses to save. If the call fails, say what the host said and do not call it again with the same arguments:

- Declined, cancelled or timed out: nothing was written. Ask whether they want to change something.
- `Stale task model config revision`: the file changed after the brief was read. Ask the user to run `/setup-pstack` again.
- Any other error: repeat it. It says whether the file is unchanged, holds the approved preferences, or needs inspection.

### 6. Confirm

Tell the user, from the tool result's saved `tasks` and `tasksThinking`, what was saved, that it applies after `/reload` or in a new session, and that it is shared by every pi-herdr-agents workflow. Re-running `/setup-pstack` updates it.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /skill:create-verification-skill." On yes, read `../create-verification-skill/SKILL.md` and follow it. On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill under `.pi/skills/` that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /skill:create-formal-verification-skill." On yes, read `../create-formal-verification-skill/SKILL.md` and follow it. On no, move on without pushing.
