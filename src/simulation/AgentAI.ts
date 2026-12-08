import Phaser from 'phaser';
import type { EpisodeConfig } from '../simulation/WorldStateMachine';

const INK = 0x2b1e14;

const SKIN_PALETTE: Record<string, number> = {
  warm: 0xedb78b,
  tan: 0xdca072,
  pale_cold: 0xe6c7b4,
};

const TUNIC_PALETTE: Record<string, { fill: number; spots: boolean }> = {
  ochre: { fill: 0xc97b38, spots: false },
  ochre_spots: { fill: 0xde9a45, spots: true },
  leopard: { fill: 0xe2a84b, spots: true },
  rust: { fill: 0xc45d44, spots: false },
  teal: { fill: 0x458b96, spots: false },
  none: { fill: 0xd8d7dc, spots: false },
};

const HAIR_PALETTE: Record<string, number> = {
  dark: 0x4a2f1d,
  brown: 0x6e4326,
  long_brown: 0x653b20,
  wet_black: 0x252427,
};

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
  tunic: string;
  skin: string;
  hair: string;
  beard: boolean;
  facing: number; // 1 right, -1 left
  waypoints: Array<{ x: number; y: number }>;
  waypointIndex: number;
  waitTimer: number;
  animPhase: number;
  reactTimer: number;
  container: Phaser.GameObjects.Container;
  gfx: Phaser.GameObjects.Graphics;
  reactBubble: Phaser.GameObjects.Container;
}

/**
 * Hand-inked 2.5D animated caveman NPC simulation with steering,
 * idle/walk/drink/shiver/chat/wave animations, soft ground shadows,
 * and broadcast-watching reactions.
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
      const container = this.scene.add.container(def.x, def.y);
      const gfx = this.scene.add.graphics();
      container.add(gfx);

      // Subtle reaction icon when looking at a newly painted cave wall
      const reactBubble = this.scene.add.container(0, -44);
      const bubbleBg = this.scene.add.graphics();
      bubbleBg.fillStyle(0xfaf6ec, 0.96);
      bubbleBg.lineStyle(1.4, INK, 0.85);
      bubbleBg.fillRoundedRect(-11, -11, 22, 18, 7);
      bubbleBg.strokeRoundedRect(-11, -11, 22, 18, 7);
      const exclaim = this.scene.add
        .text(0, -2, '!', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#b8422a',
        })
        .setOrigin(0.5);
      reactBubble.add([bubbleBg, exclaim]);
      reactBubble.setVisible(false);
      container.add(reactBubble);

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
        tunic: def.tunic,
        skin: def.skin,
        hair: def.hair,
        beard: def.beard,
        facing: def.facing === 'left' ? -1 : 1,
        waypoints: def.waypoints ?? [{ x: def.x, y: def.y }],
        waypointIndex: 0,
        waitTimer: Math.random() * 1.4,
        animPhase: Math.random() * Math.PI * 2,
        reactTimer: 0,
        container,
        gfx,
        reactBubble,
      };

      this.drawNpc(npc, false);
      container.setDepth(Math.round(npc.y));
      this.npcs.push(npc);
    }
  }

  triggerWallReaction(): void {
    const wallX = this.episode.world.caveWall.centerX;
    for (const npc of this.npcs) {
      npc.reactTimer = 2.0 + Math.random() * 0.9;
      if (npc.behavior !== 'shiver' && npc.behavior !== 'drink') {
        npc.facing = wallX >= npc.x ? 1 : -1;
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
      npc.container.setPosition(npc.x, npc.y);
      npc.container.setDepth(Math.round(npc.y));
      this.drawNpc(npc, false);
    }
  }

  update(dtSeconds: number): void {
    for (const npc of this.npcs) {
      npc.animPhase += dtSeconds * (npc.behavior === 'shiver' ? 18 : npc.behavior === 'wave_run' ? 9.5 : 5.4);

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
          const speed = npc.behavior === 'wave_run' ? 40 : 24;

          if (dist < 4) {
            npc.waypointIndex = (npc.waypointIndex + 1) % npc.waypoints.length;
            npc.waitTimer = npc.behavior === 'wave_run' ? 0.5 + Math.random() * 0.7 : 1.4 + Math.random() * 1.8;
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
      this.drawNpc(npc, isMoving);
    }
  }

  /**
   * Returns all NPCs whose center falls within a captured frame rectangle.
   */
  getNpcsInRect(rect: Phaser.Geom.Rectangle): CavemanNPC[] {
    return this.npcs.filter((npc) => {
      const bodyCenterY = npc.y - 14;
      return (
        npc.x >= rect.left - 8 &&
        npc.x <= rect.right + 8 &&
        bodyCenterY >= rect.top - 10 &&
        bodyCenterY <= rect.bottom + 10
      );
    });
  }

  private drawNpc(npc: CavemanNPC, isMoving: boolean): void {
    const g = npc.gfx;
    g.clear();

    const skin = SKIN_PALETTE[npc.skin] ?? SKIN_PALETTE.warm;
    const tunicDef = TUNIC_PALETTE[npc.tunic] ?? TUNIC_PALETTE.ochre;
    const hair = HAIR_PALETTE[npc.hair] ?? HAIR_PALETTE.dark;
    const f = npc.facing;

    // Soft elliptical ground shadow
    g.fillStyle(0x1f1810, 0.27);
    g.fillEllipse(0, 2, 24, 9);

    // Special Pose 1: Drinking caveman kneeling by the pond
    if (npc.behavior === 'drink') {
      const sip = Math.sin(npc.animPhase * 0.65);
      // Kneeling legs
      g.fillStyle(skin, 1);
      g.lineStyle(1.7, INK, 1);
      g.fillRoundedRect(2, -7, 13, 7, 3);
      g.strokeRoundedRect(2, -7, 13, 7, 3);

      // Hunched torso & tunic
      g.fillStyle(tunicDef.fill, 1);
      g.fillRoundedRect(-7, -18, 17, 13, 5);
      g.strokeRoundedRect(-7, -18, 17, 13, 5);

      // Supporting arm on ground
      g.fillStyle(skin, 1);
      g.lineStyle(1.6, INK, 1);
      g.fillRoundedRect(-4, -10, 5, 11, 2);
      g.strokeRoundedRect(-4, -10, 5, 11, 2);

      // Head leaned forward
      const headY = -22 + sip * 1.4;
      g.fillStyle(hair, 1);
      g.fillCircle(-6, headY - 1, 9.2);
      g.strokeCircle(-6, headY - 1, 9.2);

      g.fillStyle(skin, 1);
      g.fillCircle(-8, headY + 1, 7.2);
      g.strokeCircle(-8, headY + 1, 7.2);

      // Beard
      g.fillStyle(hair, 1);
      g.fillEllipse(-9, headY + 5, 10, 6);

      // Eyes
      g.fillStyle(INK, 1);
      g.fillCircle(-11, headY, 1.2);
      g.fillCircle(-7.5, headY, 1.2);

      // Stone water cup + trickling water drop
      const cupY = headY + 5 - sip * 1.5;
      g.fillStyle(0xc5dce3, 1);
      g.lineStyle(1.4, INK, 1);
      g.fillRoundedRect(-17, cupY - 2, 7, 8, 2);
      g.strokeRoundedRect(-17, cupY - 2, 7, 8, 2);

      // Water pour stream into pond
      g.lineStyle(1.5, 0xcff5ff, 0.88);
      g.beginPath();
      g.moveTo(-14, cupY + 6);
      g.lineTo(-14, 10);
      g.strokePath();
      return;
    }

    // Special Pose 2: Shivering wet caveman curled up on the wet boulder
    if (npc.behavior === 'shiver') {
      const jitterX = Math.sin(npc.animPhase) * 1.15;

      // Water puddle sheen around feet
      g.fillStyle(0xb6e8f5, 0.52);
      g.fillEllipse(0, 1, 24, 8);

      // Hunched back & shoulders
      g.fillStyle(skin, 1);
      g.lineStyle(1.7, INK, 1);
      g.fillRoundedRect(-9.5 + jitterX, -19, 19, 14, 7);
      g.strokeRoundedRect(-9.5 + jitterX, -19, 19, 14, 7);

      // Loincloth & tucked knees
      g.fillStyle(0x9b744c, 1);
      g.fillRoundedRect(-7.5 + jitterX, -8, 15, 7, 3);
      g.strokeRoundedRect(-7.5 + jitterX, -8, 15, 7, 3);

      g.fillStyle(skin, 1);
      g.fillRoundedRect(-8 + jitterX, -15, 6.5, 13, 3);
      g.strokeRoundedRect(-8 + jitterX, -15, 6.5, 13, 3);
      g.fillRoundedRect(1.5 + jitterX, -15, 6.5, 13, 3);
      g.strokeRoundedRect(1.5 + jitterX, -15, 6.5, 13, 3);

      // Arms wrapped tightly across knees
      g.fillStyle(skin, 1);
      g.fillRoundedRect(-9.5 + jitterX, -13, 19, 4.5, 2.2);
      g.strokeRoundedRect(-9.5 + jitterX, -13, 19, 4.5, 2.2);

      // Wet dark hair & chilled head
      g.fillStyle(hair, 1);
      g.fillCircle(jitterX, -24, 8.8);
      g.strokeCircle(jitterX, -24, 8.8);

      g.fillStyle(skin, 1);
      g.fillCircle(jitterX, -22, 6.8);
      g.strokeCircle(jitterX, -22, 6.8);

      // Wet bangs over forehead
      g.fillStyle(hair, 1);
      g.fillTriangle(-6 + jitterX, -28, -2 + jitterX, -28, -4 + jitterX, -23.5);
      g.fillTriangle(-1 + jitterX, -28, 3 + jitterX, -28, 1 + jitterX, -23);
      g.fillTriangle(3 + jitterX, -28, 6.5 + jitterX, -27, 5 + jitterX, -23.5);

      // Shivering eyes & wavy chattering mouth
      g.fillStyle(INK, 1);
      g.fillCircle(-2.4 + jitterX, -22.2, 1.15);
      g.fillCircle(2.4 + jitterX, -22.2, 1.15);
      g.lineStyle(1.3, 0x3b4d6b, 1);
      g.beginPath();
      g.moveTo(-3 + jitterX, -18.5);
      g.lineTo(-1 + jitterX, -17.6);
      g.lineTo(1 + jitterX, -18.5);
      g.lineTo(3 + jitterX, -17.6);
      g.strokePath();

      // Shiver motion lines beside shoulders
      g.lineStyle(1.3, 0xd8f5ff, 0.92);
      g.beginPath();
      g.moveTo(-13.5, -24);
      g.lineTo(-15.5, -20);
      g.moveTo(13.5, -24);
      g.lineTo(15.5, -20);
      g.strokePath();
      return;
    }

    // Standard Upright Caveman (patrol, chat, wave_run)
    const walkSwing = isMoving ? Math.sin(npc.animPhase) : 0;
    const bounce = isMoving
      ? Math.abs(Math.sin(npc.animPhase)) * -3
      : Math.sin(npc.animPhase * 0.45) * -0.9;

    // Legs
    g.fillStyle(skin, 1);
    g.lineStyle(1.6, INK, 1);
    const leftLegY = -9 + walkSwing * 2.5;
    const rightLegY = -9 - walkSwing * 2.5;
    g.fillRoundedRect(-6, leftLegY, 4.5, 10, 2);
    g.strokeRoundedRect(-6, leftLegY, 4.5, 10, 2);
    g.fillRoundedRect(1.5, rightLegY, 4.5, 10, 2);
    g.strokeRoundedRect(1.5, rightLegY, 4.5, 10, 2);

    // Back Arm
    const armWave = npc.behavior === 'wave_run' ? -13 : npc.behavior === 'chat' ? Math.sin(npc.animPhase) * 3 : -walkSwing * 3;
    g.fillStyle(skin, 1);
    g.fillRoundedRect(f * 5 - 2.2, -22 + bounce + (npc.behavior === 'wave_run' ? -9 : 0), 4.5, 11, 2);
    g.strokeRoundedRect(f * 5 - 2.2, -22 + bounce + (npc.behavior === 'wave_run' ? -9 : 0), 4.5, 11, 2);

    // Tunic / Torso (jagged prehistoric hem)
    g.fillStyle(tunicDef.fill, 1);
    g.lineStyle(1.8, INK, 1);
    g.beginPath();
    g.moveTo(-7.5, -24 + bounce);
    g.lineTo(7.5, -24 + bounce);
    g.lineTo(9, -8 + bounce);
    g.lineTo(4, -10.5 + bounce);
    g.lineTo(0, -7.5 + bounce);
    g.lineTo(-4, -10.5 + bounce);
    g.lineTo(-9, -8 + bounce);
    g.closePath();
    g.fillPath();
    g.strokePath();

    // Leopard spots on tunic
    if (tunicDef.spots) {
      g.fillStyle(0x63391a, 0.85);
      g.fillCircle(-3, -18 + bounce, 1.8);
      g.fillCircle(3.5, -15 + bounce, 1.7);
      g.fillCircle(-1.5, -12.5 + bounce, 1.5);
    }

    // Front Arm
    g.fillStyle(skin, 1);
    g.lineStyle(1.6, INK, 1);
    if (npc.behavior === 'wave_run') {
      g.fillRoundedRect(-10, -32 + bounce + Math.sin(npc.animPhase) * 2, 4.5, 12, 2);
      g.strokeRoundedRect(-10, -32 + bounce + Math.sin(npc.animPhase) * 2, 4.5, 12, 2);
      g.fillRoundedRect(5.5, -32 + bounce - Math.sin(npc.animPhase) * 2, 4.5, 12, 2);
      g.strokeRoundedRect(5.5, -32 + bounce - Math.sin(npc.animPhase) * 2, 4.5, 12, 2);
    } else if (npc.behavior === 'chat') {
      const gesture = Math.sin(npc.animPhase * 0.9) * 3;
      g.fillRoundedRect(f * 4 - 2, -21 + bounce + gesture * 0.4, 9 * f, 4.2, 2);
      g.strokeRoundedRect(f * 4 - 2, -21 + bounce + gesture * 0.4, 9 * f, 4.2, 2);
    } else {
      g.fillRoundedRect(-f * 6.5 - 2, -21 + bounce + armWave * 0.4, 4.5, 11, 2);
      g.strokeRoundedRect(-f * 6.5 - 2, -21 + bounce + armWave * 0.4, 4.5, 11, 2);
    }

    // Head & Hair
    const headY = -31 + bounce;
    g.fillStyle(hair, 1);
    g.lineStyle(1.8, INK, 1);
    if (npc.hair === 'long_brown') {
      g.fillRoundedRect(-9.5, headY - 8, 19, 18, 7);
      g.strokeRoundedRect(-9.5, headY - 8, 19, 18, 7);
    } else {
      g.fillCircle(0, headY - 1.5, 9.6);
      g.strokeCircle(0, headY - 1.5, 9.6);
    }

    // Face
    g.fillStyle(skin, 1);
    g.fillCircle(f * 1.4, headY + 0.5, 7.2);
    g.strokeCircle(f * 1.4, headY + 0.5, 7.2);

    // Beard
    if (npc.beard) {
      g.fillStyle(hair, 1);
      g.fillEllipse(f * 1.8, headY + 5, 11, 6.2);
      g.lineStyle(1.3, INK, 1);
      g.strokeEllipse(f * 1.8, headY + 5, 11, 6.2);
    }

    // Eyes
    g.fillStyle(INK, 1);
    g.fillCircle(f * 3.8, headY - 0.5, 1.3);
    g.fillCircle(f * 0.2, headY - 0.5, 1.3);

    // Props (Spear, Stick, Walking Staff)
    if (npc.prop === 'spear') {
      g.lineStyle(2.2, 0x6b4423, 1);
      g.beginPath();
      g.moveTo(-f * 6, -10 + bounce);
      g.lineTo(f * 16, -27 + bounce);
      g.strokePath();
      // Stone spear tip
      g.fillStyle(0xd2cdc1, 1);
      g.lineStyle(1.4, INK, 1);
      g.beginPath();
      g.moveTo(f * 14, -29 + bounce);
      g.lineTo(f * 22, -31 + bounce);
      g.lineTo(f * 17, -23 + bounce);
      g.closePath();
      g.fillPath();
      g.strokePath();
    } else if (npc.prop === 'stick') {
      const poke = Math.sin(npc.animPhase * 0.9) * 2.5;
      g.lineStyle(2.2, 0x6b4423, 1);
      g.beginPath();
      g.moveTo(f * 4, -17 + bounce);
      g.lineTo(f * 18, -3 + poke);
      g.strokePath();
    } else if (npc.prop === 'staff') {
      g.lineStyle(2.2, 0x6b4423, 1);
      g.beginPath();
      g.moveTo(f * 9, -28 + bounce);
      g.lineTo(f * 9, 1);
      g.strokePath();
    }
  }
}
