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
```text
/docs/references/     -> Visual reference mockups for art & UI alignment
/src
  /core               -> FrameCapture, CharcoalFilter, AudioManager, HapticsManager, SaveSystem
  /simulation         -> AgentAI (NPC steering & actions), WorldStateMachine, EventBus
  /data               -> episodes/ep01_first_flame.json, captions.json, missions.json
  /scenes             -> BootScene, HomeScene, EraSelectScene, GameScene, GalleryScene
  /ui                 -> DynamicHUD, SettingsDrawer, EraTooltip, SnapshotPopup
  /assets             -> Pre-rendered 2.5D backgrounds, character sprites, UI textures