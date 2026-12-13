// The island's clock. Pages in the background (the launcher in the tray, behind the game) get their timers slowed
// down to once a second or even once a minute; a worker's timers are not, so the island keeps its pace there while the
// rest of the launcher rests.
self.onmessage = (event: MessageEvent<{ id: number; ms: number }>) => {
  const { id, ms } = event.data;
  setTimeout(() => self.postMessage(id), ms);
};
