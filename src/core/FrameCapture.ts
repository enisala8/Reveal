import Phaser from 'phaser';
import captionsData from '../data/captions.json';
import type { AgentAI } from '../simulation/AgentAI';
import type { EpisodeConfig } from '../simulation/WorldStateMachine';
import { applyCharcoalSketchFilter } from './CharcoalFilter';

export interface FrameCaptureResult {
  id: string;
  cardTextureKey: string;
  wallTextureKey: string;
  dataUrl: string;
  caption: string;
  primaryTag: string;
  timestamp: number;
}

const captionCursor: Record<string, number> = {};

function pickCaption(tag: string): string {
  const map = captionsData.byTag as Record<string, string[]>;
  const pool = map[tag] ?? map.fallback;
  const idx = captionCursor[tag] ?? 0;
  captionCursor[tag] = (idx + 1) % pool.length;
  return pool[idx];
}

function detectPrimaryTag(
  rect: Phaser.Geom.Rectangle,
  agentAI: AgentAI,
  episode: EpisodeConfig
): string {
  const capturedNpcs = agentAI.getNpcsInRect(rect);

  if (capturedNpcs.length >= 3) {
    return 'crowd';
  }

  if (capturedNpcs.length > 0) {
    // Prefer closest NPC to viewfinder center
    const cx = rect.centerX;
    const cy = rect.centerY;
    capturedNpcs.sort((a, b) => Math.hypot(a.x - cx, a.y - 14 - cy) - Math.hypot(b.x - cx, b.y - 14 - cy));
    return capturedNpcs[0].role;
  }

  // Check world landmarks if no NPCs were framed
  const { caveWall, fallenLog, pond } = episode.world;
  const wallRect = new Phaser.Geom.Rectangle(caveWall.x, caveWall.y, caveWall.width, caveWall.height);
  if (Phaser.Geom.Intersects.RectangleToRectangle(rect, wallRect)) {
    return 'cave_wall';
  }

  const distLog = Math.hypot(rect.centerX - fallenLog.cx, rect.centerY - fallenLog.cy);
  if (distLog < fallenLog.rx + 18) {
    return 'fallen_log';
  }

  const distPond = Math.hypot(
    (rect.centerX - pond.cx) / pond.rx,
    (rect.centerY - pond.cy) / pond.ry
  );
  if (distPond < 1.05) {
    return 'pond_fish';
  }

  return 'fallback';
}

let captureSeq = 0;

/**
 * Captures the live game world pixels inside the given logical frame rectangle,
 * temporarily hiding HUD/viewfinder layers for a single clean render pass,
 * then applies the monochrome charcoal sketch filter.
 */
export function captureWorldFrame(
  scene: Phaser.Scene,
  frameRect: Phaser.Geom.Rectangle,
  agentAI: AgentAI,
  episode: EpisodeConfig,
  setOverlayHidden: (hidden: boolean) => void
): Promise<FrameCaptureResult> {
  return new Promise((resolve) => {
    const primaryTag = detectPrimaryTag(frameRect, agentAI, episode);
    const caption = pickCaption(primaryTag);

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
