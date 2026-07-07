(() => {
  "use strict";

  /* ============ SETUP ============ */
  const canvas   = document.getElementById("stage");
  const ctx      = canvas.getContext("2d");
  const screenEl = document.getElementById("screen");
  const powerKnob= document.getElementById("powerKnob");
  const powerLed = document.getElementById("powerLed");
  const glitchEl = document.getElementById("trackingGlitch");
  const modeLabel= document.getElementById("modeLabel");
  const buttons  = document.querySelectorAll(".action-btn");

  ctx.imageSmoothingEnabled = false;

  const GRID   = 32;                      // 32x32 pixel-art grid
  const BLOCK  = canvas.width / GRID;     // size of one "pixel"

  const PALETTE = {
    skin:  "#ffcf9c",
    cap:   "#ff5d5d",
    suit:  "#17c3b2",
    suit2: "#0e9c8f",
    pants: "#2b2530",
    shoe:  "#111014",
    eye:   "#171019",
    shadow:"rgba(0,0,0,.45)"
  };

  let mode = "walk";
  let poweredOn = true;
  let startTime = performance.now();

  /* draw one grid-cell rectangle */
  function px(col, row, wCols, hRows, color) {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(col * BLOCK),
      Math.round(row * BLOCK),
      Math.round(wCols * BLOCK),
      Math.round(hRows * BLOCK)
    );
  }

  /* ============ CHARACTER RENDER ============ */
  function drawCharacter(t) {
    const time = t / 1000; // seconds

    // shared idle bob
    let bodyBob   = Math.sin(time * 4) * 0.4;
    let originX   = 16;               // center column of the whole rig
    let facing    = 1;                // 1 = normal, -1 = flipped
    let squashY   = 1;
    let legLift   = { l: 0, r: 0 };    // vertical lift (in rows) per leg
    let armAngle  = { l: 0.15, r: -0.15 }; // resting arm swing (radians)
    let headTilt  = 0;
    let groundY   = 27;
    let shadowScale = 1;

    if (mode === "walk") {
      const period = 0.9;
      const stride = Math.sin(time / period * Math.PI * 2);
      const travel = 6.5; // how far character walks each direction
      const cyclePos = Math.sin(time * 0.7); // -1..1 ping-pong
      originX = 16 + cyclePos * travel;
      facing = Math.cos(time * 0.7) >= 0 ? 1 : -1;
      bodyBob = Math.abs(Math.sin(time * 6)) * 0.6;
      legLift.l = Math.max(0, stride) * 1.6;
      legLift.r = Math.max(0, -stride) * 1.6;
      armAngle.l = -stride * 0.5;
      armAngle.r = stride * 0.5;
    }

    if (mode === "jump") {
      const period = 1.1;
      const phase = (time % period) / period;
      // parabolic hop: 0 -> 1 -> 0
      const hop = 4 * phase * (1 - phase);
      bodyBob = -hop * 9;
      squashY = phase < 0.08 || phase > 0.92 ? 0.82 : 1 + hop * 0.08;
      legLift.l = 2.2; legLift.r = 2.2;
      armAngle.l = -1.9; armAngle.r = 1.9;
      shadowScale = 1 - hop * 0.7;
    }

    if (mode === "wave") {
      bodyBob = Math.sin(time * 3) * 0.5;
      armAngle.r = -2.1 + Math.sin(time * 6) * 0.35; // arm up, hand wagging
      armAngle.l = 0.15;
      headTilt = Math.sin(time * 6) * 0.05;
    }

    if (mode === "dance") {
      originX = 16 + Math.sin(time * 5) * 2.2;
      bodyBob = Math.sin(time * 5) * 1.2 - 1;
      headTilt = Math.sin(time * 5) * 0.18;
      armAngle.l = -1.6 + Math.sin(time * 5) * 1.1;
      armAngle.r =  1.6 - Math.sin(time * 5 + Math.PI) * 1.1;
      legLift.l = Math.max(0, Math.sin(time * 5)) * 2.4;
      legLift.r = Math.max(0, -Math.sin(time * 5)) * 2.4;
      facing = Math.sin(time * 2.5) >= 0 ? 1 : -1;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // ground shadow
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(
      originX * BLOCK, (groundY + 2.5) * BLOCK,
      7 * BLOCK * shadowScale, 1.4 * BLOCK * shadowScale,
      0, 0, Math.PI * 2
    );
    ctx.fill();

    ctx.save();
    ctx.translate(originX * BLOCK, (bodyBob + 0) * BLOCK);
    ctx.scale(facing, squashY);
    ctx.translate(-16 * BLOCK, 0);

    // ---- legs (drawn first, behind torso) ----
    px(13, 20 - legLift.l, 3, 7 + legLift.l, PALETTE.pants);
    px(16, 20 - legLift.r, 3, 7 + legLift.r, PALETTE.pants);
    px(13, 27 - legLift.l, 3, 2, PALETTE.shoe);
    px(16, 27 - legLift.r, 3, 2, PALETTE.shoe);

    // ---- back arm (left) ----
    drawArm(9, 15, armAngle.l, PALETTE.suit);

    // ---- torso ----
    px(12, 12, 8, 8, PALETTE.suit);
    px(12, 18, 8, 1, PALETTE.suit2); // belt line

    // ---- head + cap ----
    ctx.save();
    ctx.translate(16 * BLOCK, 9 * BLOCK);
    ctx.rotate(headTilt);
    ctx.translate(-16 * BLOCK, -9 * BLOCK);
    px(13, 6, 6, 6, PALETTE.skin);
    px(12, 4, 8, 3, PALETTE.cap);
    px(12, 6, 8, 1, PALETTE.cap);
    px(15, 9, 1, 1, PALETTE.eye);
    px(17, 9, 1, 1, PALETTE.eye);
    ctx.restore();

    // ---- front arm (right) ----
    drawArm(23, 15, armAngle.r, PALETTE.suit);

    ctx.restore();
  }

  /* draws an arm as a pivoted rectangle (shoulder -> hand) */
  function drawArm(pivotCol, pivotRow, angle, color) {
    ctx.save();
    ctx.translate(pivotCol * BLOCK, pivotRow * BLOCK);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.fillRect(-1.5 * BLOCK, 0, 3 * BLOCK, 7 * BLOCK);
    ctx.fillStyle = PALETTE.skin;
    ctx.fillRect(-1.5 * BLOCK, 7 * BLOCK, 3 * BLOCK, 2 * BLOCK);
    ctx.restore();
  }

  /* ============ ANIMATION LOOP ============ */
  function loop(t) {
    if (poweredOn) {
      drawCharacter(t - startTime);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  /* ============ TRACKING GLITCH (random VHS roll) ============ */
  function scheduleGlitch() {
    const delay = 4000 + Math.random() * 7000;
    setTimeout(() => {
      if (poweredOn) {
        glitchEl.classList.remove("roll");
        void glitchEl.offsetWidth; // restart animation
        glitchEl.classList.add("roll");
      }
      scheduleGlitch();
    }, delay);
  }
  scheduleGlitch();

  /* ============ BUTTON DECK ============ */
  function setMode(newMode) {
    mode = newMode;
    modeLabel.textContent = newMode.toUpperCase();
    buttons.forEach(b => b.classList.toggle("active", b.dataset.mode === newMode));
    // quick glitch flash on switch for feedback
    glitchEl.classList.remove("roll");
    void glitchEl.offsetWidth;
    glitchEl.classList.add("roll");
  }

  buttons.forEach(btn => {
    btn.addEventListener("click", () => {
      if (!poweredOn) return;
      setMode(btn.dataset.mode);
    });
  });
  setMode("walk");

  /* ============ POWER TOGGLE ============ */
  function setPower(on) {
    poweredOn = on;
    screenEl.classList.toggle("is-off", !on);
    powerLed.classList.toggle("on", on);
    buttons.forEach(b => b.disabled = !on);
    if (on) startTime = performance.now(); // resync animation clock
  }
  powerKnob.addEventListener("click", () => setPower(!poweredOn));
  setPower(true);

  /* channel dial: cosmetic — cycles action modes too */
  const channelDial = document.getElementById("channelDial");
  const modeOrder = ["walk", "jump", "wave", "dance"];
  channelDial.addEventListener("click", () => {
    if (!poweredOn) return;
    const next = modeOrder[(modeOrder.indexOf(mode) + 1) % modeOrder.length];
    setMode(next);
  });
})();
