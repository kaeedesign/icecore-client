// While Minecraft runs, every launcher process (window, graphics, clip recorder, AI) asks Windows for a lower priority,
// so when the processor is busy the game always goes first and the launcher waits. It is set again every half
// minute, because windows that open later (the clip recorder) start at normal priority.
import { app } from 'electron';
import { constants, setPriority } from 'node:os';

let timer: ReturnType<typeof setInterval> | undefined;

function setAll(priority: number) {
  for (const metric of app.getAppMetrics()) {
    try { setPriority(metric.pid, priority); } catch { /* A process that just closed. */ }
  }
}

export function launcherYields(playing: boolean) {
  clearInterval(timer);
  timer = undefined;
  if (playing) {
    setAll(constants.priority.PRIORITY_BELOW_NORMAL);
    timer = setInterval(() => setAll(constants.priority.PRIORITY_BELOW_NORMAL), 30_000);
  } else {
    setAll(constants.priority.PRIORITY_NORMAL);
  }
}
