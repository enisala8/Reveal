import Phaser from 'phaser';

const INK = 0x2b1e14;

export type RigPose =
  | 'idle'
  | 'walk'
  | 'drink'
  | 'pick_fruit'
  | 'shiver'
  | 'rest'
  | 'inspect'
  | 'chat'
  | 'panic'
  | 'celebrate'
  | 'collapsed';

export interface CavemanAppearance {
  skin: number;
  tunic: number;
  spots: boolean;
  hair: number;
  beard: boolean;
  longHair: boolean;
  prop: 'none' | 'spear' | 'cup' | 'stick';
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, t);
}

/**
 * True 2D Articulated Caveman Character Rig inside a Phaser Container:
 * Independent pivoted legs, arms, torso, head, and props with smooth angle
 * interpolation (zero texture-swap flicker, genuine swinging limb animation).
 */
export class CavemanRig {
  public readonly root: Phaser.GameObjects.Container;
  public readonly shadow: Phaser.GameObjects.Ellipse;
  private bodyGroup: Phaser.GameObjects.Container;
  private backLeg: Phaser.GameObjects.Container;
  private frontLeg: Phaser.GameObjects.Container;
  private backArm: Phaser.GameObjects.Container;
  private frontArm: Phaser.GameObjects.Container;
  private torso: Phaser.GameObjects.Graphics;
  private head: Phaser.GameObjects.Container;
  private propGfx: Phaser.GameObjects.Graphics;
  private shiverDrops: Phaser.GameObjects.Graphics;

  private appearance: CavemanAppearance;
  private currentProp: 'none' | 'spear' | 'cup' | 'stick' | 'berry';
  private facing = 1;

  // Smoothly interpolated limb state
  private blRot = 0;
  private flRot = 0;
  private baRot = 0;
  private faRot = 0;
  private bodyY = 0;
  private bodyRot = 0;
  private headRot = 0;

  constructor(scene: Phaser.Scene, appearance: CavemanAppearance) {
    this.appearance = appearance;
    this.currentProp = appearance.prop;

    this.root = scene.add.container(0, 0);

    // Soft elliptical ground shadow
    this.shadow = scene.add.ellipse(0, 1, 20, 7, 0x1d160e, 0.27);

    this.bodyGroup = scene.add.container(0, 0);

    // Build limbs pivoted at hip/shoulder joints
    this.backLeg = this.buildLeg(scene, -2.5, -11, true);
    this.frontLeg = this.buildLeg(scene, 2.5, -11, false);
    this.backArm = this.buildArm(scene, 4.5, -21, true);
    this.torso = this.buildTorso(scene);
    this.head = this.buildHead(scene);
    this.frontArm = this.buildArm(scene, -4.5, -21, false);

    // Prop attached to frontArm hand
    this.propGfx = scene.add.graphics();
    this.frontArm.add(this.propGfx);
    this.redrawProp();

    // Cold blue shimmer aura + water droplets for shiver pose
    this.shiverDrops = scene.add.graphics();
    this.shiverDrops.fillStyle(0x7cc8f5, 0.24);
    this.shiverDrops.fillEllipse(0, -14, 24, 30);
    this.shiverDrops.lineStyle(1.4, 0xb8ecff, 0.95);
    this.shiverDrops.beginPath();
    this.shiverDrops.moveTo(-12, -29);
    this.shiverDrops.lineTo(-14, -24);
    this.shiverDrops.moveTo(12, -29);
    this.shiverDrops.lineTo(14, -24);
    this.shiverDrops.strokePath();
    this.shiverDrops.fillStyle(0x9ce2ff, 0.9);
    this.shiverDrops.fillCircle(-11, -6, 1.8);
    this.shiverDrops.fillCircle(10, -4, 1.8);
    this.shiverDrops.setVisible(false);

    this.bodyGroup.add([
      this.backArm,
      this.backLeg,
      this.torso,
      this.frontLeg,
      this.head,
      this.frontArm,
      this.shiverDrops,
    ]);

    this.root.add([this.shadow, this.bodyGroup]);
  }

  private buildLeg(
    scene: Phaser.Scene,
    x: number,
    y: number,
    darker: boolean
  ): Phaser.GameObjects.Container {
    const c = scene.add.container(x, y);
    const g = scene.add.graphics();
    g.fillStyle(darker ? 0xd09669 : this.appearance.skin, 1);
    g.lineStyle(1.5, INK, 1);
    // Thigh + calf + small foot
    g.fillRoundedRect(-2.4, 0, 4.8, 10.5, 2.2);
    g.strokeRoundedRect(-2.4, 0, 4.8, 10.5, 2.2);
    g.fillEllipse(1.2, 10.4, 6.2, 3.2);
    g.strokeEllipse(1.2, 10.4, 6.2, 3.2);
    c.add(g);
    return c;
  }

  private buildArm(
    scene: Phaser.Scene,
    x: number,
    y: number,
    darker: boolean
  ): Phaser.GameObjects.Container {
    const c = scene.add.container(x, y);
    const g = scene.add.graphics();
    g.fillStyle(darker ? 0xd2996d : this.appearance.skin, 1);
    g.lineStyle(1.4, INK, 1);
    g.fillRoundedRect(-2.1, -1, 4.2, 11.5, 2);
    g.strokeRoundedRect(-2.1, -1, 4.2, 11.5, 2);
    c.add(g);
    return c;
  }

  private buildTorso(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
    const g = scene.add.graphics();
    g.fillStyle(this.appearance.tunic, 1);
    g.lineStyle(1.6, INK, 1);
    // Jagged prehistoric fur tunic
    g.beginPath();
    g.moveTo(-6.2, -23);
    g.lineTo(6.2, -23);
    g.lineTo(7.8, -9);
    g.lineTo(3.5, -11.5);
    g.lineTo(0, -8.5);
    g.lineTo(-3.5, -11.5);
    g.lineTo(-7.8, -9);
    g.closePath();
    g.fillPath();
    g.strokePath();

    if (this.appearance.spots) {
      g.fillStyle(0x663a19, 0.85);
      g.fillCircle(-2.6, -18, 1.6);
      g.fillCircle(2.8, -15.5, 1.5);
      g.fillCircle(-1.2, -13, 1.4);
    }
    return g;
  }

  private buildHead(scene: Phaser.Scene): Phaser.GameObjects.Container {
    const c = scene.add.container(0, -24);
    const g = scene.add.graphics();

    // Wild hair silhouette
    g.fillStyle(this.appearance.hair, 1);
    g.lineStyle(1.6, INK, 1);
    if (this.appearance.longHair) {
      g.fillRoundedRect(-8.5, -11.5, 17, 16, 6);
      g.strokeRoundedRect(-8.5, -11.5, 17, 16, 6);
    } else {
      g.fillCircle(-0.5, -5.5, 8.2);
      g.strokeCircle(-0.5, -5.5, 8.2);
    }

    // Face
    g.fillStyle(this.appearance.skin, 1);
    g.fillCircle(1.2, -4.5, 6.2);
    g.strokeCircle(1.2, -4.5, 6.2);

    // Friendly beard
    if (this.appearance.beard) {
      g.fillStyle(this.appearance.hair, 1);
      g.fillEllipse(1.6, -0.5, 9.5, 5.4);
      g.lineStyle(1.2, INK, 1);
      g.strokeEllipse(1.6, -0.5, 9.5, 5.4);
    }

    // Eyes & nose
    g.fillStyle(0xffffff, 1);
    g.fillCircle(3.6, -5.6, 1.7);
    g.fillCircle(0.2, -5.6, 1.7);
    g.fillStyle(INK, 1);
    g.fillCircle(4.0, -5.6, 0.9);
    g.fillCircle(0.6, -5.6, 0.9);
    g.fillStyle(0xdc9368, 1);
    g.fillCircle(2.4, -3.5, 1.4);

    c.add(g);
    return c;
  }

  setProp(prop: 'none' | 'spear' | 'cup' | 'stick' | 'berry'): void {
    if (this.currentProp === prop) return;
    this.currentProp = prop;
    this.redrawProp();
  }

  private redrawProp(): void {
    const g = this.propGfx;
    g.clear();
    if (this.currentProp === 'spear') {
      g.lineStyle(2.1, 0x6b4423, 1);
      g.beginPath();
      g.moveTo(-4, 14);
      g.lineTo(14, -12);
      g.strokePath();
      g.fillStyle(0xd8d2c5, 1);
      g.lineStyle(1.3, INK, 1);
      g.fillTriangle(12, -14, 19, -18, 16, -9);
      g.strokeTriangle(12, -14, 19, -18, 16, -9);
    } else if (this.currentProp === 'cup') {
      g.fillStyle(0xb9dce6, 1);
      g.lineStyle(1.3, INK, 1);
      g.fillRoundedRect(-1, 8, 6, 6.5, 1.5);
      g.strokeRoundedRect(-1, 8, 6, 6.5, 1.5);
    } else if (this.currentProp === 'stick') {
      g.lineStyle(2, 0x6b4423, 1);
      g.beginPath();
      g.moveTo(0, 9);
      g.lineTo(12, 16);
      g.strokePath();
    } else if (this.currentProp === 'berry') {
      g.fillStyle(0xd9483b, 1);
      g.lineStyle(1.1, INK, 1);
      g.fillCircle(1, 11, 2.8);
      g.strokeCircle(1, 11, 2.8);
    }
  }

  setFacing(dir: number): void {
    this.facing = dir >= 0 ? 1 : -1;
    this.bodyGroup.setScale(this.facing, 1);
  }

  /**
   * Smoothly animates all 2D joints for the current pose (60fps, zero flicker).
   */
  updatePose(pose: RigPose, phase: number, dt: number): void {
    const smooth = Math.min(1, dt * 14);
    let tBL = 0;
    let tFL = 0;
    let tBA = 0;
    let tFA = 0;
    let tBodyY = 0;
    let tBodyRot = 0;
    let tHeadRot = 0;

    this.shiverDrops.setVisible(pose === 'shiver');

    if (pose === 'walk') {
      const s = Math.sin(phase);
      const hop = Math.abs(s);
      tFL = s * 0.62;
      tBL = -s * 0.62;
      tFA = -s * 0.55;
      tBA = s * 0.55;
      tBodyY = -hop * 2.6;
      tBodyRot = s * 0.06;
      tHeadRot = -s * 0.04;
    } else if (pose === 'idle') {
      const b = Math.sin(phase * 0.45);
      tBodyY = -Math.max(0, b) * 0.9;
      tFA = b * 0.08;
      tBA = -b * 0.08;
    } else if (pose === 'drink') {
      const sip = Math.sin(phase * 0.65);
      tBodyY = 5.5;
      tBodyRot = 0.42 + sip * 0.08;
      tFL = -0.55;
      tBL = 0.55;
      tFA = -1.35 - sip * 0.25;
      tBA = 0.35;
      tHeadRot = 0.12 + sip * 0.12;
    } else if (pose === 'pick_fruit') {
      const reach = Math.sin(phase * 0.9);
      tBodyY = -1.5 - Math.max(0, reach) * 1.2;
      tFA = -2.55 - reach * 0.25;
      tBA = -2.2 + reach * 0.25;
      tHeadRot = -0.26;
    } else if (pose === 'shiver') {
      const jit = Math.sin(phase * 3.2);
      tBodyY = 6;
      tBodyRot = jit * 0.07;
      tFL = -0.85;
      tBL = -0.75;
      tFA = -0.65 + jit * 0.1;
      tBA = 0.55 - jit * 0.1;
      tHeadRot = 0.15 + jit * 0.08;
    } else if (pose === 'rest') {
      const b = Math.sin(phase * 0.4);
      tBodyY = 6;
      tFL = -0.75;
      tBL = -0.65;
      tFA = 0.25;
      tBA = -0.2;
      tHeadRot = b * 0.06;
    } else if (pose === 'inspect') {
      const poke = Math.sin(phase * 0.85);
      tBodyY = 2.5;
      tBodyRot = 0.28;
      tFA = -0.6 + poke * 0.28;
      tBA = 0.25;
      tHeadRot = 0.2;
    } else if (pose === 'chat') {
      const g1 = Math.sin(phase * 1.15);
      const g2 = Math.cos(phase * 1.15);
      tFA = -0.95 + g1 * 0.42;
      tBA = -0.55 + g2 * 0.35;
      tHeadRot = g1 * 0.09;
      tBodyY = -Math.abs(g1) * 0.8;
    } else if (pose === 'panic') {
      const s = Math.sin(phase * 1.9);
      const hop = Math.abs(s);
      tFL = s * 0.85;
      tBL = -s * 0.85;
      tFA = -2.65 + s * 0.45;
      tBA = -2.45 - s * 0.45;
      tBodyY = -hop * 3.8;
      tBodyRot = s * 0.14;
      tHeadRot = -s * 0.16;
    } else if (pose === 'celebrate') {
      const hop = Math.abs(Math.sin(phase * 1.4));
      tBodyY = -hop * 6.5;
      tFA = -2.5 + Math.sin(phase * 1.4) * 0.3;
      tBA = -2.5 - Math.sin(phase * 1.4) * 0.3;
      tFL = hop * 0.3;
      tBL = -hop * 0.3;
    } else if (pose === 'collapsed') {
      tBodyY = 6;
      tBodyRot = 1.45;
      tFA = 0.5;
      tBA = -0.4;
    }

    this.blRot = lerp(this.blRot, tBL, smooth);
    this.flRot = lerp(this.flRot, tFL, smooth);
    this.baRot = lerp(this.baRot, tBA, smooth);
    this.faRot = lerp(this.faRot, tFA, smooth);
    this.bodyY = lerp(this.bodyY, tBodyY, smooth);
    this.bodyRot = lerp(this.bodyRot, tBodyRot, smooth);
    this.headRot = lerp(this.headRot, tHeadRot, smooth);

    this.backLeg.setRotation(this.blRot);
    this.frontLeg.setRotation(this.flRot);
    this.backArm.setRotation(this.baRot);
    this.frontArm.setRotation(this.faRot);
    this.bodyGroup.setPosition(
      pose === 'shiver' ? Math.sin(phase * 3.5) * 1.2 : 0,
      this.bodyY
    );
    this.bodyGroup.setRotation(this.bodyRot);
    this.head.setRotation(this.headRot);
  }
}
