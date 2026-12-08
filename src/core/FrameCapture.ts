import Phaser from 'phaser';
import type { AgentAI } from '../simulation/AgentAI';
import type { WorldStateMachine } from '../simulation/WorldStateMachine';
import { applyCharcoalSketchFilter } from './CharcoalFilter';

export interface FrameCaptureResult {
  id: string;
  cardTextureKey: string;
  dataUrl: string;
  caption: string;
  primaryTag: string;
  capturedTags: string[];
  timestamp: number;
}

/**
 * STRICT "Entity-First" Capture Detection:
 * Reads ONLY the active NPCs and visible world props physically inside the green viewfinder frame.
 * Zero proximity guesswork — empty grass or empty water never advances any branch!
 */
function detectEntitiesStrictlyInsideFrame(
  rect: Phaser.Geom.Rectangle,
  agentAI: AgentAI,
  worldState: WorldStateMachine
): string[] {
  const tags: string[] = [];
  const { fallenLog, leftTree, fishBank, pond, hutSite } = worldState.episode.world;

  // 1. Check active NPCs physically inside the viewfinder rectangle (closest to center first)
  const npcs = agentAI.getNpcsInRect(rect);
  const cx = rect.centerX;
  const cy = rect.centerY;
  npcs.sort(
    (a, b) =>
      Math.hypot(a.x - cx, a.y - 18 - cy) - Math.hypot(b.x - cx, b.y - 18 - cy)
  );

  for (const npc of npcs) {
    const tag = npc.isInLoveChat ? 'tribe_love' : npc.role;
    if (!tags.includes(tag)) {
      tags.push(tag);
    }
  }

  // 2. Check visible interactive props physically inside the viewfinder rectangle
  if (rect.contains(fallenLog.cx, fallenLog.cy)) {
    tags.push(worldState.flags.fire_active ? 'burning_log' : 'fallen_log');
  }

  if (worldState.flags.spear_in_tree && rect.contains(leftTree.x + 14, leftTree.y)) {
    tags.push('spear_in_tree');
  }

  if (worldState.flags.fish_ready && rect.contains(fishBank.x, fishBank.y)) {
    tags.push('fish_ready');
  } else if (worldState.flags.fish_floating && rect.contains(pond.cx + 16, pond.cy)) {
    tags.push('fish_floating');
  }

  if (rect.contains(hutSite.x, hutSite.y)) {
    tags.push('hut_prop');
  }

  // 3. If nothing active was framed, classify cleanly as empty_water or empty_grass
  if (tags.length === 0) {
    const nx = (rect.centerX - pond.cx) / pond.rx;
    const ny = (rect.centerY - pond.cy) / pond.ry;
    tags.push(nx * nx + ny * ny <= 1 ? 'empty_water' : 'empty_grass');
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
    const capturedTags = detectEntitiesStrictlyInsideFrame(frameRect, agentAI, worldState);
    const primaryTag = capturedTags[0] ?? 'empty_grass';
    const caption =
      worldState.previewCaptionForTags(capturedTags) ?? 'A quiet moment in the valley.';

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
        const { cardDataUrl } = applyCharcoalSketchFilter(img, 240);
        captureSeq += 1;
        const id = `sketch_${Date.now()}_${captureSeq}`;
        const cardTextureKey = `card_${id}`;

        const el = new Image();
        el.onload = () => {
          if (!scene.textures.exists(cardTextureKey)) {
            scene.textures.addImage(cardTextureKey, el);
          }
          resolve({
            id,
            cardTextureKey,
            dataUrl: cardDataUrl,
            caption,
            primaryTag,
            capturedTags,
            timestamp: Date.now(),
          });
        };
        el.onerror = () => {
          resolve({
            id,
            cardTextureKey,
            dataUrl: cardDataUrl,
            caption,
            primaryTag,
            capturedTags,
            timestamp: Date.now(),
          });
        };
        el.src = cardDataUrl;
      };

      if (img.complete && img.naturalWidth > 0) finalize();
      else img.onload = finalize;
    });
  });
}
