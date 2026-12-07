// Keyboard and mouse input controller for Karang Senja FC.
// Supports WASD/Arrows movement, Shift sprint, Space/J pass, K/hold-Space shot,
// Q player switch, plus mouse click-to-move / click-teammate-to-pass / hold-to-shoot.

import { CANVAS, MATCH } from './config.js';

export function createInput(canvas, onUserGesture) {
  const keys = new Set();
  const pointer = {
    x: CANVAS.width / 2,
    y: CANVAS.height / 2,
    down: false,
    downTime: 0,
    moveTarget: null,
    clickTarget: null,
    shootRelease: null,
  };

  let spaceDown = false;
  let spaceHold = 0;
  let shootKeyDown = false;
  let shootKeyHold = 0;
  let pendingPass = false;
  let pendingSwitch = false;
  let pendingStart = false;
  let pendingShotPower = 0;
  let pendingShotDir = null;

  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { x: CANVAS.width / 2, y: CANVAS.height / 2 };
    }
    const scale = Math.min(rect.width / CANVAS.width, rect.height / CANVAS.height);
    const drawW = CANVAS.width * scale;
    const drawH = CANVAS.height * scale;
    const offsetX = rect.left + (rect.width - drawW) / 2;
    const offsetY = rect.top + (rect.height - drawH) / 2;
    return {
      x: Math.max(0, Math.min(CANVAS.width, (clientX - offsetX) / scale)),
      y: Math.max(0, Math.min(CANVAS.height, (clientY - offsetY) / scale)),
    };
  }

  function handleKeyDown(event) {
    if (onUserGesture) onUserGesture();
    const code = event.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      event.preventDefault();
    }
    if (code === 'Enter' || code === 'KeyR') {
      pendingStart = true;
    }
    if ((code === 'KeyQ' || code === 'Tab') && !keys.has(code)) {
      if (code === 'Tab') event.preventDefault();
      pendingSwitch = true;
    }
    if (code === 'KeyJ' && !keys.has(code)) {
      pendingPass = true;
    }
    if (code === 'Space' && !spaceDown) {
      spaceDown = true;
      spaceHold = 0;
    }
    if (code === 'KeyK' && !shootKeyDown) {
      shootKeyDown = true;
      shootKeyHold = 0;
    }
    keys.add(code);
    if (
      code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
      code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight'
    ) {
      pointer.moveTarget = null;
    }
  }

  function handleKeyUp(event) {
    const code = event.code;
    keys.delete(code);
    if (code === 'Space' && spaceDown) {
      if (spaceHold < MATCH.passHoldThreshold) {
        pendingPass = true;
      } else {
        const charge = Math.min(1, (spaceHold - MATCH.passHoldThreshold) / (MATCH.maxChargeSeconds - MATCH.passHoldThreshold));
        pendingShotPower = Math.max(0.28, charge);
        pendingShotDir = null;
      }
      spaceDown = false;
      spaceHold = 0;
    }
    if (code === 'KeyK' && shootKeyDown) {
      const charge = Math.min(1, shootKeyHold / MATCH.maxChargeSeconds);
      pendingShotPower = Math.max(0.32, charge);
      pendingShotDir = null;
      shootKeyDown = false;
      shootKeyHold = 0;
    }
  }

  function handlePointerDown(event) {
    if (onUserGesture) onUserGesture();
    const pos = toCanvasCoords(event.clientX, event.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.down = true;
    pointer.downTime = 0;
    pendingStart = true;
  }

  function handlePointerMove(event) {
    const pos = toCanvasCoords(event.clientX, event.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
  }

  function handlePointerUp(event) {
    if (!pointer.down) return;
    const pos = toCanvasCoords(event.clientX, event.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
    if (pointer.downTime >= MATCH.passHoldThreshold) {
      const charge = Math.min(1, (pointer.downTime - MATCH.passHoldThreshold) / (MATCH.maxChargeSeconds - MATCH.passHoldThreshold));
      pendingShotPower = Math.max(0.3, charge);
      pendingShotDir = { x: pos.x, y: pos.y };
    } else {
      pointer.clickTarget = { x: pos.x, y: pos.y };
      pointer.moveTarget = { x: pos.x, y: pos.y };
    }
    pointer.down = false;
    pointer.downTime = 0;
  }

  function handleBlur() {
    keys.clear();
    spaceDown = false;
    shootKeyDown = false;
    pointer.down = false;
    spaceHold = 0;
    shootKeyHold = 0;
    pointer.downTime = 0;
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleBlur);
  canvas.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);

  function sample(dt) {
    if (spaceDown) spaceHold += dt;
    if (shootKeyDown) shootKeyHold += dt;
    if (pointer.down) pointer.downTime += dt;

    let moveX = 0;
    let moveY = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 0) {
      moveX /= mag;
      moveY /= mag;
    }

    let chargeRatio = 0;
    if (shootKeyDown) {
      chargeRatio = Math.min(1, shootKeyHold / MATCH.maxChargeSeconds);
    } else if (spaceDown && spaceHold >= MATCH.passHoldThreshold) {
      chargeRatio = Math.min(1, (spaceHold - MATCH.passHoldThreshold) / (MATCH.maxChargeSeconds - MATCH.passHoldThreshold));
    } else if (pointer.down && pointer.downTime >= MATCH.passHoldThreshold) {
      chargeRatio = Math.min(1, (pointer.downTime - MATCH.passHoldThreshold) / (MATCH.maxChargeSeconds - MATCH.passHoldThreshold));
    }

    const command = {
      moveX,
      moveY,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      passPressed: pendingPass,
      switchPressed: pendingSwitch,
      startPressed: pendingStart,
      shotPower: pendingShotPower,
      shotTarget: pendingShotDir,
      chargeRatio,
      pointerX: pointer.x,
      pointerY: pointer.y,
      clickTarget: pointer.clickTarget,
      moveTarget: pointer.moveTarget,
    };

    pendingPass = false;
    pendingSwitch = false;
    pendingStart = false;
    pendingShotPower = 0;
    pendingShotDir = null;
    pointer.clickTarget = null;

    return command;
  }

  function clearMoveTarget() {
    pointer.moveTarget = null;
    pointer.clickTarget = null;
    pointer.down = false;
    pointer.downTime = 0;
    pendingPass = false;
    pendingShotPower = 0;
    pendingShotDir = null;
  }

  function destroy() {
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
    window.removeEventListener('blur', handleBlur);
    canvas.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
  }

  return {
    sample,
    clearMoveTarget,
    destroy,
  };
}
