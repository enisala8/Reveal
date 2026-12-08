# GAME DESIGN DOCUMENT — Chronicles of Humanity (Working Title)

## 1. Core Concept & Inspiration
A mobile-first, episodic 2.5D satirical puzzle/sandbox game inspired by *We Become What We Behold*.
Instead of a modern TV screen, the player shapes human history across eras by framing and broadcasting moments onto each era's dominant **medium** (Cave Wall in 10,000 BC, Temple Hieroglyphs in 3,000 BC, Printing Press in 1800 AD, TV/Feed in 2000 AD). What the player frames becomes viral among the population, triggering branching chain reactions that lead to either **Historical Breakthroughs (Victory Endings)** or **Disasters (Fail Endings)**.

## 2. Tech Stack & Architecture
- **Engine & Build:** TypeScript + Phaser 3 + Vite
- **Mobile Packaging:** Capacitor (iOS & Android native build, Haptics, Preferences/Storage)
- **Target Viewport:** Portrait Mobile `390x844` (9:16 aspect ratio, responsive scaling with safe areas)
- **Design Pattern:** Strict **Data-Driven Architecture**. Episode maps, themes, captions, hints, and branching state machines live in JSON (`src/data/episodes/ep01_first_flame.json`), never hardcoded in scene logic.

### Project Directory Structure
    /docs/references/     -> Visual reference mockups for art & UI alignment
    /public/assets/       -> Pre-rendered 2.5D PNG/WebP backgrounds, transparent character sprites, UI textures
    /src
      /core               -> FrameCapture, CharcoalFilter, AudioManager, HapticsManager, SaveSystem
      /simulation         -> AgentAI (NPC steering & actions), WorldStateMachine, EventBus
      /data               -> episodes/ep01_first_flame.json, captions.json, missions.json
      /scenes             -> BootScene, HomeScene, EraSelectScene, GameScene, GalleryScene
      /ui                 -> DynamicHUD, SettingsDrawer, EraTooltip, SnapshotPopup

## 3. Art Direction, Asset Rules & Camera Framing
- **CRITICAL ASSET RULE (No Procedural Art):** Do NOT use procedural Canvas/Graphics vector shapes for the final game world, characters, or HUD. All visual elements MUST be real **raster PNG/WebP assets** matching the hand-painted 2.5D diorama quality in `docs/references/ref_gameplay_wide.png`.
- **World Style:** Rich, warm, sunlit **pre-rendered 2.5D diorama**. Static high-res WebP/PNG background map (`bg_ep01_empty.png` with no characters or UI baked in) layered with transparent 2D animated character sprites, soft ground shadows, and lightweight particle effects (water ripples, rain/drips, fire, smoke, lightning).
- **Camera Framing:** Fixed single-screen portrait view (NO panning/scrolling) zoomed out ~25% wider than close-up so all 4 map zones are clearly visible simultaneously without overlapping:
  1. **Center:** Blue pond with lily pads, rocks, fish, and generous shoreline space for up to 8 characters.
  2. **Upper-Left:** Fallen hollow tree log & dry grass (lightning/fire zone).
  3. **Lower Meadow:** Open grassy clearing for walking, stick/spear throwing, and crowd movement.
  4. **Upper-Right:** Prominent rocky cave wall serving as the live broadcast screen.

## 4. UI / UX Specification (Unified Minimalist Archive UI)
All UI surfaces across the entire game (`Era Selection`, in-game top HUD badges, floating bottom action pill, slide-up Settings Drawer, `10.000 BC` Era Tooltip, Snapshot Caption Card, Smart Hint Bubble, Gallery Modal, and Ending Overlays) share a **single unified Minimalist Archive UI theme** matching `docs/references/ref_era_menu.png`:

### Design Tokens (`src/ui/theme.ts`)
- **Card / Panel Surface:** `#FAF6EE` (slightly translucent with soft ambient shadow on floating in-game bars)
- **Secondary Surface:** `#EAE2D3`
- **Border & Radii:** `1.5px solid #D4C7B4`, corner radius `14px–16px` (floating pill `28px`)
- **Active / Accent Color:** Muted antique brass gold `#C89B4B` (active buttons, Play, Victory badges)
- **Typography & Icons:** Deep espresso `#2D241E`, muted taupe subtext `#6E5F4E`, crisp thin-line minimalist icons

### A. Meta Menus (Era Selection & Archive)
- Reference: `docs/references/ref_era_menu.png`
- Warm cream `#FAF6EE` background, uncluttered spacing.
- Rotating antique brass/stone circular time-wheel dial (`10.000 BC`, `3.000 BC`, `1200 AD`, `1800 AD`, `1920 AD`, `2000 AD`).
- 3-column episode card grid (unlocked card in full color; locked eras as muted monochrome relief icons).
- Clean bottom navigation bar: `Episodes`, `Missions`, `Shop`, `Gallery`.

### B. In-Game HUD (Compact Minimalist Archive)
- **Top-Left Badge:** Compact `#FAF6EE` pill with `1.5px #D4C7B4` hairline border, minimal antique-gold painter emblem, and live counters (`Painted: X`, `Death: Y`).
- **Top-Center Era Badge:** Compact cream-and-brass `10.000 BC` pill/medallion with subtle thin-line sun icon.
  - **Tap Interaction (`ref_era_tooltip.png`):** Opens a **completely borderless, soft-shadow off-white translucent speech bubble** directly below the badge displaying short era lore + spoiler-free goal (*"THE COLD DAWN — Nights are freezing and the tribe lives by instinct. Goal: Spark their love for the first flame."*). Auto-fades after 4.5s or dismisses immediately on tap anywhere. Pulses gently once at level start.
- **Bottom Action Bar:** Slim floating cream pill (`#FAF6EE`, `1.5px #D4C7B4` border, soft shadow) hovering slightly above the bottom edge with **4 borderless thin-line icons**: `Settings`, `Restart`, `Hint`, `Gallery`.
  - **Settings Drawer:** Tapping `Settings` smoothly slides up a matching `#FAF6EE` minimalist drawer containing antique-gold toggles (`Sound`, `Music`, `Haptics`), secondary `#EAE2D3` buttons (`Main Menu`, `How to Play`), and an antique-gold `Resume` button.

## 5. Core Gameplay Loop (Capture & Broadcast)
1. **Aim (Touch & Hold):** Pressing and holding anywhere on the playfield slows game time to **20% (slow-motion)** and spawns a clean **green 4-corner L-bracket viewfinder** (no plus signs) following the finger.
2. **Capture (Release):** Releasing triggers light haptic feedback, a charcoal-sketch sound effect, and captures whatever active character/event is inside the frame.
3. **Snapshot Popup (`ref_snapshot_popup.png`):**
   - Background dims behind a translucent dark overlay.
   - A floating square card appears in the center showing a **monochrome charcoal cave-sketch** of the captured subject.
   - Directly beneath it, a **minimalist, borderless off-white pill bubble** displays a witty, context-aware caption (e.g., *"Did you want to remind them to drink 2 liters of water a day?"*).
4. **Broadcast to Cave Wall:** After 2.2 seconds (or tap to skip), the card shrinks and flies onto the **Upper-Right Cave Wall**, etching itself into the rock. Nearby NPCs turn toward the cave wall, display reaction icons, and shift their behavior according to the State Machine.

## 6. Episode 1: "First Flame" (10,000 BC) — Branching State Machine
**Initial State:** 1 character drinks at the pond. Once the player takes their first snapshot (or after 4 seconds), 10–12 villagers spawn across the map and autonomously perform Stage 1 ambient behaviors.
**Pivot Rule:** The player can shift focus between branches at any time by framing a different Stage 1/2 event. Repeatedly framing an active branch escalates it to the next stage.

### The 5 Branches
| Branch | Stage 1 (Discovery) | Stage 2 (Escalation) | Stage 3 (Climax) | Final Ending |
| :--- | :--- | :--- | :--- | :--- |
| **1. Spear / Chaos** | A villager finds a sharp stick and tosses it into the air. | Another villager grabs the stick and throws it into a tree, where it sticks. | Someone pulls the stick out of the tree and throws it at another person, hitting them. | **Chaos (Bad Ending 1):** Tribe fights and kills each other; `Death` counter climbs rapidly. |
| **2. Lightning / Fear** | A tree falls in the upper-left zone. | Lightning strikes the fallen tree; it begins burning slowly. *(Key Crossroad Flag: `tree_burning = true`)* | A curious villager approaches too closely and falls into the fire. | **Pyrophobia (Bad Ending 2):** Tribe panics, fetches water from the pond, and extinguishes the fire. |
| **3. Wet / Warmth** | A villager slips into the pond, climbs out soaking wet, and sits on a rock. | The wet villager shivers from the cold. | **Crossroad Condition (`tree_burning == true`):** Framing the shivering villager (or both together) makes a woman walk to the burning tree, warm up, and dry off. | **First Flame — Warmth (Victory 1):** Tribe loves fire, takes glowing embers, and builds a new campfire. |
| **4. Fish / Cooking** | A villager throws a stone into the pond, hitting a fish; the fish floats to the surface. | Someone picks up the fish and places it on the bank. 5 seconds later, lightning strikes right next to the fish. | The lightning's heat roasts the fish (appetizing steam rises). | **First Flame — Feast (Victory 2):** A villager tastes the cooked fish, loves it, and the tribe embraces fire. |
| **5. Water / Drought** | 2 villagers gather to drink at the pond. | Drinking villagers increase to 4. | Drinking villagers increase to 8; the pond completely dries up into cracked mud. | **Drought (Bad Ending 3):** Thirst speech bubbles pop above heads; villagers collapse and die. |

### Hint System (Lightbulb Button)
Inspects the player's unlocked endings and current world flags, then displays a subtle, non-spoiler clue in the same minimalist off-white bubble (e.g., if `tree_burning` is active and Victory 1 is locked: *"Someone shivering by the water might appreciate a little warmth..."*).

## 7. Persistence & Progression
- Save unlocked endings per episode (`ep01_endings: [1..5]`), best `Painted` count, `Death` count, and mission progress in local storage (Capacitor Preferences / `localStorage` fallback).
- Unlock Episode 2 (`3,000 BC`) once at least 1 Victory Ending is achieved in Episode 1.