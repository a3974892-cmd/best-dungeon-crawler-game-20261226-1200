// Keyboard and mouse input controller mapped to logical 1280x720 canvas space

export class InputController {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.keys = new Set();
    this.mouseX = 640;
    this.mouseY = 360;
    this.mouseDown = false;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleMouseDown = this.handleMouseDown.bind(this);
    this.handleMouseUp = this.handleMouseUp.bind(this);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    canvas.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toCanvasCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 640, y: 360 };
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 720,
    };
  }

  handleMouseMove(e) {
    const pt = this.toCanvasCoords(e.clientX, e.clientY);
    this.mouseX = pt.x;
    this.mouseY = pt.y;
  }

  handleMouseDown(e) {
    const pt = this.toCanvasCoords(e.clientX, e.clientY);
    this.mouseX = pt.x;
    this.mouseY = pt.y;
    if (e.button === 0) {
      this.mouseDown = true;
      this.callbacks.onPointerDown?.(pt.x, pt.y);
    } else if (e.button === 2) {
      this.callbacks.onDash?.();
    }
  }

  handleMouseUp(e) {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  }

  handleKeyDown(e) {
    const code = e.code;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    const firstPress = !this.keys.has(code);
    this.keys.add(code);
    if (firstPress) {
      this.callbacks.onActionKey?.(code);
    }
  }

  handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  getMoveAxes() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  isAttackHeld() {
    return this.mouseDown || this.keys.has('Space');
  }
}
