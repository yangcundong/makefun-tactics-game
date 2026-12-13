// Mouse and keyboard plumbing. Coordinates are converted into the game's
// fixed 1280x720 space so clicks line up at any window size; the game logic
// in main.js decides what a click or key means in the current mode.

export function attachInput(canvas, handlers) {
  function toGameCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (1280 / rect.width),
      y: (event.clientY - rect.top) * (720 / rect.height),
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    const p = toGameCoords(event);
    handlers.onMove(p.x, p.y);
  });
  canvas.addEventListener('click', (event) => {
    const p = toGameCoords(event);
    handlers.onClick(p.x, p.y);
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onCancel();
  });
  window.addEventListener('keydown', (event) => {
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
    if (keys.includes(event.key)) event.preventDefault();
    handlers.onKey(event.key);
  });
}
