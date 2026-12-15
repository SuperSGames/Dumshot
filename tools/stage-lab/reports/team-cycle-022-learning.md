# Cycle 022 — autonomous adaptive repair loop
- Production validation continues from the 506-stage archive, without per-stage LLM calls. A foreground supervisor waits for the current wave's lock, then dispatches 72-job waves until the explicit time/round budget, checkpointing each stage. It does not claim background survival past the execution session. No game deployment.
- The lab now automatically changes repair-policy priorities based on measured results by failure family, boss/regular type and pattern. It chooses witness-targeted repair, entrance relocation, corridor repair, clearance/pressure/relief tuning, regeneration, or a previously passing same-pattern tuning profile. Exact candidate repeats are rejected; repeated failed methods are de-prioritized; a partial improvement cannot count as a full pass. Earlier passing results remain untouched. Learning history is embedded in stage records and summary stats reconstructed on resume.
- Worker waves persist status and learning every 12 results, keep a bounded history, and handle a transient wave error with bounded retry. New job selection is independent of the language model; raw source/acceptance rules and economy are not self-edited.
- Actual ongoing main run observed 121 distinct stages screened, 10 development combat passes, zero real growth/strict/curve certificates. An independent adaptive repair pilot was started on 12 of the previous failed stages. At the first 10 completed adaptive trials, no additional pass; this validates the loop, not a claimed repair-quality breakthrough.
- Unit regressions: measured success ordering, per-stage exact duplicate rejection, progress not proof, immutable inputs; existing archive/queue regression. Continue improving generation bottlenecks independently of LLM intervention.
- Run foreground:
```sh
node tools/stage-lab/mass-supervisor.cjs /path/to/restored-batch 30 7 72
```
30 = minutes, 7 workers, 72 jobs/wave; dispatch deadline is soft for in-flight combat. Existing RUN.lock is respected. No unattended scheduling or background survival promise.
