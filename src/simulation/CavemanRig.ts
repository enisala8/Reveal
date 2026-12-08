import Phaser from 'phaser';

// Warm dark-brown map-harmonized contour (replaces harsh black #000000!)
const INK = 0x3a2416;

export type RigPose =
  | 'idle'
  | 'walk'
  | 'drink'
  | 'pick_fruit'
  | 'spear_windup'
  | 'build_hut'
  | 'shiver'
  | 'rest'
  | 'inspect'
  | 'chat'
  | 'love'
  | 'panic'
  | 'celebrate'
  | 'collapsed';

export type RigMood =
  | 'neutral'
  | 'happy'
  | 'surprised'
  | 'angry'
  | 'scared'
  | 'cold'
  | 'love';

export type FurPattern = 'spotted' | 'striped' | 'solid';

export type HeldProp = 'none' | 'spear' | 'cup' | 'stick' | 'berry' | 'wood';

/**
 * Permanent Character Identity (CharacterDNA):
 * Never changes when an NPC switches actions or states.
 */
export interface CharacterDNA {
  skin: number;
  skinShadow: number;
  tunic: number;
  tunicHighlight: number;
  tunicShadow: number;
  furPattern: FurPattern;
  hair: number;
  hairHighlight: number;
  beard: boolean;
  longHair: boolean;
  headband?: number;
  scale?: number;
  defaultProp: HeldProp;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, t);
}

/**
 * Richly Shaded 2.5D Articulated Caveman Rig:
 * - Warm dark-brown contours (#3A2416) harmonizing with the hand-painted diorama
 * - Multi-layer light & shadow shading on skin, fur tunics (spotted/striped/solid), and hair
 * - Permanent CharacterDNA identity
 * - Dynamic facial expressions (neutral, happy, surprised, angry, scared, cold, love)
 * - Full articulated limb poses (walk, drink, pick_fruit, spear_windup, build_hut, chat, love, panic, celebrate)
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
  private faceGfx: Phaser.GameObjects.Graphics;
  private propGfx: Phaser.GameObjects.Graphics;
  private shiverDrops: Phaser.GameObjects.Graphics;

  public readonly dna: CharacterDNA;
  private currentProp: HeldProp;
  private currentMood: RigMood = 'neutral';
  private facing = 1;
  private rigScale: number;

  private blRot = 0;
  private flRot = 0;
  private baRot = 0;
  private faRot = 0;
  private bodyY = 0;
  private bodyRot = 0;
  private headRot = 0;

  constructor(scene: Phaser.Scene, dna: CharacterDNA) {
    this.dna = dna;
    this.currentProp = dna.defaultProp;
    this.rigScale = dna.scale ?? 1.0;

    this.root = scene.add.container(0, 0);

    // Soft warm ground shadow scaled to character size
    this.shadow = scene.add.ellipse(0, 1, 22 * this.rigScale, 7.5 * this.rigScale, 0x261a10, 0.28);

    this.bodyGroup = scene.add.container(0, 0);
    this.bodyGroup.setScale(this.rigScale, this.rigScale);

    this.backLeg = this.buildLeg(scene, -2.5, -11, true);
    this.frontLeg = this.buildLeg(scene, 2.5, -11, false);
    this.backArm = this.buildArm(scene, 4.8, -21, true);
    this.torso = this.buildTorso(scene);
    this.head = this.buildHead(scene);
    this.faceGfx = scene.add.graphics();
    this.head.add(this.faceGfx);
    this.redrawFace('neutral');

    this.frontArm = this.buildArm(scene, -4.8, -21, false);
    this.propGfx = scene.add.graphics();
    this.frontArm.add(this.propGfx);
    this.redrawProp();

    // Cold frost aura + water droplets for shiver pose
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
    const base = darker ? this.dna.skinShadow : this.dna.skin;
    g.fillStyle(base, 1);
    g.lineStyle(1.4, INK, 1);
    g.fillRoundedRect(-2.4, 0, 4.8, 10.5, 2.2);
    g.strokeRoundedRect(-2.4, 0, 4.8, 10.5, 2.2);
    // Subtle sunlit highlight strip on front edge of leg
    if (!darker) {
      g.fillStyle(0xfff1dc, 0.22);
      g.fillRoundedRect(-1.2, 1, 1.8, 7.5, 1);
    }
    g.fillStyle(base, 1);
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
    const base = darker ? this.dna.skinShadow : this.dna.skin;
    g.fillStyle(base, 1);
    g.lineStyle(1.35, INK, 1);
    g.fillRoundedRect(-2.1, -1, 4.2, 11.5, 2);
    g.strokeRoundedRect(-2.1, -1, 4.2, 11.5, 2);
    if (!darker) {
      g.fillStyle(0xfff1dc, 0.22);
      g.fillRoundedRect(-1.1, 0, 1.5, 8.5, 1);
    }
    c.add(g);
    return c;
  }

  private buildTorso(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
    const g = scene.add.graphics();

    // Base tunic shape with jagged prehistoric fur hem
    g.fillStyle(this.dna.tunic, 1);
    g.lineStyle(1.5, INK, 1);
    g.beginPath();
    g.moveTo(-6.4, -23.5);
    g.lineTo(6.4, -23.5);
    g.lineTo(8.0, -8.8);
    g.lineTo(3.8, -11.4);
    g.lineTo(0, -8.4);
    g.lineTo(-3.8, -11.4);
    g.lineTo(-8.0, -8.8);
    g.closePath();
    g.fillPath();

    // Sunlit upper-left tunic highlight + lower-right soft shadow
    g.fillStyle(this.dna.tunicHighlight, 0.42);
    g.fillRoundedRect(-5.4, -22.2, 6.2, 9.5, 2.5);
    g.fillStyle(this.dna.tunicShadow, 0.36);
    g.fillRoundedRect(1.5, -18, 5.2, 8, 2);

    // Distinct fur patterns based on permanent CharacterDNA
    if (this.dna.furPattern === 'spotted') {
      g.fillStyle(0x5c3418, 0.78);
      g.fillCircle(-3.0, -18.5, 1.5);
      g.fillCircle(2.6, -16.2, 1.6);
      g.fillCircle(-1.2, -13.2, 1.4);
      g.fillCircle(4.0, -12.4, 1.2);
    } else if (this.dna.furPattern === 'striped') {
      g.lineStyle(1.5, 0x5c3418, 0.68);
      g.beginPath();
      g.moveTo(-5.5, -19.5);
      g.lineTo(4.5, -17.5);
      g.moveTo(-5.8, -15.5);
      g.lineTo(5.2, -13.8);
      g.strokePath();
    }

    // Leather waist belt
    g.fillStyle(0x6e4322, 1);
    g.fillRect(-6.8, -14.2, 13.6, 2.2);

    // Outer warm brown contour
    g.lineStyle(1.5, INK, 1);
    g.beginPath();
    g.moveTo(-6.4, -23.5);
    g.lineTo(6.4, -23.5);
    g.lineTo(8.0, -8.8);
    g.lineTo(3.8, -11.4);
    g.lineTo(0, -8.4);
    g.lineTo(-3.8, -11.4);
    g.lineTo(-8.0, -8.8);
    g.closePath();
    g.strokePath();

    return g;
  }

  private buildHead(scene: Phaser.Scene): Phaser.GameObjects.Container {
    const c = scene.add.container(0, -24);
    const g = scene.add.graphics();

    // Wild hair base + sunlit crown highlight
    g.fillStyle(this.dna.hair, 1);
    g.lineStyle(1.5, INK, 1);
    if (this.dna.longHair) {
      g.fillRoundedRect(-8.8, -12, 17.6, 16.5, 6.2);
      g.strokeRoundedRect(-8.8, -12, 17.6, 16.5, 6.2);
    } else {
      g.fillCircle(-0.6, -5.8, 8.4);
      g.strokeCircle(-0.6, -5.8, 8.4);
    }
    g.fillStyle(this.dna.hairHighlight, 0.45);
    g.fillEllipse(-2.2, -10.4, 8.4, 3.6);

    // Optional decorative leather headband
    if (this.dna.headband) {
      g.fillStyle(this.dna.headband, 1);
      g.fillRoundedRect(-7.5, -9.8, 15, 2.4, 1);
    }

    // Face with warm cheek shadow
    g.fillStyle(this.dna.skin, 1);
    g.lineStyle(1.4, INK, 1);
    g.fillCircle(1.2, -4.4, 6.3);
    g.strokeCircle(1.2, -4.4, 6.3);
    g.fillStyle(this.dna.skinShadow, 0.28);
    g.fillEllipse(0.6, -0.5, 8, 3.2);

    // Beard (with warm highlight)
    if (this.dna.beard) {
      g.fillStyle(this.dna.hair, 1);
      g.fillEllipse(1.6, -0.3, 9.6, 5.4);
      g.lineStyle(1.2, INK, 1);
      g.strokeEllipse(1.6, -0.3, 9.6, 5.4);
    }

    c.add(g);
    return c;
  }

  setMood(mood: RigMood): void {
    if (this.currentMood === mood) return;
    this.currentMood = mood;
    this.redrawFace(mood);
  }

  private redrawFace(mood: RigMood): void {
    const g = this.faceGfx;
    g.clear();

    // Cheek blush or cold blue tint
    if (mood === 'cold') {
      g.fillStyle(0x7cc4f5, 0.45);
      g.fillCircle(-1.6, -3.2, 2.0);
      g.fillCircle(5.0, -3.2, 2.0);
    } else if (mood === 'happy' || mood === 'love') {
      g.fillStyle(0xe8836b, 0.42);
      g.fillCircle(-1.6, -3.0, 1.9);
      g.fillCircle(5.2, -3.0, 1.9);
    }

    // Eyes
    const eyeR = mood === 'surprised' || mood === 'scared' ? 2.1 : 1.65;
    g.fillStyle(0xfffcf5, 1);
    g.fillCircle(3.8, -5.6, eyeR);
    g.fillCircle(0.2, -5.6, eyeR);
    g.fillStyle(INK, 1);
    const pupilR = mood === 'scared' ? 0.7 : 0.95;
    g.fillCircle(4.1, -5.6, pupilR);
    g.fillCircle(0.5, -5.6, pupilR);

    // Expressive eyebrows
    g.lineStyle(1.3, INK, 1);
    if (mood === 'angry') {
      g.beginPath();
      g.moveTo(-1.2, -8.3);
      g.lineTo(1.5, -7.2);
      g.moveTo(5.6, -8.3);
      g.lineTo(2.8, -7.2);
      g.strokePath();
    } else if (mood === 'surprised' || mood === 'scared') {
      g.beginPath();
      g.moveTo(-1.0, -8.6);
      g.lineTo(1.4, -8.8);
      g.moveTo(2.8, -8.8);
      g.lineTo(5.2, -8.6);
      g.strokePath();
    }

    // Warm nose
    g.fillStyle(0xdc9368, 1);
    g.fillCircle(2.4, -3.6, 1.35);

    // Dynamic mouth
    g.lineStyle(1.2, INK, 1);
    if (mood === 'happy' || mood === 'love') {
      g.beginPath();
      g.arc(2.1, -2.0, 2.1, 0.15, Math.PI - 0.15);
      g.strokePath();
    } else if (mood === 'surprised' || mood === 'scared') {
      g.fillStyle(0x6b281c, 1);
      g.fillCircle(2.1, -1.5, 1.5);
    } else if (mood === 'angry') {
      g.beginPath();
      g.moveTo(0.4, -1.1);
      g.lineTo(3.8, -1.5);
      g.strokePath();
    } else if (mood === 'cold') {
      g.lineStyle(1.2, 0x3b5878, 1);
      g.beginPath();
      g.moveTo(0.3, -1.6);
      g.lineTo(1.4, -1.0);
      g.lineTo(2.5, -1.6);
      g.lineTo(3.6, -1.0);
      g.strokePath();
    }
  }

  setProp(prop: HeldProp): void {
    if (this.currentProp === prop) return;
    this.currentProp = prop;
    this.redrawProp();
  }

  private redrawProp(): void {
    const g = this.propGfx;
    g.clear();
    if (this.currentProp === 'spear') {
      g.lineStyle(2.2, 0x734926, 1);
      g.beginPath();
      g.moveTo(-5, 14);
      g.lineTo(15, -13);
      g.strokePath();
      g.fillStyle(0xdad4c7, 1);
      g.lineStyle(1.3, INK, 1);
      g.fillTriangle(13, -15, 20, -19, 17, -10);
      g.strokeTriangle(13, -15, 20, -19, 17, -10);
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
    } else if (this.currentProp === 'wood') {
      // Carried wooden timber log for hut construction!
      g.fillStyle(0x8a5b32, 1);
      g.lineStyle(1.3, INK, 1);
      g.fillRoundedRect(-4, 6, 16, 5.2, 2);
      g.strokeRoundedRect(-4, 6, 16, 5.2, 2);
    }
  }

  setFacing(dir: number): void {
    this.facing = dir >= 0 ? 1 : -1;
    this.bodyGroup.setScale(this.facing * this.rigScale, this.rigScale);
  }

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
    } else if (pose === 'spear_windup') {
      const wind = Math.sin(phase * 1.1);
      tBodyRot = -0.22 + wind * 0.14;
      tFA = -2.35 + wind * 0.4;
      tBA = 0.45;
      tFL = -0.25;
      tBL = 0.3;
    } else if (pose === 'build_hut') {
      const hammer = Math.sin(phase * 1.6);
      tBodyY = 1.5;
      tBodyRot = 0.24;
      tFA = -1.1 + hammer * 0.65;
      tBA = -0.6 - hammer * 0.25;
      tHeadRot = 0.12;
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
    } else if (pose === 'chat' || pose === 'love') {
      const g1 = Math.sin(phase * 1.15);
      const g2 = Math.cos(phase * 1.15);
      tFA = -0.95 + g1 * 0.42;
      tBA = -0.55 + g2 * 0.35;
      tHeadRot = g1 * 0.09;
      tBodyY = -Math.abs(g1) * (pose === 'love' ? 1.6 : 0.8);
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
      this.bodyY * this.rigScale
    );
    this.bodyGroup.setRotation(this.bodyRot);
    this.head.setRotation(this.headRot);
  }
}
