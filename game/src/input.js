// input.js — keyboard and mouse for the derby. Movement is WASD/arrows,
// J pass (or tackle), K through ball (or slide), hold L to shoot,
// Space switches player, Shift sprints. Mouse aims, clicks pass or run.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: [],
    mouseX: 640, mouseY: 380, mouseDown: false,
    clicks: [],
    axisX: 0, axisY: 0, sprint: false, diveDir: 0,
  };

  const GAME_KEYS = new Set([
    'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ',
    'w', 'a', 's', 'd', 'j', 'k', 'l', 'z', 'x', 'c', 'q',
    'shift', 'p', 'm', 'r', 'escape', 'enter',
  ]);

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (GAME_KEYS.has(key)) event.preventDefault();
    if (!event.repeat) input.pressed.push(key);
    input.keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => input.keys.clear());

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    const pos = toCanvas(event);
    input.mouseX = pos.x; input.mouseY = pos.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const pos = toCanvas(event);
    input.mouseX = pos.x; input.mouseY = pos.y;
    input.mouseDown = true;
    input.clicks.push({ x: pos.x, y: pos.y, button: event.button });
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  input.poll = () => {
    const k = input.keys;
    input.axisX = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    input.axisY = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    input.sprint = k.has('shift');
    input.diveDir = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const pressed = input.pressed.splice(0);
    const clicks = input.clicks.splice(0);
    return { pressed, clicks };
  };
  input.aimAngleFrom = (x, y) => Math.atan2(input.mouseY - y, input.mouseX - x);
  input.shootHeld = () => input.keys.has('l') || input.keys.has('c');
  return input;
}
