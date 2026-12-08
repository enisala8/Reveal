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
  behavior: 'drink' | 'shiver' | 'patrol' | 'chat' | 'wave_run';
  prop: string;
  baseTexture: string;
  walkTexture: string;
  baseHeight: number;
  facing: number; // 1 right, -1 left
  waypoints: Array<{ x: number; y: number }>;
  waypointIndex: number;
  waitTimer: number;
  animPhase: number;
  reactTimer: number;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  reactBubble: Phaser.GameObjects.Container;
}

function resolveSpriteSet(def: EpisodeConfig['npcs'][number]): {
  baseTexture: string;
  walkTexture: string;
  baseHeight: number;
  tint?: number;
} {
  if (def.behavior === 'drink') {
    return { baseTexture: 'char_drink', walkTexture: 'char_drink', baseHeight: 48 };
  }
  if (def.behavior === 'shiver') {
    return { baseTexture: 'char_shiver', walkTexture: 'char_shiver', baseHeight: 50 };
  }
  if (def.prop === 'spear') {
    return { baseTexture: 'char_spear', walkTexture: 'char_spear', baseHeight: 58 };
  }
  if (def.hair === 'long_brown' || def.tunic === 'rust') {
    return { baseTexture: 'char_woman', walkTexture: 'char_woman', baseHeight: 56 };
  }
  if (def.behavior === 'patrol' || def.behavior === 'wave_run') {
    return { baseTexture: 'char_idle', walkTexture: 'char_walk', baseHeight: 56 };
  }
  return { baseTexture: 'char_idle', walkTexture: 'char_walk', baseHeight: 56 };
}

/**
 * 2.5D Caveman NPC simulation powered by transparent hand-painted raster PNG sprites,
 * soft ground shadows, organic idle/walk/drink/shiver animations, and cave-wall reactions.
 */
export class AgentAI {
  private scene: Phaser.Scene;
  private episode: EpisodeConfig;
  public npcs: CavemanNPC[] = [];

  constructor(scene: Phaser.Scene, episode: EpisodeConfig) {
    this.scene = scene;
    this.episode = episode;
    this.spawnAll();
  }

  private spawnAll(): void {
    for (const def of this.episode.npcs) {
      const { baseTexture, walkTexture, baseHeight } = resolveSpriteSet(def);

      const container = this.scene.add.container(def.x, def.y);

      // Soft elliptical ground shadow anchored under feet
      const shadow = this.scene.add.ellipse(0, 1, 28, 10, 0x1e160e, 0.28);

      // Hand-painted transparent raster sprite anchored at bottom-center (feet)
      const sprite = this.scene.add.image(0, 2, baseTexture).setOrigin(0.5, 1);
      const ratio = sprite.width / Math.max(1, sprite.height);
      sprite.setDisplaySize(Math.round(baseHeight * ratio), baseHeight);

      // Subtle reaction icon when looking at a newly painted cave wall
      const reactBubble = this.scene.add.container(0, -baseHeight - 10);
      const bubbleBg = this.scene.add.graphics();
      bubbleBg.fillStyle(0xfaf6ec, 0.96);
      bubbleBg.lineStyle(1.4, INK, 0.85);
      bubbleBg.fillRoundedRect(-10, -10, 20, 17, 6);
      bubbleBg.strokeRoundedRect(-10, -10, 20, 17, 6);
      const exclaim = this.scene.add
        .text(0, -1.5, '!', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#b8422a',
        })
        .setOrigin(0.5);
      reactBubble.add([bubbleBg, exclaim]);
      reactBubble.setVisible(false);

      container.add([shadow, sprite, reactBubble]);

      // Drinking caveman sprite faces right in source sheet; flip left toward pond water
      const defaultFacing =
        def.behavior === 'drink' ? -1 : def.facing === 'left' ? -1 : 1;

      sprite.setFlipX(defaultFacing < 0);

      const npc: CavemanNPC = {
        id: def.id,
        name: def.name,
        role: def.role,
        x: def.x,
        y: def.y,
        homeX: def.x,
        homeY: def.y,
        behavior: def.behavior,
        prop: def.prop,
        baseTexture,
        walkTexture,
        baseHeight,
        facing: defaultFacing,
        waypoints: def.waypoints ?? [{ x: def.x, y: def.y }],
        waypointIndex: 0,
        waitTimer: Math.random() * 1.4,
        animPhase: Math.random() * Math.PI * 2,
        reactTimer: 0,
        container,
        shadow,
        sprite,
        reactBubble,
      };

      container.setDepth(Math.round(npc.y));
      this.npcs.push(npc);
    }
  }

  private setSpriteTexturePreserveHeight(npc: CavemanNPC, key: string): void {
    if (npc.sprite.texture.key === key) return;
    npc.sprite.setTexture(key);
    const ratio = npc.sprite.width / Math.max(1, npc.sprite.height);
    npc.sprite.setDisplaySize(Math.round(npc.baseHeight * ratio), npc.baseHeight);
  }

  triggerWallReaction(): void {
    const wallX = this.episode.world.caveWall.centerX;
    for (const npc of this.npcs) {
      npc.reactTimer = 2.0 + Math.random() * 0.9;
      if (npc.behavior !== 'shiver' && npc.behavior !== 'drink') {
        npc.facing = wallX >= npc.x ? 1 : -1;
        npc.sprite.setFlipX(npc.facing < 0);
      }
      npc.reactBubble.setVisible(true);
      npc.reactBubble.setScale(0.4);
      this.scene.tweens.add({
        targets: npc.reactBubble,
        scale: 1,
        duration: 200,
        ease: 'Back.easeOut',
      });
    }
  }

  reset(): void {
    for (const npc of this.npcs) {
      npc.x = npc.homeX;
      npc.y = npc.homeY;
      npc.waypointIndex = 0;
      npc.waitTimer = Math.random() * 1.1;
      npc.reactTimer = 0;
      npc.reactBubble.setVisible(false);
      npc.sprite.setPosition(0, 2);
      npc.sprite.setAngle(0);
      this.setSpriteTexturePreserveHeight(npc, npc.baseTexture);
      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
    }
  }

  update(dtSeconds: number): void {
    for (const npc of this.npcs) {
      const phaseRate =
        npc.behavior === 'shiver' ? 22 : npc.behavior === 'wave_run' ? 9.5 : 6.2;
      npc.animPhase += dtSeconds * phaseRate;

      if (npc.reactTimer > 0) {
        npc.reactTimer = Math.max(0, npc.reactTimer - dtSeconds);
        if (npc.reactTimer === 0) {
          npc.reactBubble.setVisible(false);
        }
      }

      let isMoving = false;
      if (
        (npc.behavior === 'patrol' || npc.behavior === 'wave_run') &&
        npc.waypoints.length > 1 &&
        npc.reactTimer <= 0
      ) {
        if (npc.waitTimer > 0) {
          npc.waitTimer = Math.max(0, npc.waitTimer - dtSeconds);
        } else {
          const target = npc.waypoints[npc.waypointIndex];
          const dx = target.x - npc.x;
          const dy = target.y - npc.y;
          const dist = Math.hypot(dx, dy);
          const speed = npc.behavior === 'wave_run' ? 38 : 24;

          if (dist < 4) {
            npc.waypointIndex = (npc.waypointIndex + 1) % npc.waypoints.length;
            npc.waitTimer =
              npc.behavior === 'wave_run'
                ? 0.6 + Math.random() * 0.7
                : 1.5 + Math.random() * 1.8;
          } else {
            const step = Math.min(dist, speed * dtSeconds);
            npc.x += (dx / dist) * step;
            npc.y += (dy / dist) * step;
            if (Math.abs(dx) > 1.5) {
              npc.facing = dx > 0 ? 1 : -1;
            }
            isMoving = true;
          }
        }
      }

      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
      npc.sprite.setFlipX(npc.facing < 0);

      // Animate sprite organically based on state
      if (npc.behavior === 'shiver') {
        npc.sprite.setPosition(Math.sin(npc.animPhase) * 1.35, 2);
        npc.sprite.setAngle(Math.sin(npc.animPhase * 0.7) * 1.6);
      } else if (npc.behavior === 'drink') {
        const sip = Math.sin(npc.animPhase * 0.55);
        npc.sprite.setPosition(0, 2 + sip * 1.2);
        npc.sprite.setAngle(sip * 2.4);
      } else if (isMoving) {
        const stride = Math.sin(npc.animPhase);
        this.setSpriteTexturePreserveHeight(
          npc,
          Math.abs(stride) > 0.25 ? npc.walkTexture : npc.baseTexture
        );
        npc.sprite.setPosition(0, 2 - Math.abs(stride) * 3.5);
        npc.sprite.setAngle(stride * 3.2);
      } else {
        this.setSpriteTexturePreserveHeight(npc, npc.baseTexture);
        const breathe = Math.sin(npc.animPhase * 0.45);
        npc.sprite.setPosition(0, 2 - Math.max(0, breathe) * 1.2);
        npc.sprite.setAngle(npc.behavior === 'chat' ? breathe * 2.2 : 0);
      }
    }
  }

  /**
   * Returns all NPCs whose body center falls inside the captured frame rectangle.
   */
  getNpcsInRect(rect: Phaser.Geom.Rectangle): CavemanNPC[] {
    return this.npcs.filter((npc) => {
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
