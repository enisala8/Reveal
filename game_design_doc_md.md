# GAME DESIGN DOCUMENT — Chronicles of Humanity (v2.0 — Cultural Waves Edition)

## 1. Core Concept & Inspiration
A mobile-first, episodic 2.5D satirical sandbox game blending the **viral cultural-wave loop** of *We Become What We Behold* with **branching historical outcomes** set in 10,000 BC (and future eras).
Instead of a modern TV screen, the player shapes human history by framing moments and etching them onto each era's dominant **medium** (Cave Wall in 10,000 BC). What the player broadcasts becomes a **cultural trend** across the tribe—visibly transforming NPC behavior, props, atmosphere, and music—leading to 5 distinct branching endings in a **2–3 minute metro-friendly session** (5–6 meaningful snapshots).

## 2. Tech Stack & Architecture
* **Engine & Build:** TypeScript + Phaser 3 + Vite
* **Mobile Packaging:** Capacitor (iOS & Android native build, Haptics, Preferences/Storage)
* **Target Viewport:** Portrait Mobile `390x844` (9:16 aspect ratio, responsive scaling with safe areas)
* **Design Pattern:** Strict **Data-Driven Architecture**. Episode rules, cultural waves, captions, hints, and endings live in JSON (`src/data/episodes/ep01_first_flame.json`).

### Project Directory Structure
```text
/docs/references/     -> Visual reference mockups for art & UI alignment
/public/assets/       -> Pre-rendered 2.5D PNG/WebP backgrounds, transparent character sprites, UI textures
/public/assets/audio/ -> Real royalty-free (CC0) MP3/OGG tracks (`bgm_chill`, `bgm_tension`, `bgm_victory`) & SFX
/src
  /core               -> FrameCapture, AudioManager, HapticsManager, SaveSystem
  /simulation         -> AgentAI (Zone-based steering & actions), CultureWaveManager, EventBus
  /data               -> episodes/ep01_first_flame.json, captions.json, missions.json
  /scenes             -> BootScene, EraSelectScene, GameScene, GalleryScene
  /ui                 -> DynamicHUD, SettingsDrawer, EraTooltip, SnapshotPopup
```

## 3. Art Direction, Collision & Living World Rules
* **No Procedural Character/World Art:** All world elements and characters MUST be warm, hand-painted 2.5D raster PNG/WebP assets matching `docs/references/ref_gameplay_wide.png` (no stick-figure or flat vector shapes).
* **Strict Collision & Y-Sorting:** Pond water, large rocks, tree trunks, fallen log, and cave rock are strictly blocked (non-walkable). NPCs navigate around obstacles with proper Y-depth sorting.
* **6-Zone Homogeneous Distribution (No Clumping):** Divide the walkable map into 6 balanced zones (Upper-Left Log, Upper-Right Cave Front, Center Pond [max 2 NPCs in normal state], Lower-Left Fruit Trees, Lower-Right Meadow, Bottom Path). Each zone has a soft capacity cap so NPCs spread naturally across the entire screen.
* **Edge Entry/Exit Circulation:** NPCs never teleport in/out. They walk onto the map from left, right, and bottom forest paths and occasionally exit off-screen while new villagers walk in.
* **Separation & Anti-Flicker:** NPCs maintain personal space (soft separation force, ~28px) without freezing or flickering. If stuck for >1s, they pick a new open waypoint.

## 4. UI / UX Specification
* **Top HUD (Prehistoric Classic):** Keep the tactile stone-and-parchment top-left `Painted / Death` badge and the circular carved stone `10.000 BC` sun-dial. Tapping `10.000 BC` opens a clean, borderless off-white Era Tooltip.
* **Bottom Bar & Menus (Minimalist Archive Theme):** Reference `docs/references/ref_era_menu.png`. Warm cream `#FAF6EE`, soft border `#D4C7B4`, antique brass accent `#C89B4B`, dark brown outline icons `#2D241E`.
  * Floating cream pill bar at the bottom with 4 crisp SVG icons: `Settings`, `Restart`, `Hint`, `Gallery`.
  * Settings Drawer, Snapshot Caption Bubble, Hint Bubble, and Ending Cards all share this clean cream-brass minimalist style.

## 5. Core Capture, WYSIWYG Cave Wall & Audio
1. **Aim (Touch & Hold):** Slows time to 20% and shows the clean green 4-corner L-bracket viewfinder.
2. **Entity-First Detection (Zero Guessing):** On release, ONLY inspect NPCs/objects physically inside the viewfinder rectangle (`RectangleToRectangle`). Never guess based on proximity to the pond or log.
   * If no active event/anomaly is inside the frame (empty grass, empty water, or plain walking), show a satirical boring caption (*"Boring! Nobody cares about normal people."*) and do **not** advance any cultural wave.
3. **WYSIWYG Cave Wall Broadcast:** Apply a high-contrast charcoal/sepia sketch filter directly to the actual captured canvas region, show it in the centered Snapshot Popup with a witty caption for 2.2s (or tap to skip), then animate it flying onto the upper-right cave wall so the player always sees 100% what they framed.
4. **Dynamic Audio (Real CC0 Tracks):** Never use robotic procedural synth music. Play warm, acoustic royalty-free tracks (`bgm_chill`, crossfade to `bgm_tension` on anger/fear/drought waves, `bgm_victory` on positive endings).

## 6. Episode 1: "10,000 BC — The First Spark" (Cultural Waves)
**Core Loop:** `Living Tribe` -> `Anomaly / Spark` -> `Player Frames It` -> `Cave Wall Broadcast` -> `Tribe Stops & Reacts` -> `Cultural Wave Spreads` -> `Escalation or Pivot` -> `4s Animated Ending`.
* **Pivot Rule:** No bad ending triggers from a single snapshot. Players can always break a negative cultural wave (e.g., Anger or Drought) by framing a contrasting spark (e.g., Love/Sharing or Fire).
* **Ambient Living Events:** Villagers gather fruit from side trees, haul wood to build crude huts, chat with tiny speech/heart bubbles, and skip stones across the pond.

### The 5 Cultural Paths
| Cultural Path | Wave 1 (Trend Begins) | Wave 2 (Escalation) | Wave 3 (Climax & 4s Animated Ending) |
| :--- | :--- | :--- | :--- |
| **1. Children of Fire** *(Victory 1 — Discovery)* | Natural lightning strikes the dry upper-left log (`fire_active`). Player frames a villager admiring or warming up near the flame. | **Curiosity Wave:** Villagers gather safely around the fire; one tries roasting a fish or fruit over the embers. | Framing the cooking/torch moment -> Tribe raises glowing torches and dances in warm golden light: **Age of Fire.** |
| **2. Taboo of the Dark** *(Bad Ending 1 — Fear)* | While `fire_active`, a clumsy villager touches the flame, gets burned, and jumps back in panic. Player frames it. | **Fear Wave:** Tribe backs away from the fire; `bgm_tension` fades in, panic bubbles (`!`, `😱`) appear. | Framing the panicking tribe -> Villagers rush to the pond, haul water, and douse the fire in thick steam: **Return to Darkness.** |
| **3. The First War** *(Bad Ending 2 — Pure WBWBB)* | A villager finds a sharp stick and waves it angrily, or argues over fruit. Player frames it. | **Anger Wave:** Everyone grabs sticks/spears; red-fur and blue-fur groups glare and separate (`bgm_tension`). | Framing the first spear throw/hit (`Death +1` with impact & spirit icon) -> Tribe erupts into chaotic chasing, shouting, and screen shake: **The First Tribal War.** |
| **4. The First Village** *(Victory 2 — Harmony)* | Two villagers share fruit, build a hut together, or show a heart bubble. Player frames it. | **Love & Unity Wave:** Hearts spread across the tribe; tiny tribal children start running playfully and crude huts rise. | Framing the united/building tribe -> Warm sunlight, cheering circle around finished huts: **The First Peaceful Village.** |
| **5. The Great Drought** *(Bad Ending 3 — Greed)* | Player frames a villager greedily drinking at the pond or hoarding fruit. | **Consumption Wave:** A crowd rushes the pond and trees; water level visibly drops halfway, cracked mud appears at edges (`bgm_tension`). | Framing the greedy rush again -> Pond dries completely into cracked mud, thirst bubbles pop, villagers collapse: **The First Famine.** |

## 7. Metro Auto-Save & Progression
* Automatically save active session state (current wave levels, `Painted`/`Death`, `fire_active`, water level, last cave wall sketch, unlocked endings) to `localStorage` / Capacitor Preferences on every snapshot and every 5 seconds.
* Reloading or returning to the app resumes seamlessly from where the player left off. `Restart` resets only the current run while keeping unlocked endings and gallery history.