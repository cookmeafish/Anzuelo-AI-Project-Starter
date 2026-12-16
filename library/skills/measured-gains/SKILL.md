---
name: measured-gains
description: Keeps a change made to be faster, cheaper or smaller only on a measured result - the same measurement before and after, in the user's real setup, with both figures in the answer - and changes a default (a model, a setting, a tool) only on a measured better result. Use when tuning speed, size, cost or a model choice, or before saying something is faster, smaller or saves tokens or time. Gain - no unproven speed-up is kept or claimed. Cost - one measurement before and one after each such change, and the end check names a gain claimed without both figures (off until you turn it on; tuned on a sample of real answers, 0 false alarms there, though tightened on that same sample).
triggers: make it faster, speed up, speed it up, too slow, slow down, reduce tokens, save tokens, cut the cost, cheaper model, smaller build, smaller bundle, smaller image, use less memory, switch the model, change the default model, benchmark, measure the speed
---
# Measured gains: keep a speed-up only on a measured result

A change made to be faster, cheaper or smaller can make things worse in ways that only show in the user's real setup:
a warm cache that hides a slow first run, a smaller model that misses what the larger one caught, a saving on one
machine that costs time on theirs. So a gain is kept, and claimed, only on a measurement.

Say at the start: "Measuring before and after (measured-gains skill)."

## Steps
1. **Name the measure before changing anything:** what is measured (time of a command, tokens per turn, file size,
   cost per run, errors caught), where (the user's real setup: their machine, data, language and provider, not the
   developer's defaults) and how often (at least 3 runs for timings; report the fastest or the median, and say which).
2. **Measure before.** Run it on the current version and keep the figures and the exact command.
3. **Make one change,** then **measure after** the same way, on the same data, in the same conditions. A busy machine
   (another heavy program running) makes a timing unreliable: measure again when it is quiet, or say so.
4. **Keep it only if it helped and nothing got worse.** Check what the change could cost: correctness (the tests),
   quality of the output (for a model: the same sample judged as the user would judge it), and the other measures.
   No better result, or something worse: put it back and say so.
5. **A default changes only on a measured better result:** a model, a setting or a tool becomes the default only
   after the same comparison shows it is better for the user's real work, not because it is newer or cheaper.
6. **Say it with both figures:** "Startup went from 410 ms to 260 ms (fastest of 5 runs, same machine)". A figure
   another session or a report measured counts when the answer says where it came from.

## Done when
- [ ] The measure, the setup and the run count were named before the change.
- [ ] Before and after were measured the same way, in the user's real setup (hook: gain-measured) (answer: before and after figures).
- [ ] The change was kept only if it helped and the tests and output quality held; otherwise it was put back.
- [ ] A default changed only on a measured better result.
- [ ] The answer gives both figures and how they were measured.

## Pitfalls
- One run, or the after run on a warm cache and the before run cold.
- A gain measured on the developer's machine or sample data, claimed for the user's.
- "About N times faster" from memory or from another tool's docs, with no run this turn.
- A cheaper model kept because it is cheaper, with its misses never counted.
