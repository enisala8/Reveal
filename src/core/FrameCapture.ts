import Phaser from 'phaser';
import captionsData from '../data/captions.json';
import type { AgentAI } from '../simulation/AgentAI';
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
  timestamp: number;
}

const captionCursor: Record<string, number> = {};

const TAG_TO_ACTION_CAPTION: Record<string, string> = {
  water_drinker: 'drinking',
  shivering_wet: 'shivering',
  spear_hunter: 'waving_spear',
  spear_in_tree: 'waving_spear',
  fallen_log: 'inspecting_log',
  burning_log: 'inspecting_log',
  log_observer: 'inspecting_log',
  fish_thrower: 'skipping_stone',
  pond_fish: 'skipping_stone',
  chatting_pair: 'chatting',
  cave_observer: 'admiring_wall',
  cave_wall: 'admiring_wall',
  wandering_villager: 'picking_fruit',
};

function pickFallbackCaption(tag: string): string {
  const map = captionsData.byAction as Record<string, string[]>;
  const actionKey = TAG_TO_ACTION_CAPTION[tag] ?? 'boring';
  const pool = map[actionKey] ?? map.boring;
  const idx = captionCursor[actionKey] ?? 0;
  captionCursor[actionKey] = (idx + 1) % pool.length;
  return pool[idx];
}

function detectCapturedTags(
  rect: Phaser.Geom.Rectangle,
  agentAI: AgentAI,
  worldState: WorldStateMachine
): string[] {
  const tags: string[] = [];
  const episode = worldState.episode;
  const { caveWall, fallenLog, pond, leftTree, fishBank } = episode.world;

  // 1. Active NPCs inside frame (sorted closest to center first)
  const capturedNpcs = agentAI.getNpcsInRect(rect);
  const cx = rect.centerX;
  const cy = rect.centerY;
  capturedNpcs.sort(
    (a, b) => Math.hypot(a.x - cx, a.y - 18 - cy) - Math.hypot(b.x - cx, b.y - 18 - cy)
  );
  for (const npc of capturedNpcs) {
    if (!tags.includes(npc.role)) {
      tags.push(npc.role);
    }
  }

  // 2. Dynamic world landmarks & active branch props
  const distLog = Math.hypot(rect.centerX - fallenLog.cx, rect.centerY - fallenLog.cy);
  if (distLog < fallenLog.rx + 28) {
    tags.push(worldState.flags.tree_burning ? 'burning_log' : 'fallen_log');
  }

  if (worldState.flags.spear_in_tree) {
    const distTree = Math.hypot(rect.centerX - leftTree.x, rect.centerY - leftTree.y);
    if (distTree < 76) {
      tags.push('spear_in_tree');
    }
  }

  if (worldState.flags.fish_roasted || worldState.flags.fish_on_bank) {
    const distFish = Math.hypot(rect.centerX - fishBank.x, rect.centerY - fishBank.y);
    if (distFish < 62) {
      tags.push(worldState.flags.fish_roasted ? 'roasted_fish' : 'fish_bank');
    }
  }

  const distPond = Math.hypot(
    (rect.centerX - pond.cx) / pond.rx,
    (rect.centerY - pond.cy) / pond.ry
  );
  if (distPond < 1.05) {
    tags.push('pond_fish');
  }

  const wallRect = new Phaser.Geom.Rectangle(
    caveWall.x,
    caveWall.y,
    caveWall.width,
    caveWall.height
  );
  if (Phaser.Geom.Intersects.RectangleToRectangle(rect, wallRect)) {
    tags.push('cave_wall');
  }

  if (tags.length === 0) {
    tags.push('boring');
  }

  return tags;
}

let captureSeq = 0;

export function captureWorldFrame(
  scene: Phaser.Scene,
  frameRect: Phaser.Geom.Rectangle,
  agentAI: AgentAI,
  worldState: WorldStateMachine,
  setOverlayHidden: (hidden: boolean) => void
): Promise<FrameCaptureResult> {
  return new Promise((resolve) => {
    const capturedTags = detectCapturedTags(frameRect, agentAI, worldState);
    const primaryTag = capturedTags[0] ?? 'boring';
    const branchCaption = worldState.previewCaptionForTags(capturedTags);
    const caption = branchCaption ?? pickFallbackCaption(primaryTag);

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
            primaryTag,
            capturedTags,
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
