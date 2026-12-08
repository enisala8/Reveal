import Phaser from 'phaser';
import captionsData from '../data/captions.json';
import {
  isActionInteresting,
  type AgentAI,
  type NpcActionType,
} from '../simulation/AgentAI';
import type { WorldStateMachine } from '../simulation/WorldStateMachine';
import { applyCharcoalSketchFilter } from './CharcoalFilter';

export interface FrameCaptureResult {
  id: string;
  cardTextureKey: string;
  wallTextureKey: string;
  dataUrl: string;
  caption: string;
  primaryTag: string;
  capturedTags: string[];
  isInteresting: boolean;
  timestamp: number;
}

const captionCursor: Record<string, number> = {};

const ACTION_TO_BRANCH_TAG: Partial<Record<NpcActionType, string>> = {
  drinking: 'water_drinker',
  shivering: 'shivering_wet',
  night_cold: 'shivering_wet',
  waving_spear: 'spear_hunter',
  carrying_wood: 'hut_builder',
  inspecting_log: 'log_observer',
  skipping_stone: 'fish_thrower',
  chatting: 'chatting_pair',
  in_love: 'in_love',
  art_critic: 'cave_observer',
  admiring_wall: 'cave_observer',
  picking_fruit: 'wandering_villager',
  berry_thief: 'wandering_villager',
};

function pickCaptionForAction(actionKey: string): string {
  const map = captionsData.byAction as Record<string, string[]>;
  const pool = map[actionKey] ?? map.boring;
  const idx = captionCursor[actionKey] ?? 0;
  captionCursor[actionKey] = (idx + 1) % pool.length;
  return pool[idx];
}

/**
 * STRICT Zero-Guessing Entity-First Detection:
 * - ZERO proximity/zone guessing (empty pond water NEVER reads as fish; empty grass NEVER reads as log).
 * - Checks ONLY active NPCs intersecting `frameRect` via `RectangleToRectangle` (reading live `currentAction`),
 *   plus ONLY visibly spawned active event props (burning fire on log, spear visibly stuck in tree, visible fish).
 * - If nothing interesting is inside the frame (empty grass, empty water, plain walking/idle),
 *   returns `isInteresting: false`, `capturedTags: []`, and a witty "boring" caption with ZERO story trigger.
 */
function detectFramedEntities(
  rect: Phaser.Geom.Rectangle,
  agentAI: AgentAI,
  worldState: WorldStateMachine
): { primaryAction: string; capturedTags: string[]; isInteresting: boolean } {
  const capturedTags: string[] = [];
  const cx = rect.centerX;
  const cy = rect.centerY;

  // 1. Check live NPCs strictly intersecting the green viewfinder via RectangleToRectangle
  const npcs = agentAI.getNpcsInRect(rect);
  npcs.sort((a, b) => Math.hypot(a.x - cx, a.y - 19 - cy) - Math.hypot(b.x - cx, b.y - 19 - cy));

  const interestingNpcs = npcs.filter((n) => isActionInteresting(n.currentAction));
  let primaryAction = 'boring';

  for (const npc of interestingNpcs) {
    if (primaryAction === 'boring') {
      primaryAction = npc.currentAction;
    }
    const branchTag = ACTION_TO_BRANCH_TAG[npc.currentAction];
    if (branchTag && !capturedTags.includes(branchTag)) {
      capturedTags.push(branchTag);
    }
  }

  // 2. Check visibly spawned active world props + painted cave wall (meta!) via RectangleToRectangle
  const { fallenLog, leftTree, fishBank, pond, caveWall, campfire } = worldState.episode.world;

  if (worldState.painted > 0 && primaryAction === 'boring') {
    const wallRect = new Phaser.Geom.Rectangle(caveWall.x, caveWall.y, caveWall.width, caveWall.height);
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, wallRect)) {
      primaryAction = 'cave_wall_meta';
    }
  }

  // Generous hitbox for burning log / campfire so framing fire ALWAYS triggers reliably!
  if (worldState.flags.tree_burning) {
    const fireRect = new Phaser.Geom.Rectangle(fallenLog.cx - 48, fallenLog.cy - 48, 96, 86);
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, fireRect)) {
      if (!capturedTags.includes('burning_log')) capturedTags.push('burning_log');
      if (primaryAction === 'boring') primaryAction = 'burning_fire';
    }
  } else {
    // Even before lightning strikes, framing the dry fallen log directly sparks curiosity about it!
    const logRect = new Phaser.Geom.Rectangle(fallenLog.cx - 38, fallenLog.cy - 22, 76, 46);
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, logRect)) {
      if (!capturedTags.includes('fallen_log')) capturedTags.push('fallen_log');
      if (primaryAction === 'boring') primaryAction = 'inspecting_log';
    }
  }

  if (worldState.flags.campfire_lit) {
    const campRect = new Phaser.Geom.Rectangle(campfire.x - 44, campfire.y - 44, 88, 84);
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, campRect)) {
      if (!capturedTags.includes('burning_log')) capturedTags.push('burning_log');
      if (primaryAction === 'boring') primaryAction = 'burning_fire';
    }
  }

  if (worldState.flags.spear_in_tree) {
    const spearRect = new Phaser.Geom.Rectangle(leftTree.x - 8, leftTree.y - 30, 52, 48);
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, spearRect)) {
      if (!capturedTags.includes('spear_in_tree')) capturedTags.push('spear_in_tree');
      if (primaryAction === 'boring') primaryAction = 'waving_spear';
    }
  }

  if (worldState.flags.fish_roasted || worldState.flags.fish_on_bank) {
    const fishRect = new Phaser.Geom.Rectangle(fishBank.x - 28, fishBank.y - 26, 56, 52);
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, fishRect)) {
      const fTag = worldState.flags.fish_roasted ? 'roasted_fish' : 'fish_bank';
      if (!capturedTags.includes(fTag)) capturedTags.push(fTag);
      if (primaryAction === 'boring') primaryAction = 'skipping_stone';
    }
  } else if (worldState.flags.fish_floating) {
    const floatRect = new Phaser.Geom.Rectangle(pond.cx - 12, pond.cy - 20, 52, 40);
    if (Phaser.Geom.Intersects.RectangleToRectangle(rect, floatRect)) {
      if (!capturedTags.includes('pond_fish')) capturedTags.push('pond_fish');
      if (primaryAction === 'boring') primaryAction = 'skipping_stone';
    }
  }

  const isInteresting = capturedTags.length > 0;
  return {
    primaryAction,
    capturedTags,
    isInteresting,
  };
}

let captureSeq = 0;

/**
 * Captures the real live pixels inside the green viewfinder (WYSIWYG),
 * runs the high-contrast charcoal/ochre filter, and executes strict Entity-First detection.
 */
export function captureWorldFrame(
  scene: Phaser.Scene,
  frameRect: Phaser.Geom.Rectangle,
  agentAI: AgentAI,
  worldState: WorldStateMachine,
  setOverlayHidden: (hidden: boolean) => void
): Promise<FrameCaptureResult> {
  return new Promise((resolve) => {
    const detection = detectFramedEntities(frameRect, agentAI, worldState);
    const branchCaption = detection.isInteresting
      ? worldState.previewCaptionForTags(detection.capturedTags)
      : null;
    const caption = branchCaption ?? pickCaptionForAction(detection.primaryAction);

    const canvas = scene.game.canvas;
    const scaleX = canvas.width / scene.scale.width;
    const scaleY = canvas.height / scene.scale.height;

    const sx = Math.max(0, Math.round(frameRect.x * scaleX));
    const sy = Math.max(0, Math.round(frameRect.y * scaleY));
    const sw = Math.max(8, Math.min(canvas.width - sx, Math.round(frameRect.width * scaleX)));
    const sh = Math.max(8, Math.min(canvas.height - sy, Math.round(frameRect.height * scaleY)));

    setOverlayHidden(true);

    scene.game.renderer.snapshotArea(sx, sy, sw, sh, (imageObj) => {
      setOverlayHidden(false);

      const img = imageObj as HTMLImageElement;
      const finalize = () => {
        const { cardDataUrl, wallDataUrl } = applyCharcoalSketchFilter(img, 240);
        captureSeq += 1;
        const id = `sketch_${Date.now()}_${captureSeq}`;
        const cardTextureKey = `card_${id}`;
        const wallTextureKey = `wall_${id}`;

        const loadTex = (key: string, dataUrl: string): Promise<void> =>
          new Promise((res) => {
            const el = new Image();
            el.onload = () => {
              if (!scene.textures.exists(key)) {
                scene.textures.addImage(key, el);
              }
              res();
            };
            el.onerror = () => res();
            el.src = dataUrl;
          });

        void Promise.all([
          loadTex(cardTextureKey, cardDataUrl),
          loadTex(wallTextureKey, wallDataUrl),
        ]).then(() => {
          resolve({
            id,
            cardTextureKey,
            wallTextureKey,
            dataUrl: cardDataUrl,
            caption,
            primaryTag: detection.primaryAction,
            capturedTags: detection.capturedTags,
            isInteresting: detection.isInteresting,
            timestamp: Date.now(),
          });
        });
      };

      if (img.complete && img.naturalWidth > 0) {
        finalize();
      } else {
        img.onload = finalize;
      }
    });
  });
}
