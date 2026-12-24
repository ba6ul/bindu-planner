export function remainingSeconds(state, now) {
  return state.deadline === null ? state.remaining : Math.max(0, Math.ceil((state.deadline - now) / 1000));
}
// `every` is how many focus sessions come before a long break.
export function nextMode(mode, completedSessions, every = 4) {
  return mode === 'focus' ? (completedSessions > 0 && completedSessions % every === 0 ? 'long' : 'short') : 'focus';
}
// Sessions done in the current set. The set stays full during the long break it earned, then starts again.
export function sessionsDone(mode, completedSessions, every = 4) {
  const done = completedSessions % every;
  return mode === 'long' && completedSessions > 0 && done === 0 ? every : done;
}
