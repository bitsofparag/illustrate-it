import { problem } from "../result.mjs";

/** @import { Problem } from '../result.mjs' */
/** @import { StateMachine } from './validate.mjs' */

/**
 * @param {StateMachine} machine
 * @returns {Set<string>} the ids of the states that a transition path from the start state reaches.
 */
function findReachable(machine) {
  const reached = new Set([machine.start]);
  const pending = [machine.start];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    for (const transition of machine.transitions) {
      if (transition.from !== id || reached.has(transition.to)) continue;
      reached.add(transition.to);
      pending.push(transition.to);
    }
  }
  return reached;
}

/**
 * Returns one warning per state that no path reaches, and one per state that no transition leaves.
 * @param {StateMachine} machine
 * @returns {Problem[]}
 */
export function findStateWarnings(machine) {
  const reached = findReachable(machine);
  const left = new Set(
    machine.transitions
      .filter((transition) => transition.from !== transition.to)
      .map((transition) => transition.from),
  );
  return machine.states.flatMap((state, index) => {
    const path = `$.states[${index}]`;
    /** @type {Problem[]} */
    const warnings = [];
    if (!reached.has(state.id)) {
      const message = `No transition path leads from the start state to "${state.id}".`;
      warnings.push(problem("state/unreachable", path, message));
    }
    if (!state.final && !left.has(state.id)) {
      const message = `No transition leaves "${state.id}". Add a transition or set its kind to "final".`;
      warnings.push(problem("state/dead-end", path, message));
    }
    return warnings;
  });
}
