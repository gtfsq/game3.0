/* ============================================================
 * 输入
 * ------------------------------------------------------------
 * 键盘：WASD 走、J / 空格 打、K/L 技能、U 必杀、Q 换式、E 换字。
 * 鼠标：位置即瞄准，左键攻击（按住蓄力）。
 * 触屏：左摇杆走，右下按钮打；在画面上拖动＝手动瞄准；
 *       「换」短按换式，长按 0.5 秒换字。
 * 这里只产出「意图」，能不能做由 sim 判。
 * ============================================================ */
export class Input {
  constructor(opts) {
    this.canvas = opts.canvas;
    this.toWorld = opts.toWorld;
    this.onPause = opts.onPause || (() => {});
    this.onReward = opts.onReward || (() => {});

    this.keys = Object.create(null);
    this.mouse = { x: 640, y: 360, inside: false };
    this.joystick = { active: false, id: null, bx: 0, by: 0, dx: 0, dy: 0 };
    this.aim = { active: false, x: 0, y: 0 };
    this.attackHeld = false;
    this.skill1 = false;
    this.skill2 = false;
    this.ult = false;
    this.style = false;
    this.weapon = false;
    this.rewardPick = -1;
    this.attackTap = false;
    this.styleDownAt = 0;

    this.bindKeyboard();
    this.bindCanvas();
    this.bindJoystick(opts.joyPad, opts.joyKnob);
    this.bindButtons(opts.buttons);
  }

  /* ---------------- 键盘 ---------------- */
  bindKeyboard() {
    const REPEATABLE = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (REPEATABLE.includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys[k] = true;
      if (k === 'escape') this.onPause();
      if (k === 'j' || k === ' ') this.pressAttack(true);
      if (k === 'k') this.skill1 = true;
      if (k === 'l') this.skill2 = true;
      if (k === 'u') this.ult = true;
      if (k === 'q') this.style = true;
      if (k === 'e') this.weapon = true;
      if (['1', '2', '3'].includes(k)) this.rewardPick = Number(k) - 1;
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = false;
      if (k === 'j' || k === ' ') this.pressAttack(false);
    });
    window.addEventListener('blur', () => this.clear());
  }

  /* ---------------- 画布：瞄准 / 攻击 ---------------- */
  bindCanvas() {
    const cv = this.canvas;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());

    cv.addEventListener('pointerdown', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.aim.active = true;
      this.aim.x = p.x;
      this.aim.y = p.y;
      /* 鼠标左右键都算攻击；手指在画布上只是瞄准，攻击交给按钮 */
      if (e.pointerType === 'mouse') {
        this.pressAttack(true);
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件没有真实指针 */ }
      }
    });
    cv.addEventListener('pointermove', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.inside = true;
      if (e.pointerType === 'mouse') {
        this.aim.active = true;
        this.aim.x = p.x;
        this.aim.y = p.y;
      } else if (this.aim.active) {
        this.aim.x = p.x;
        this.aim.y = p.y;
      }
    });
    cv.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse') this.pressAttack(false);
    });
    cv.addEventListener('pointercancel', (e) => {
      if (e.pointerType === 'mouse') this.pressAttack(false);
      if (e.pointerType !== 'mouse') this.aim.active = false;
    });
    cv.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') {
        this.pressAttack(false);
        this.mouse.inside = false;
      }
    });
  }

  /* ---------------- 摇杆 ---------------- */
  bindJoystick(pad, knob) {
    if (!pad) return;
    const R = 44;
    const move = (e) => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joystick.dx = dx / R;
      this.joystick.dy = dy / R;
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.joystick.active = true;
      this.joystick.id = e.pointerId;
      try { pad.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件没有真实指针 */ }
      move(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (!this.joystick.active || e.pointerId !== this.joystick.id) return;
      e.preventDefault();
      move(e);
    });
    const end = (e) => {
      if (e.pointerId !== this.joystick.id) return;
      this.joystick.active = false;
      this.joystick.dx = 0;
      this.joystick.dy = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  }

  /* ---------------- 按钮 ---------------- */
  bindButtons(btns = {}) {
    const hold = (el, on, off) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件没有真实指针 */ }
        on();
      });
      const up = () => off && off();
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };

    hold(btns.attack, () => this.pressAttack(true), () => this.pressAttack(false));
    hold(btns.skill1, () => { this.skill1 = true; }, () => { this.skill1 = false; });
    hold(btns.skill2, () => { this.skill2 = true; }, () => { this.skill2 = false; });
    hold(btns.ult, () => { this.ult = true; }, () => { this.ult = false; });

    /* 换：短按换式，长按换字 */
    const st = btns.style;
    if (st) {
      st.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { st.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件没有真实指针 */ }
        this.styleDownAt = performance.now();
      });
      const upStyle = () => {
        const held = performance.now() - this.styleDownAt;
        if (held > 500) this.weapon = true;
        else this.style = true;
      };
      st.addEventListener('pointerup', upStyle);
      st.addEventListener('pointercancel', () => { this.styleDownAt = 0; });
    }
  }

  /* 按下 / 抬起。极短的一次点击（小于 35ms）也留一帧，
     否则「按一下就抬」会在两帧之间被吃掉，普攻直接丢失。 */
  pressAttack(down) {
    if (down) {
      this.attackHeld = true;
      this.attackDownAt = performance.now();
    } else {
      if (performance.now() - (this.attackDownAt || 0) < 35) this.attackTap = true;
      this.attackHeld = false;
    }
  }

  clear() {
    this.keys = Object.create(null);
    this.attackHeld = false;
    this.skill1 = this.skill2 = this.ult = this.style = this.weapon = false;
    this.joystick.active = false;
    this.joystick.dx = this.joystick.dy = 0;
    this.aim.active = false;
  }

  /* ---------------- 产出意图 ---------------- */
  intent() {
    let mx = 0, my = 0;
    if (this.keys['w'] || this.keys['arrowup']) my -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) my += 1;
    if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
    if (this.keys['d'] || this.keys['arrowright']) mx += 1;
    if (this.joystick.active) { mx += this.joystick.dx; my += this.joystick.dy; }
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }

    const out = {
      mx, my,
      aimActive: this.aim.active,
      aimX: this.aim.x,
      aimY: this.aim.y,
      attackHeld: this.attackHeld || this.attackTap,
      skill1: this.skill1,
      skill2: this.skill2,
      ult: this.ult,
      style: this.style,
      weapon: this.weapon,
      rewardPick: this.rewardPick
    };
    /* 一次性触发的东西，交出去就清掉 */
    this.skill1 = false;
    this.skill2 = false;
    this.ult = false;
    this.style = false;
    this.weapon = false;
    this.rewardPick = -1;
    this.attackTap = false;
    return out;
  }
}
