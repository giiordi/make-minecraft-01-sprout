// Keyboard and mouse, kept deliberately dumb: it records what is held and what
// was pressed this frame, and the game decides what any of it means.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.queued = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.clicks = { left: 0, right: 0 };
    this.locked = false;
    this.onLockChange = null;
    this.onFirstGesture = null;
    this.gestureDone = false;

    canvas.addEventListener('mousedown', (e) => {
      if (!this.gestureDone) {
        this.gestureDone = true;
        this.onFirstGesture?.();
      }
      if (!this.locked) return;
      if (e.button === 0) this.clicks.left++;
      if (e.button === 2) this.clicks.right++;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('click', () => {
      if (!this.locked) this.requestLock();
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.held.clear();
      this.onLockChange?.(this.locked);
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.queued.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  requestLock() {
    if (this.canvas.requestPointerLock) this.canvas.requestPointerLock();
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  down(code) {
    return this.held.has(code);
  }

  /** True once per physical press. */
  pressed(code) {
    if (!this.queued.has(code)) return false;
    this.queued.delete(code);
    return true;
  }

  takeLook() {
    const look = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return look;
  }

  takeClicks() {
    const c = { left: this.clicks.left, right: this.clicks.right };
    this.clicks.left = 0;
    this.clicks.right = 0;
    return c;
  }

  endFrame() {
    this.queued.clear();
  }
}
