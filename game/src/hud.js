// The heads-up display: goal, score, seeds, water, blight and the two full-screen
// cards. This module touches only the DOM; the game hands it a plain state object.

import { MATERIALS, RULES, WORLD } from './config.js';

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor() {
    this.root = $('hud');
    this.el = {
      goal: $('goalText'),
      towerVal: $('towerVal'),
      towerGoal: $('towerGoal'),
      bloomVal: $('bloomVal'),
      bloomGoal: $('bloomGoal'),
      sproutVal: $('sproutVal'),
      score: $('scoreBig'),
      statBlooms: $('statBlooms'),
      statTower: $('statTower'),
      blightFill: $('blightFill'),
      blightPct: $('blightPct'),
      water: $('waterCount'),
      waterPips: $('waterPips'),
      hotbar: $('hotbar'),
      crosshair: $('crosshair'),
      toast: $('toast'),
      title: $('title'),
      end: $('end'),
      endCard: $('endCard'),
      endTitle: $('endTitle'),
      endWhy: $('endWhy'),
      finalScore: $('finalScore'),
      finalBlooms: $('finalBlooms'),
      finalTower: $('finalTower'),
      finalTime: $('finalTime'),
      hint: $('hint'),
    };
    this.el.towerGoal.textContent = String(WORLD.beaconY - WORLD.groundY);
    this.el.bloomGoal.textContent = String(RULES.bloomGoal);
    this.slots = [];
    this.toastTimer = 0;
    this.buildHotbar();
    this.buildPips();
  }

  buildHotbar() {
    for (let i = 0; i < MATERIALS.length; i++) {
      const m = MATERIALS[i];
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `
        <span class="key">${i + 1}</span>
        <span class="swatch" style="background:${hex(m.tint)}"></span>
        <span class="nm">${m.label}</span>
        <span class="ct">0</span>`;
      this.el.hotbar.appendChild(slot);
      this.slots.push({ node: slot, count: slot.querySelector('.ct') });
    }
  }

  buildPips() {
    for (let i = 0; i < 12; i++) this.el.waterPips.appendChild(document.createElement('i'));
    this.pips = Array.from(this.el.waterPips.children);
  }

  setVisible(on) {
    this.root.classList.toggle('on', on);
    this.el.crosshair.classList.toggle('on', on);
  }

  setSelected(index) {
    this.slots.forEach((s, i) => s.node.classList.toggle('sel', i === index));
  }

  update(state) {
    this.el.towerVal.textContent = String(state.tower);
    this.el.bloomVal.textContent = String(state.blooms);
    this.el.sproutVal.textContent = String(state.sprouts);
    this.el.score.textContent = String(state.score);
    this.el.statBlooms.textContent = String(state.blooms);
    this.el.statTower.textContent = String(state.tower);
    this.el.water.textContent = String(Math.floor(state.water));

    const pct = Math.round(state.blight * 100);
    this.el.blightFill.style.width = `${Math.min(100, pct)}%`;
    this.el.blightPct.textContent = `${pct}%`;

    const pipFill = Math.round((state.water / RULES.waterMax) * this.pips.length);
    this.pips.forEach((p, i) => p.classList.toggle('full', i < pipFill));

    state.seeds.forEach((n, i) => {
      const s = this.slots[i];
      if (!s) return;
      s.count.textContent = String(n);
      s.node.classList.toggle('empty', n <= 0);
      s.node.classList.toggle('sel', i === state.selected);
    });
  }

  toast(message, ms = 1900) {
    this.el.toast.textContent = message;
    this.el.toast.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.remove('on'), ms);
  }

  showTitle(on) {
    this.el.title.classList.toggle('hidden', !on);
    this.setVisible(!on);
  }

  showEnd(win, stats) {
    this.el.end.classList.remove('hidden');
    this.el.endCard.classList.toggle('fail', !win);
    this.el.endTitle.textContent = win ? 'The tower touches the beacon' : 'The garden is lost';
    this.el.endWhy.textContent = win
      ? 'Five Moonblooms in your basket and a garden grown into the sky.'
      : stats.reason;
    this.el.finalScore.textContent = String(stats.score);
    this.el.finalBlooms.textContent = String(stats.blooms);
    this.el.finalTower.textContent = String(stats.tower);
    this.el.finalTime.textContent = `${Math.round(stats.time)}s`;
    this.setVisible(false);
  }

  hideEnd() {
    this.el.end.classList.add('hidden');
  }

  setHint(text) {
    this.el.hint.textContent = text;
  }
}

function hex(n) {
  return `#${n.toString(16).padStart(6, '0')}`;
}
