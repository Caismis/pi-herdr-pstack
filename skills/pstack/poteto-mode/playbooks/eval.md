### Eval

**You own the experiment design. Plan, blind, run, synthesize.** Scale the design to the change: skip full evals for mechanical fixes, and use only the controls that can change the merge decision.

**Non-negotiables for blinding:**

- No "eval", "test", "judge", "experiment", "rubric", "score", "compare", "benchmark", "candidate", or "arena" in any directory, file, or prompt the candidate sees.
- The candidate prompt looks like an organic user request. State the goal, not the meta.
- No chain-eliciting cues. Don't ask the candidate to list which skills, principles, or files they applied. Ask for design notes generally and grade chain-following from code shape, not self-report.
- Sanitize directory, slug and child names. Use project-shaped names a user might pick. A child's `name` and `worktree` branch are visible to it.
- Don't tell the candidate other candidates exist.
- The judge can know it's judging but sees outputs by sanitized label only, never by model name.
- Comparing two variants: one judge scores both sets in a single pass on one scale, blind to which set each output came from. For pairwise judging, swap A/B order across two passes (count order flips as ties) to cancel position bias, and check whether winners are simply longer (verbosity bias).

**Steps:**

1. **Frame and preregister.** Freeze the variants, tasks, grading checks, exclusion rule, and promote threshold before running. Pair the variant against an unmodified control arm on identical `(task, model)` cells. Add a negative-control task when the edit could over-trigger or bloat unrelated work. For multi-part edits, run an ablation (minimal subset or leave-one-out) so dead clauses do not ride along. Define deterministic behavioral checks first; write a 3-6 criterion rubric only for subjective dimensions a judge must score, and hold both back from candidates.
2. **Set up sanitized environments.** Per-candidate working dir with the variant in place. Plant any context an organic task would have: a project skeleton, the skills the candidate would naturally read.
3. **Author organic prompts.** Use what a user would type. No leakage of what's being measured. Pilot baseline once to rule out ceiling or floor effects before scaling up.
4. **Launch N candidates** on different models per the **arena** skill's Phase B. Launch them per `references/fan-out.md`: N independent bare children in one turn, each a diversity seat on an exact `provider/model-id` from a distinct family, each with its own sanitized `cwd`, the Implementer prompt from `references/delegation.md` as `systemPrompt` with `fork: false`, and the same organic prompt as `task` for each `(task, model)` cell. Run `k >= 2` independent trials per cell when stochastic variance could flip the verdict (report spread or `pass^k`, and call gaps inside noise inconclusive).
5. **Grade deterministically first, then launch one blinded judge** on a different model family per the **arena** skill's Phase C (skip the judge when deterministic checks decide the outcome). Launch one bare child with the Reviewer prompt from `references/delegation.md` on an exact model from a family no candidate used. Judge sees outputs by sanitized label and the subjective rubric only, never a model name. With too few families, follow the fallback in `references/fan-out.md` and report the blinding gate incomplete.
6. **Verify manipulation adherence and zero contamination from transcripts, not self-report.** Read each candidate's session file from the `Session:` path in its delivered result. For the parent session, use `$PI_SESSION_FILE`. For earlier sessions, follow the per-cwd session directory rule in `playbooks/session-pickup.md`, and never read another project's sessions. Confirm treatment opened the variant and control never read sibling variants, git history, or other runs. Grade chain-following from the files really read plus output shape, never self-report. When dropouts or non-adherence occur, report intention-to-treat totals over all assigned runs before any per-protocol slice.
7. **Read every candidate output yourself** end to end. Compare to the judge's verdict. Disagreement means a model is biased or the rubric is ambiguous. When output quality is human-read prose or judgment, include blinded baseline-vs-variant pairs so the operator can judge quality directly. Synthesize.

**Reply:** variant under test, checks and rubric, per-candidate notes, judge's verdict (if run), blinded pairs (when prose or judgment matters), your synthesis, and a recommendation for whether to promote, trim, or reject the variant.
