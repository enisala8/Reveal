import Phaser from 'phaser';
import type { BranchId, EpisodeConfig } from '../simulation/WorldStateMachine';
import { THEME } from '../ui/theme';

export type NpcState =
  | 'WANDER'
  | 'IDLE'
  | 'AMBIENT_ACTION'
  | 'CHAT'
  | 'WALL_REACT'
  | 'CHOREOGRAPHED'
  | 'COLLAPSED'
  | 'CELEBRATE';

export type AmbientKind = 'drink' | 'shiver' | 'spear' | 'log' | 'fish' | 'observe';

export interface CavemanNPC {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  state: NpcState;
  prevState: NpcState;
  ambientKind: AmbientKind;
  defaultAmbient: AmbientKind;
  baseTexture: string;
  walkTexture: string;
  baseHeight: number;
  walkSpeed: number;
  facing: number;
  spawnInitial: boolean;
  spawned: boolean;
  stateTimer: number;
  chatCooldown: number;
  glanceTimer: number;
  target: { x: number; y: number } | null;
  animPhase: number;
  reactTimer: number;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  reactBubble: Phaser.GameObjects.Container;
  reactText: Phaser.GameObjects.Text;
}

function resolveSpriteInfo(spriteKey: string): {
  baseTexture: string;
  walkTexture: string;
  baseHeight: number;
} {
  // ~18% smaller again (34-41px tall) so 8 villagers around the pond have generous space
  switch (spriteKey) {
    case 'char_drink':
      return { baseTexture: 'char_drink', walkTexture: 'char_walk', baseHeight: 35 };
    case 'char_shiver':
      return { baseTexture: 'char_shiver', walkTexture: 'char_walk', baseHeight: 36 };
    case 'char_spear':
      return { baseTexture: 'char_spear', walkTexture: 'char_spear', baseHeight: 41 };
    case 'char_woman':
      return { baseTexture: 'char_woman', walkTexture: 'char_woman', baseHeight: 39 };
    default:
      return { baseTexture: 'char_idle', walkTexture: 'char_walk', baseHeight: 39 };
  }
}

function mapRoleToAmbient(role: string): AmbientKind {
  if (role === 'water_drinker') return 'drink';
  if (role === 'shivering_wet') return 'shiver';
  if (role === 'spear_hunter') return 'spear';
  if (role === 'log_observer') return 'log';
  if (role === 'fish_thrower') return 'fish';
  return 'observe';
}

// 8 generously spaced shoreline drinking positions around the pond
const POND_DRINK_SLOTS: Array<{ x: number; y: number; facing: number }> = [
  { x: 242, y: 414, facing: -1 },
  { x: 184, y: 406, facing: 1 },
  { x: 294, y: 448, facing: -1 },
  { x: 96, y: 458, facing: 1 },
  { x: 280, y: 516, facing: -1 },
  { x: 182, y: 540, facing: 1 },
  { x: 234, y: 538, facing: -1 },
  { x: 112, y: 422, facing: 1 },
];

const CHAT_SYMBOLS = ['•••', '?', '~', '!'];

/**
 * Autonomous Living NPC AI:
 * Every villager cycles organically through WANDER -> IDLE (1-3s) -> AMBIENT_ACTION (4-7s) -> WANDER,
 * with spontaneous 2-3s peer chats, randomized speeds/timings, squash-and-stretch walk bounce,
 * cave-wall broadcast reactions, and branch probability boosting.
 */
export class AgentAI {
  private scene: Phaser.Scene;
  private episode: EpisodeConfig;
  public npcs: CavemanNPC[] = [];
  private branchBias: Partial<Record<BranchId, number>> = {};

  constructor(scene: Phaser.Scene, episode: EpisodeConfig) {
    this.scene = scene;
    this.episode = episode;
    this.createRoster();
  }

  private createRoster(): void {
    for (const def of this.episode.npcs) {
      const { baseTexture, walkTexture, baseHeight } = resolveSpriteInfo(def.sprite);
      const defaultAmbient = mapRoleToAmbient(def.role);

      const container = this.scene.add.container(def.x, def.y);
      const shadow = this.scene.add.ellipse(0, 1, 20, 7, 0x1e160e, 0.25);

      const sprite = this.scene.add.image(0, 2, baseTexture).setOrigin(0.5, 1);
      const ratio = sprite.width / Math.max(1, sprite.height);
      sprite.setDisplaySize(Math.round(baseHeight * ratio), baseHeight);

      // Minimalist Archive overhead symbol bubble
      const reactBubble = this.scene.add.container(0, -baseHeight - 10);
      const bubbleBg = this.scene.add.graphics();
      bubbleBg.fillStyle(THEME.bgCard, 0.96);
      bubbleBg.lineStyle(1.2, THEME.border, 1);
      bubbleBg.fillRoundedRect(-12, -9, 24, 16, 7);
      bubbleBg.strokeRoundedRect(-12, -9, 24, 16, 7);
      const reactText = this.scene.add
        .text(0, -1, '!', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: THEME.css.inkPrimary,
        })
        .setOrigin(0.5);
      reactBubble.add([bubbleBg, reactText]);
      reactBubble.setVisible(false);

      container.add([shadow, sprite, reactBubble]);

      const defaultFacing = def.facing === 'left' ? -1 : 1;
      sprite.setFlipX(defaultFacing < 0);
      container.setVisible(def.spawnInitial);
      container.setDepth(Math.round(def.y));

      // Stagger initial state timers so villagers act organically at different rhythms
      const initialState: NpcState =
        def.behavior === 'drink' || def.behavior === 'shiver' ? 'AMBIENT_ACTION' : 'IDLE';

      this.npcs.push({
        id: def.id,
        name: def.name,
        role: def.role,
        x: def.x,
        y: def.y,
        homeX: def.x,
        homeY: def.y,
        state: initialState,
        prevState: initialState,
        ambientKind: defaultAmbient,
        defaultAmbient,
        baseTexture,
        walkTexture,
        baseHeight,
        walkSpeed: 19 + Math.random() * 13,
        facing: defaultFacing,
        spawnInitial: def.spawnInitial,
        spawned: def.spawnInitial,
        stateTimer: initialState === 'AMBIENT_ACTION' ? 4.2 + Math.random() * 2.8 : 0.8 + Math.random() * 2.2,
        chatCooldown: 2 + Math.random() * 4,
        glanceTimer: 0.9 + Math.random() * 1.4,
        target: null,
        animPhase: Math.random() * Math.PI * 2,
        reactTimer: 0,
        container,
        shadow,
        sprite,
        reactBubble,
        reactText,
      });
    }
  }

  spawnTribe(): void {
    let delay = 0;
    for (const npc of this.npcs) {
      if (npc.spawned) continue;
      npc.spawned = true;
      npc.container.setVisible(true).setAlpha(0).setScale(0.68);
      this.scene.tweens.add({
        targets: npc.container,
        alpha: 1,
        scale: 1,
        delay,
        duration: 260,
        ease: 'Back.easeOut',
      });
      delay += 50;
    }
  }

  boostBranchBias(branchId: BranchId): void {
    this.branchBias[branchId] = Math.min(3, (this.branchBias[branchId] ?? 0) + 1);
  }

  getNpcById(id: string): CavemanNPC | undefined {
    return this.npcs.find((n) => n.id === id);
  }

  private setSpriteKey(npc: CavemanNPC, key: string, heightOverride?: number): void {
    const h = heightOverride ?? npc.baseHeight;
    if (npc.sprite.texture.key === key && Math.abs(npc.sprite.displayHeight - h) < 1) return;
    npc.sprite.setTexture(key);
    const ratio = npc.sprite.width / Math.max(1, npc.sprite.height);
    npc.sprite.setDisplaySize(Math.round(h * ratio), h);
  }

  /**
   * Cave wall broadcast reaction: NPCs pause 1.0-1.5s, turn toward the cave wall,
   * and display a crisp `!` or `?` bubble.
   */
  triggerWallReaction(): void {
    const wallX = this.episode.world.caveWall.centerX;
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.state === 'COLLAPSED' || npc.state === 'CELEBRATE') continue;
      if (npc.state !== 'CHOREOGRAPHED') {
        npc.prevState = npc.state === 'WALL_REACT' ? 'WANDER' : npc.state;
        npc.state = 'WALL_REACT';
        npc.stateTimer = 1.0 + Math.random() * 0.55;
      }
      npc.facing = wallX >= npc.x ? 1 : -1;
      npc.sprite.setFlipX(npc.facing < 0);
      this.showBubble(npc, Math.random() < 0.72 ? '!' : '?', 1.35);
    }
  }

  showBubble(npc: CavemanNPC, text: string, duration = 2.0): void {
    npc.reactText.setText(text);
    npc.reactTimer = duration;
    npc.reactBubble.setVisible(true).setScale(0.45);
    this.scene.tweens.add({
      targets: npc.reactBubble,
      scale: 1,
      duration: 160,
      ease: 'Back.easeOut',
    });
  }

  private isInsidePond(x: number, y: number): boolean {
    const { cx, cy, rx, ry } = this.episode.world.pond;
    const nx = (x - cx) / (rx * 0.92);
    const ny = (y - cy) / (ry * 0.9);
    return nx * nx + ny * ny < 1;
  }

  private pickValidClearingPoint(): { x: number; y: number } {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const x = 44 + Math.random() * 302;
      const y = 264 + Math.random() * 440;
      // Avoid cave cliff upper-right mass
      if (x > 218 && y < 312) continue;
      // Avoid inside pond basin
      if (this.isInsidePond(x, y)) continue;
      // Avoid top of fallen log
      const log = this.episode.world.fallenLog;
      if (Math.hypot(x - log.cx, y - log.cy) < 42) continue;
      return { x, y };
    }
    return { x: 195, y: 610 };
  }

  private pickNextWanderTarget(npc: CavemanNPC): { x: number; y: number; nextAmbient: AmbientKind } {
    // Weighted contextual choice based on NPC's natural affinity + active branch bias
    const roll = Math.random();
    const drinkWeight = 0.18 + (this.branchBias.water_drought ?? 0) * 0.14;
    const logWeight = 0.14 + (this.branchBias.lightning_fear ?? 0) * 0.14;
    const fishWeight = 0.12 + (this.branchBias.fish_cooking ?? 0) * 0.14;

    if (npc.id === 'shiver_1' && roll < 0.72) {
      return { x: 128, y: 508, nextAmbient: 'shiver' };
    }
    if (npc.role === 'spear_hunter' && roll < 0.55) {
      return {
        x: 64 + Math.random() * 98,
        y: Math.random() < 0.5 ? 278 + Math.random() * 30 : 542 + Math.random() * 54,
        nextAmbient: 'spear',
      };
    }
    if (roll < drinkWeight) {
      const slot = POND_DRINK_SLOTS[Math.floor(Math.random() * POND_DRINK_SLOTS.length)];
      return { x: slot.x, y: slot.y, nextAmbient: 'drink' };
    }
    if (roll < drinkWeight + logWeight) {
      const log = this.episode.world.fallenLog;
      return {
        x: log.cx + 38 + Math.random() * 26,
        y: log.cy - 18 + Math.random() * 32,
        nextAmbient: 'log',
      };
    }
    if (roll < drinkWeight + logWeight + fishWeight) {
      return { x: 304 + Math.random() * 26, y: 496 + Math.random() * 36, nextAmbient: 'fish' };
    }

    const pt = this.pickValidClearingPoint();
    return { x: pt.x, y: pt.y, nextAmbient: npc.defaultAmbient };
  }

  private enterAmbientAction(npc: CavemanNPC): void {
    npc.state = 'AMBIENT_ACTION';
    npc.stateTimer = 4.0 + Math.random() * 3.0; // 4-7 seconds
    npc.target = null;

    if (npc.ambientKind === 'drink') {
      npc.role = 'water_drinker';
      this.setSpriteKey(npc, 'char_drink', 35);
      npc.facing = npc.x >= this.episode.world.pond.cx ? -1 : 1;
    } else if (npc.ambientKind === 'shiver') {
      npc.role = 'shivering_wet';
      this.setSpriteKey(npc, 'char_shiver', 36);
    } else if (npc.ambientKind === 'spear') {
      npc.role = 'spear_hunter';
      this.setSpriteKey(npc, 'char_spear', 41);
    } else if (npc.ambientKind === 'log') {
      npc.role = 'log_observer';
      this.setSpriteKey(npc, npc.baseTexture, 39);
      npc.facing = this.episode.world.fallenLog.cx >= npc.x ? 1 : -1;
    } else if (npc.ambientKind === 'fish') {
      npc.role = 'fish_thrower';
      this.setSpriteKey(npc, npc.baseTexture, 39);
      npc.facing = -1;
    } else {
      this.setSpriteKey(npc, npc.baseTexture, 39);
    }
  }

  /**
   * Branch 5 (Water / Drought): pull `count` (2, 4, or 8) villagers cleanly to pond drinking slots.
   */
  setDrinkerCount(count: number): void {
    const candidates = this.npcs.filter(
      (n) => n.spawned && n.id !== 'shiver_1' && n.state !== 'COLLAPSED'
    );
    const limit = Math.min(count, POND_DRINK_SLOTS.length, candidates.length);
    for (let i = 0; i < limit; i += 1) {
      const npc = candidates[i];
      const slot = POND_DRINK_SLOTS[i];
      npc.state = 'CHOREOGRAPHED';
      npc.ambientKind = 'drink';
      npc.role = 'water_drinker';
      npc.target = { x: slot.x, y: slot.y };
      npc.facing = slot.facing;
      this.setSpriteKey(npc, 'char_drink', 35);
    }
  }

  triggerDroughtCollapse(onDeathIncrement: (n: number) => void): void {
    const victims = this.npcs.filter((n) => n.spawned).slice(0, 6);
    victims.forEach((npc, idx) => {
      this.showBubble(npc, '💧', 3.0);
      this.scene.time.delayedCall(420 + idx * 180, () => {
        this.collapseNpc(npc);
        onDeathIncrement(1);
      });
    });
  }

  triggerChaosCollapse(onDeathIncrement: (n: number) => void): void {
    const victims = this.npcs.filter((n) => n.spawned && n.id !== 'spear_1').slice(0, 5);
    victims.forEach((npc, idx) => {
      this.showBubble(npc, '⚡', 1.6);
      this.scene.time.delayedCall(220 + idx * 200, () => {
        this.collapseNpc(npc);
        onDeathIncrement(1);
      });
    });
  }

  triggerPyrophobiaPanic(onDeathIncrement: (n: number) => void): void {
    const victim = this.getNpcById('log_curious');
    if (victim && victim.spawned) {
      victim.state = 'CHOREOGRAPHED';
      victim.target = { x: 132, y: 368 };
      this.scene.time.delayedCall(420, () => {
        this.collapseNpc(victim);
        onDeathIncrement(1);
      });
    }
    const helpers = this.npcs
      .filter((n) => n.spawned && n.id !== 'log_curious' && n.id !== 'shiver_1')
      .slice(0, 4);
    helpers.forEach((npc, i) => {
      npc.state = 'CHOREOGRAPHED';
      this.showBubble(npc, '💦', 2.4);
      npc.target = { x: 118 + (i - 1.5) * 26, y: 378 + (i % 2) * 14 };
    });
  }

  triggerWarmthCelebration(campfirePos: { x: number; y: number }): void {
    const woman = this.getNpcById('warm_woman');
    if (woman && woman.spawned) {
      woman.state = 'CELEBRATE';
      woman.target = { x: 146, y: 372 };
      this.showBubble(woman, '❤️', 3.0);
    }
    const shiver = this.getNpcById('shiver_1');
    if (shiver && shiver.spawned) {
      shiver.state = 'CELEBRATE';
      this.setSpriteKey(shiver, 'char_idle', 39);
      shiver.target = { x: campfirePos.x - 42, y: campfirePos.y + 8 };
      this.showBubble(shiver, '🔥', 3.0);
    }

    const active = this.npcs.filter(
      (n) => n.spawned && n.id !== 'warm_woman' && n.id !== 'shiver_1'
    );
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.state = 'CELEBRATE';
      this.setSpriteKey(npc, npc.baseTexture, 39);
      npc.target = {
        x: campfirePos.x + Math.cos(a) * 56,
        y: campfirePos.y + Math.sin(a) * 30,
      };
      this.showBubble(npc, '🔥', 3.2);
    });
  }

  triggerFeastCelebration(fishBankPos: { x: number; y: number }): void {
    const active = this.npcs.filter((n) => n.spawned);
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.state = 'CELEBRATE';
      this.setSpriteKey(npc, npc.baseTexture, 39);
      npc.target = {
        x: Phaser.Math.Clamp(fishBankPos.x + Math.cos(a) * 46, 42, 348),
        y: Phaser.Math.Clamp(fishBankPos.y + Math.sin(a) * 30, 380, 680),
      };
      this.showBubble(npc, idx % 2 === 0 ? '🍖' : '❤️', 3.2);
    });
  }

  collapseNpc(npc: CavemanNPC): void {
    if (npc.state === 'COLLAPSED') return;
    npc.state = 'COLLAPSED';
    npc.target = null;
    this.scene.tweens.add({
      targets: npc.sprite,
      angle: npc.facing > 0 ? 85 : -85,
      y: 6,
      alpha: 0.72,
      duration: 280,
      ease: 'Quad.easeIn',
    });
  }

  reset(): void {
    this.branchBias = {};
    for (let i = 0; i < this.npcs.length; i += 1) {
      const npc = this.npcs[i];
      const def = this.episode.npcs[i];
      const { baseTexture, baseHeight } = resolveSpriteInfo(def.sprite);

      npc.x = def.x;
      npc.y = def.y;
      npc.role = def.role;
      npc.ambientKind = mapRoleToAmbient(def.role);
      npc.state =
        def.behavior === 'drink' || def.behavior === 'shiver' ? 'AMBIENT_ACTION' : 'IDLE';
      npc.stateTimer = npc.state === 'AMBIENT_ACTION' ? 4.5 + Math.random() * 2.5 : 1.0 + Math.random() * 2.0;
      npc.chatCooldown = 2 + Math.random() * 4;
      npc.facing = def.facing === 'left' ? -1 : 1;
      npc.spawned = def.spawnInitial;
      npc.target = null;
      npc.reactTimer = 0;
      npc.reactBubble.setVisible(false);

      this.scene.tweens.killTweensOf([npc.container, npc.sprite, npc.reactBubble]);
      this.setSpriteKey(npc, baseTexture, baseHeight);
      npc.sprite.setPosition(0, 2).setAngle(0).setAlpha(1).setFlipX(npc.facing < 0);
      npc.container.setPosition(npc.x, npc.y).setDepth(Math.round(npc.y)).setAlpha(1).setScale(1);
      npc.container.setVisible(def.spawnInitial);
    }
  }

  private tryTriggerSpontaneousChats(): void {
    for (let i = 0; i < this.npcs.length; i += 1) {
      const a = this.npcs[i];
      if (!a.spawned || a.chatCooldown > 0) continue;
      if (a.state !== 'WANDER' && a.state !== 'IDLE') continue;

      for (let j = i + 1; j < this.npcs.length; j += 1) {
        const b = this.npcs[j];
        if (!b.spawned || b.chatCooldown > 0) continue;
        if (b.state !== 'WANDER' && b.state !== 'IDLE') continue;

        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 34 && Math.random() < 0.04) {
          const chatDur = 2.0 + Math.random() * 1.2; // 2-3.2s short chat
          a.state = 'CHAT';
          b.state = 'CHAT';
          a.stateTimer = chatDur;
          b.stateTimer = chatDur;
          a.target = null;
          b.target = null;
          a.chatCooldown = 9 + Math.random() * 6;
          b.chatCooldown = 9 + Math.random() * 6;
          a.facing = b.x >= a.x ? 1 : -1;
          b.facing = a.x >= b.x ? 1 : -1;

          const symA = CHAT_SYMBOLS[Math.floor(Math.random() * CHAT_SYMBOLS.length)];
          const symB = CHAT_SYMBOLS[Math.floor(Math.random() * CHAT_SYMBOLS.length)];
          this.showBubble(a, symA, chatDur);
          this.showBubble(b, symB, chatDur);
          break;
        }
      }
    }
  }

  update(dtSeconds: number): void {
    this.tryTriggerSpontaneousChats();

    for (const npc of this.npcs) {
      if (!npc.spawned) continue;

      const phaseRate =
        npc.state === 'AMBIENT_ACTION' && npc.ambientKind === 'shiver'
          ? 22
          : npc.state === 'CELEBRATE'
            ? 10.5
            : 6.4;
      npc.animPhase += dtSeconds * phaseRate;

      if (npc.chatCooldown > 0) npc.chatCooldown = Math.max(0, npc.chatCooldown - dtSeconds);
      if (npc.reactTimer > 0) {
        npc.reactTimer = Math.max(0, npc.reactTimer - dtSeconds);
        if (npc.reactTimer === 0) npc.reactBubble.setVisible(false);
      }

      if (npc.state === 'COLLAPSED') continue;

      let isMoving = false;

      if (npc.state === 'WALL_REACT') {
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0) {
          npc.state = 'WANDER';
          const pick = this.pickNextWanderTarget(npc);
          npc.target = { x: pick.x, y: pick.y };
          npc.ambientKind = pick.nextAmbient;
        }
      } else if (npc.state === 'CHOREOGRAPHED' || npc.state === 'CELEBRATE') {
        if (npc.target) {
          isMoving = this.stepTowardTarget(npc, npc.target, 56 * dtSeconds);
        }
      } else if (npc.state === 'WANDER') {
        if (!npc.target) {
          const pick = this.pickNextWanderTarget(npc);
          npc.target = { x: pick.x, y: pick.y };
          npc.ambientKind = pick.nextAmbient;
        }
        isMoving = this.stepTowardTarget(npc, npc.target, npc.walkSpeed * dtSeconds);
        if (!isMoving) {
          // Arrived: pause in IDLE (1-3s) or jump into AMBIENT_ACTION (4-7s)
          if (Math.random() < 0.62) {
            this.enterAmbientAction(npc);
          } else {
            npc.state = 'IDLE';
            npc.stateTimer = 1.0 + Math.random() * 2.0;
          }
        }
      } else if (npc.state === 'IDLE') {
        npc.stateTimer -= dtSeconds;
        npc.glanceTimer -= dtSeconds;
        if (npc.glanceTimer <= 0) {
          npc.facing = -npc.facing;
          npc.glanceTimer = 1.1 + Math.random() * 1.4;
        }
        if (npc.stateTimer <= 0) {
          if (Math.random() < 0.55) {
            this.enterAmbientAction(npc);
          } else {
            npc.state = 'WANDER';
            const pick = this.pickNextWanderTarget(npc);
            npc.target = { x: pick.x, y: pick.y };
            npc.ambientKind = pick.nextAmbient;
          }
        }
      } else if (npc.state === 'AMBIENT_ACTION') {
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0) {
          // Finish ambient action -> return to WANDER so no villager loops forever!
          npc.state = 'WANDER';
          this.setSpriteKey(npc, npc.walkTexture, npc.baseHeight);
          const pick = this.pickNextWanderTarget(npc);
          npc.target = { x: pick.x, y: pick.y };
          npc.ambientKind = pick.nextAmbient;
        }
      } else if (npc.state === 'CHAT') {
        npc.stateTimer -= dtSeconds;
        if (npc.stateTimer <= 0) {
          npc.state = 'WANDER';
          const pick = this.pickNextWanderTarget(npc);
          npc.target = { x: pick.x, y: pick.y };
          npc.ambientKind = pick.nextAmbient;
        }
      }

      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
      npc.sprite.setFlipX(npc.facing < 0);

      const baseScale = npc.baseHeight / Math.max(1, npc.sprite.height);

      // Organic motion + subtle squash-and-stretch (computed cleanly from baseHeight)
      if (npc.state === 'AMBIENT_ACTION' && npc.ambientKind === 'shiver') {
        npc.sprite.setScale(baseScale, baseScale);
        npc.sprite.setPosition(Math.sin(npc.animPhase) * 1.35, 2);
        npc.sprite.setAngle(Math.sin(npc.animPhase * 0.7) * 1.6);
      } else if (
        (npc.state === 'AMBIENT_ACTION' || npc.state === 'CHOREOGRAPHED') &&
        npc.ambientKind === 'drink' &&
        !isMoving
      ) {
        npc.sprite.setScale(baseScale, baseScale);
        const sip = Math.sin(npc.animPhase * 0.55);
        npc.sprite.setPosition(0, 2 + sip * 1.1);
        npc.sprite.setAngle(sip * 2.2);
      } else if (npc.state === 'CELEBRATE' && !isMoving) {
        const hop = Math.abs(Math.sin(npc.animPhase));
        npc.sprite.setScale(baseScale * (1 - hop * 0.05), baseScale * (1 + hop * 0.06));
        npc.sprite.setPosition(0, 2 - hop * 5.2);
        npc.sprite.setAngle(Math.sin(npc.animPhase) * 4);
      } else if (isMoving) {
        const stride = Math.sin(npc.animPhase);
        const hop = Math.abs(stride);
        if (npc.ambientKind !== 'drink' || npc.state === 'WANDER') {
          this.setSpriteKey(npc, hop > 0.25 ? npc.walkTexture : npc.baseTexture, npc.baseHeight);
        }
        const curBaseScale = npc.baseHeight / Math.max(1, npc.sprite.height);
        npc.sprite.setPosition(0, 2 - hop * 3.0);
        npc.sprite.setAngle(stride * 3.0);
        npc.sprite.setScale(curBaseScale * (1 - hop * 0.045), curBaseScale * (1 + hop * 0.055));
      } else {
        if (npc.state !== 'AMBIENT_ACTION') {
          this.setSpriteKey(npc, npc.baseTexture, npc.baseHeight);
        }
        const curBaseScale = npc.baseHeight / Math.max(1, npc.sprite.height);
        const breathe = Math.sin(npc.animPhase * 0.45);
        npc.sprite.setScale(curBaseScale, curBaseScale * (1 + breathe * 0.018));
        npc.sprite.setPosition(0, 2 - Math.max(0, breathe) * 1.0);
        npc.sprite.setAngle(npc.state === 'CHAT' ? breathe * 2.4 : 0);
      }
    }
  }

  private stepTowardTarget(
    npc: CavemanNPC,
    target: { x: number; y: number },
    stepDist: number
  ): boolean {
    const dx = target.x - npc.x;
    const dy = target.y - npc.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      npc.x = target.x;
      npc.y = target.y;
      npc.target = null;
      return false;
    }
    const move = Math.min(dist, stepDist);
    let nx = npc.x + (dx / dist) * move;
    let ny = npc.y + (dy / dist) * move;

    // Smoothly steer around pond basin so villagers never walk across the water surface
    const { cx, cy, rx, ry } = this.episode.world.pond;
    const ex = (nx - cx) / (rx * 0.96);
    const ey = (ny - cy) / (ry * 0.94);
    const elDist = Math.hypot(ex, ey);
    if (elDist < 1 && elDist > 0.001) {
      nx = cx + (ex / elDist) * (rx * 0.97);
      ny = cy + (ey / elDist) * (ry * 0.95);
    }

    npc.x = nx;
    npc.y = ny;
    if (Math.abs(dx) > 1.2) npc.facing = dx > 0 ? 1 : -1;
    return true;
  }

  getNpcsInRect(rect: Phaser.Geom.Rectangle): CavemanNPC[] {
    return this.npcs.filter((npc) => {
      if (!npc.spawned || npc.state === 'COLLAPSED') return false;
      const bodyCenterY = npc.y - npc.baseHeight * 0.48;
      return (
        npc.x >= rect.left - 8 &&
        npc.x <= rect.right + 8 &&
        bodyCenterY >= rect.top - 10 &&
        bodyCenterY <= rect.bottom + 10
      );
    });
  }
}
