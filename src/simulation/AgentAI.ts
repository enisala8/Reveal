import Phaser from 'phaser';
import type { EpisodeConfig } from '../simulation/WorldStateMachine';

const INK = 0x2b1e14;

export interface CavemanNPC {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  behavior: 'drink' | 'shiver' | 'patrol' | 'chat' | 'collapsed' | 'celebrate';
  baseTexture: string;
  walkTexture: string;
  baseHeight: number;
  facing: number;
  spawnInitial: boolean;
  spawned: boolean;
  waypoints: Array<{ x: number; y: number }>;
  waypointIndex: number;
  waitTimer: number;
  animPhase: number;
  reactTimer: number;
  overrideTarget: { x: number; y: number } | null;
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
  // ~18% smaller sprites (40-48px tall) so 8 villagers fit comfortably around the pond
  switch (spriteKey) {
    case 'char_drink':
      return { baseTexture: 'char_drink', walkTexture: 'char_drink', baseHeight: 40 };
    case 'char_shiver':
      return { baseTexture: 'char_shiver', walkTexture: 'char_shiver', baseHeight: 42 };
    case 'char_spear':
      return { baseTexture: 'char_spear', walkTexture: 'char_spear', baseHeight: 48 };
    case 'char_woman':
      return { baseTexture: 'char_woman', walkTexture: 'char_woman', baseHeight: 46 };
    case 'char_walk':
      return { baseTexture: 'char_idle', walkTexture: 'char_walk', baseHeight: 46 };
    default:
      return { baseTexture: 'char_idle', walkTexture: 'char_walk', baseHeight: 46 };
  }
}

// 8 generously spaced shoreline drinking positions around the pond (for Water/Drought branch!)
const POND_DRINK_SLOTS: Array<{ x: number; y: number; facing: number }> = [
  { x: 244, y: 408, facing: -1 },
  { x: 184, y: 402, facing: 1 },
  { x: 296, y: 446, facing: -1 },
  { x: 96, y: 454, facing: 1 },
  { x: 282, y: 516, facing: -1 },
  { x: 182, y: 544, facing: 1 },
  { x: 232, y: 542, facing: -1 },
  { x: 112, y: 416, facing: 1 },
];

/**
 * 2.5D Caveman NPC simulation with transparent raster PNG sprites (~18% smaller scale),
 * initial 1-drinker spawn -> tribe arrival, and full 5-branch choreography.
 */
export class AgentAI {
  private scene: Phaser.Scene;
  private episode: EpisodeConfig;
  public npcs: CavemanNPC[] = [];

  constructor(scene: Phaser.Scene, episode: EpisodeConfig) {
    this.scene = scene;
    this.episode = episode;
    this.createRoster();
  }

  private createRoster(): void {
    for (const def of this.episode.npcs) {
      const { baseTexture, walkTexture, baseHeight } = resolveSpriteInfo(def.sprite);

      const container = this.scene.add.container(def.x, def.y);
      const shadow = this.scene.add.ellipse(0, 1, 22, 8, 0x1e160e, 0.28);

      const sprite = this.scene.add.image(0, 2, baseTexture).setOrigin(0.5, 1);
      const ratio = sprite.width / Math.max(1, sprite.height);
      sprite.setDisplaySize(Math.round(baseHeight * ratio), baseHeight);

      const reactBubble = this.scene.add.container(0, -baseHeight - 10);
      const bubbleBg = this.scene.add.graphics();
      bubbleBg.fillStyle(0xfaf6ec, 0.96);
      bubbleBg.lineStyle(1.3, INK, 0.85);
      bubbleBg.fillRoundedRect(-11, -10, 22, 17, 6);
      bubbleBg.strokeRoundedRect(-11, -10, 22, 17, 6);
      const reactText = this.scene.add
        .text(0, -1.5, '!', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#b8422a',
        })
        .setOrigin(0.5);
      reactBubble.add([bubbleBg, reactText]);
      reactBubble.setVisible(false);

      container.add([shadow, sprite, reactBubble]);

      const defaultFacing = def.facing === 'left' ? -1 : 1;
      sprite.setFlipX(defaultFacing < 0);
      container.setVisible(def.spawnInitial);
      container.setDepth(Math.round(def.y));

      this.npcs.push({
        id: def.id,
        name: def.name,
        role: def.role,
        x: def.x,
        y: def.y,
        homeX: def.x,
        homeY: def.y,
        behavior: def.behavior,
        baseTexture,
        walkTexture,
        baseHeight,
        facing: defaultFacing,
        spawnInitial: def.spawnInitial,
        spawned: def.spawnInitial,
        waypoints: def.waypoints ?? [{ x: def.x, y: def.y }],
        waypointIndex: 0,
        waitTimer: Math.random() * 1.3,
        animPhase: Math.random() * Math.PI * 2,
        reactTimer: 0,
        overrideTarget: null,
        container,
        shadow,
        sprite,
        reactBubble,
        reactText,
      });
    }
  }

  /**
   * Spawns the remaining 10 villagers smoothly across the clearing
   * (triggered on first snapshot or after 4 seconds per GDD Section 6).
   */
  spawnTribe(): void {
    let delay = 0;
    for (const npc of this.npcs) {
      if (npc.spawned) continue;
      npc.spawned = true;
      npc.container.setVisible(true).setAlpha(0).setScale(0.65);
      this.scene.tweens.add({
        targets: npc.container,
        alpha: 1,
        scale: 1,
        delay,
        duration: 280,
        ease: 'Back.easeOut',
      });
      delay += 55;
    }
  }

  getNpcById(id: string): CavemanNPC | undefined {
    return this.npcs.find((n) => n.id === id);
  }

  private setSpriteKey(npc: CavemanNPC, key: string, heightOverride?: number): void {
    if (npc.sprite.texture.key === key && !heightOverride) return;
    const h = heightOverride ?? npc.baseHeight;
    npc.sprite.setTexture(key);
    const ratio = npc.sprite.width / Math.max(1, npc.sprite.height);
    npc.sprite.setDisplaySize(Math.round(h * ratio), h);
  }

  triggerWallReaction(symbol = '!'): void {
    const wallX = this.episode.world.caveWall.centerX;
    for (const npc of this.npcs) {
      if (!npc.spawned || npc.behavior === 'collapsed') continue;
      npc.reactTimer = 1.9 + Math.random() * 0.7;
      if (npc.behavior !== 'shiver' && npc.behavior !== 'drink') {
        npc.facing = wallX >= npc.x ? 1 : -1;
        npc.sprite.setFlipX(npc.facing < 0);
      }
      this.showBubble(npc, symbol, 1.9);
    }
  }

  showBubble(npc: CavemanNPC, text: string, duration = 2.4): void {
    npc.reactText.setText(text);
    npc.reactTimer = duration;
    npc.reactBubble.setVisible(true).setScale(0.4);
    this.scene.tweens.add({
      targets: npc.reactBubble,
      scale: 1,
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  /**
   * Branch 5 (Water / Drought): gather `count` (2, 4, or 8) villagers around the pond drinking.
   */
  setDrinkerCount(count: number): void {
    const candidates = this.npcs.filter(
      (n) => n.spawned && n.id !== 'shiver_1' && n.behavior !== 'collapsed'
    );
    const limit = Math.min(count, POND_DRINK_SLOTS.length, candidates.length);
    for (let i = 0; i < limit; i += 1) {
      const npc = candidates[i];
      const slot = POND_DRINK_SLOTS[i];
      npc.behavior = 'drink';
      npc.role = 'water_drinker';
      npc.overrideTarget = { x: slot.x, y: slot.y };
      npc.facing = slot.facing;
      this.setSpriteKey(npc, 'char_drink', 40);
    }
  }

  /**
   * Branch 5 Climax (Drought Bad Ending 3): thirst bubbles pop up and villagers collapse.
   */
  triggerDroughtCollapse(onDeathIncrement: (n: number) => void): void {
    const victims = this.npcs.filter((n) => n.spawned).slice(0, 6);
    victims.forEach((npc, idx) => {
      this.showBubble(npc, '💧', 3.0);
      this.scene.time.delayedCall(450 + idx * 180, () => {
        this.collapseNpc(npc);
        onDeathIncrement(1);
      });
    });
  }

  /**
   * Branch 1 Climax (Spear Chaos Bad Ending 1): villagers collide and collapse rapidly.
   */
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

  /**
   * Branch 2 Climax (Pyrophobia Bad Ending 2): curious villager burns, others panic with water.
   */
  triggerPyrophobiaPanic(onDeathIncrement: (n: number) => void): void {
    const victim = this.getNpcById('log_curious');
    if (victim && victim.spawned) {
      victim.overrideTarget = { x: 132, y: 366 };
      this.scene.time.delayedCall(420, () => {
        this.collapseNpc(victim);
        onDeathIncrement(1);
      });
    }
    const helpers = this.npcs.filter((n) => n.spawned && n.id !== 'log_curious' && n.id !== 'shiver_1').slice(0, 4);
    helpers.forEach((npc, i) => {
      this.showBubble(npc, '💦', 2.4);
      npc.overrideTarget = { x: 118 + (i - 1.5) * 26, y: 374 + (i % 2) * 14 };
    });
  }

  /**
   * Branch 3 Climax (Victory 1 — Warmth): woman walks to burning log, warms up, tribe celebrates around campfire!
   */
  triggerWarmthCelebration(campfirePos: { x: number; y: number }): void {
    const woman = this.getNpcById('warm_woman');
    if (woman && woman.spawned) {
      woman.behavior = 'celebrate';
      woman.overrideTarget = { x: 146, y: 368 };
      this.showBubble(woman, '❤️', 3.0);
    }
    const shiver = this.getNpcById('shiver_1');
    if (shiver && shiver.spawned) {
      shiver.behavior = 'celebrate';
      this.setSpriteKey(shiver, 'char_idle', 45);
      shiver.overrideTarget = { x: campfirePos.x - 42, y: campfirePos.y + 8 };
      this.showBubble(shiver, '🔥', 3.0);
    }

    const active = this.npcs.filter((n) => n.spawned && n.id !== 'warm_woman' && n.id !== 'shiver_1');
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.behavior = 'celebrate';
      npc.overrideTarget = {
        x: campfirePos.x + Math.cos(a) * 58,
        y: campfirePos.y + Math.sin(a) * 32,
      };
      this.showBubble(npc, '🔥', 3.2);
    });
  }

  /**
   * Branch 4 Climax (Victory 2 — Feast): tribe gathers joyfully around the roasted fish on the bank!
   */
  triggerFeastCelebration(fishBankPos: { x: number; y: number }): void {
    const active = this.npcs.filter((n) => n.spawned);
    active.forEach((npc, idx) => {
      const a = (idx / Math.max(1, active.length)) * Math.PI * 2;
      npc.behavior = 'celebrate';
      if (npc.id === 'shiver_1') {
        this.setSpriteKey(npc, 'char_idle', 45);
      }
      npc.overrideTarget = {
        x: Phaser.Math.Clamp(fishBankPos.x + Math.cos(a) * 48, 42, 348),
        y: Phaser.Math.Clamp(fishBankPos.y + Math.sin(a) * 32, 380, 680),
      };
      this.showBubble(npc, idx % 2 === 0 ? '🍖' : '❤️', 3.2);
    });
  }

  collapseNpc(npc: CavemanNPC): void {
    if (npc.behavior === 'collapsed') return;
    npc.behavior = 'collapsed';
    npc.overrideTarget = null;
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
    for (let i = 0; i < this.npcs.length; i += 1) {
      const npc = this.npcs[i];
      const def = this.episode.npcs[i];
      const { baseTexture, baseHeight } = resolveSpriteInfo(def.sprite);

      npc.x = def.x;
      npc.y = def.y;
      npc.role = def.role;
      npc.behavior = def.behavior;
      npc.facing = def.facing === 'left' ? -1 : 1;
      npc.spawned = def.spawnInitial;
      npc.waypointIndex = 0;
      npc.waitTimer = Math.random() * 1.1;
      npc.reactTimer = 0;
      npc.overrideTarget = null;
      npc.reactBubble.setVisible(false);

      this.scene.tweens.killTweensOf([npc.container, npc.sprite, npc.reactBubble]);
      this.setSpriteKey(npc, baseTexture, baseHeight);
      npc.sprite.setPosition(0, 2).setAngle(0).setAlpha(1).setFlipX(npc.facing < 0);
      npc.container.setPosition(npc.x, npc.y).setDepth(Math.round(npc.y)).setAlpha(1).setScale(1);
      npc.container.setVisible(def.spawnInitial);
    }
  }

  update(dtSeconds: number): void {
    for (const npc of this.npcs) {
      if (!npc.spawned) continue;

      const phaseRate =
        npc.behavior === 'shiver' ? 22 : npc.behavior === 'celebrate' ? 10.5 : 6.2;
      npc.animPhase += dtSeconds * phaseRate;

      if (npc.reactTimer > 0) {
        npc.reactTimer = Math.max(0, npc.reactTimer - dtSeconds);
        if (npc.reactTimer === 0) {
          npc.reactBubble.setVisible(false);
        }
      }

      if (npc.behavior === 'collapsed') continue;

      let isMoving = false;
      // Handle choreographed movement override first
      if (npc.overrideTarget) {
        const dx = npc.overrideTarget.x - npc.x;
        const dy = npc.overrideTarget.y - npc.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) {
          npc.x = npc.overrideTarget.x;
          npc.y = npc.overrideTarget.y;
          npc.overrideTarget = null;
        } else {
          const step = Math.min(dist, 56 * dtSeconds);
          npc.x += (dx / dist) * step;
          npc.y += (dy / dist) * step;
          if (Math.abs(dx) > 1.5) npc.facing = dx > 0 ? 1 : -1;
          isMoving = true;
        }
      } else if (npc.behavior === 'patrol' && npc.waypoints.length > 1 && npc.reactTimer <= 0) {
        if (npc.waitTimer > 0) {
          npc.waitTimer = Math.max(0, npc.waitTimer - dtSeconds);
        } else {
          const target = npc.waypoints[npc.waypointIndex];
          const dx = target.x - npc.x;
          const dy = target.y - npc.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) {
            npc.waypointIndex = (npc.waypointIndex + 1) % npc.waypoints.length;
            npc.waitTimer = 1.4 + Math.random() * 1.6;
          } else {
            const step = Math.min(dist, 24 * dtSeconds);
            npc.x += (dx / dist) * step;
            npc.y += (dy / dist) * step;
            if (Math.abs(dx) > 1.5) npc.facing = dx > 0 ? 1 : -1;
            isMoving = true;
          }
        }
      }

      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
      npc.sprite.setFlipX(npc.facing < 0);

      if (npc.behavior === 'shiver') {
        npc.sprite.setPosition(Math.sin(npc.animPhase) * 1.4, 2);
        npc.sprite.setAngle(Math.sin(npc.animPhase * 0.7) * 1.8);
      } else if (npc.behavior === 'drink' && !isMoving) {
        const sip = Math.sin(npc.animPhase * 0.55);
        npc.sprite.setPosition(0, 2 + sip * 1.1);
        npc.sprite.setAngle(sip * 2.2);
      } else if (npc.behavior === 'celebrate' && !isMoving) {
        const hop = Math.abs(Math.sin(npc.animPhase));
        npc.sprite.setPosition(0, 2 - hop * 5.5);
        npc.sprite.setAngle(Math.sin(npc.animPhase) * 4);
      } else if (isMoving) {
        const stride = Math.sin(npc.animPhase);
        if (npc.behavior !== 'drink') {
          this.setSpriteKey(npc, Math.abs(stride) > 0.25 ? npc.walkTexture : npc.baseTexture);
        }
        npc.sprite.setPosition(0, 2 - Math.abs(stride) * 3.2);
        npc.sprite.setAngle(stride * 3.0);
      } else {
        this.setSpriteKey(npc, npc.baseTexture);
        const breathe = Math.sin(npc.animPhase * 0.45);
        npc.sprite.setPosition(0, 2 - Math.max(0, breathe) * 1.1);
        npc.sprite.setAngle(npc.behavior === 'chat' ? breathe * 2.1 : 0);
      }
    }
  }

  getNpcsInRect(rect: Phaser.Geom.Rectangle): CavemanNPC[] {
    return this.npcs.filter((npc) => {
      if (!npc.spawned || npc.behavior === 'collapsed') return false;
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
