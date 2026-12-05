const CONTROL_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  jump: ' '
} as const;

/** Adds optional on-screen movement controls to the existing keyboard-driven demo. */
export function installTouchControls(root: ParentNode = document): () => void {
  const supportsTouch =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;

  if (!supportsTouch) return () => undefined;

  const canvas = root.querySelector<HTMLCanvasElement>('.game-canvas');
  if (!canvas?.parentElement) return () => undefined;

  const host = canvas.parentElement;
  const previousPosition = host.style.position;
  if (!previousPosition) host.style.position = 'relative';

  const style = document.createElement('style');
  style.dataset.pqTouchControls = 'true';
  style.textContent = `
    .pq-touch-controls {
      position: absolute;
      z-index: 4;
      right: 18px;
      bottom: 24px;
      left: 18px;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      pointer-events: none;
      user-select: none;
      -webkit-user-select: none;
    }
    .pq-touch-controls__movement {
      display: flex;
      gap: 10px;
    }
    .pq-touch-controls button {
      display: grid;
      width: clamp(54px, 13vw, 72px);
      height: clamp(54px, 13vw, 72px);
      place-items: center;
      padding: 0;
      border: 1px solid rgba(255, 255, 255, .55);
      border-radius: 50%;
      background: rgba(5, 20, 34, .74);
      color: #f4f7fb;
      font: 900 1.45rem/1 system-ui, sans-serif;
      box-shadow: 0 4px 18px rgba(0, 0, 0, .3), inset 0 1px rgba(255,255,255,.2);
      touch-action: none;
      pointer-events: auto;
    }
    .pq-touch-controls button[data-control="jump"] {
      width: clamp(66px, 16vw, 88px);
      height: clamp(66px, 16vw, 88px);
      border-color: rgba(245, 202, 104, .8);
      background: rgba(143, 101, 28, .82);
      color: #fff3cc;
      font-size: .85rem;
      letter-spacing: .06em;
      text-transform: uppercase;
    }
    .pq-touch-controls button[aria-pressed="true"] {
      transform: scale(.94);
      filter: brightness(1.3);
    }
    @media (max-width: 760px) {
      .pq-touch-controls { right: 12px; bottom: 14px; left: 12px; }
    }
  `;

  const controls = document.createElement('div');
  controls.className = 'pq-touch-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Marble touch controls');

  const movement = document.createElement('div');
  movement.className = 'pq-touch-controls__movement';
  controls.append(movement);

  const pressed = new Set<keyof typeof CONTROL_KEYS>();
  const release = (name: keyof typeof CONTROL_KEYS) => {
    if (!pressed.delete(name)) return;
    window.dispatchEvent(new KeyboardEvent('keyup', { key: CONTROL_KEYS[name], bubbles: true }));
    const button = controls.querySelector<HTMLButtonElement>(`[data-control="${name}"]`);
    button?.setAttribute('aria-pressed', 'false');
  };

  const addButton = (name: keyof typeof CONTROL_KEYS, label: string, text: string, parent: HTMLElement) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.control = name;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', 'false');
    button.textContent = text;

    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (pressed.has(name)) return;
      pressed.add(name);
      button.setAttribute('aria-pressed', 'true');
      button.setPointerCapture(event.pointerId);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: CONTROL_KEYS[name], bubbles: true }));
    });
    const stopPress = (event: PointerEvent) => {
      event.preventDefault();
      release(name);
    };
    button.addEventListener('pointerup', stopPress);
    button.addEventListener('pointercancel', stopPress);
    button.addEventListener('lostpointercapture', () => release(name));
    parent.append(button);
  };

  addButton('left', 'Roll left', '‹', movement);
  addButton('right', 'Roll right', '›', movement);
  addButton('jump', 'Jump', 'Jump', controls);
  host.append(controls);
  document.head.append(style);

  const releaseAll = () => {
    for (const name of [...pressed]) release(name);
  };
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', releaseAll);

  return () => {
    releaseAll();
    window.removeEventListener('blur', releaseAll);
    document.removeEventListener('visibilitychange', releaseAll);
    controls.remove();
    style.remove();
    if (!previousPosition) host.style.position = '';
  };
}
