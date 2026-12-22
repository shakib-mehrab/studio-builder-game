# Studio Builder

A cozy 3D browser game: design the studio of your dreams for any creative job, shop for furniture and gear, drag it into your room, and share it with friends.

**Play it:** https://studio-builder-game.vercel.app

## Play

```powershell
pnpm install
pnpm dev
```

Open http://localhost:5173. To make a version you can host anywhere (GitHub Pages, Netlify, Cloudflare Pages, all free):

```powershell
pnpm build
```

The `dist` folder is the whole game.

## What's in it

- **12 creative jobs:** YouTuber, Software Engineer, Architect, Researcher, Music Producer, Artist, Writer, Podcaster, Photographer, Game Developer, Fashion Designer, Streamer. Each one has its own starter kit, screen content, neon sign and gear that clients ask for.
- **Room setup:** 4 room sizes (or any size with sliders), 6 style presets, wall colors, wall looks and floors.
- **Store:** about 75 items in 6 categories, all built in code. Items unlock as you level up.
- **Building:** drag and drop from the store, move items around, turn them, recolor them, copy, sell and undo. Things on a desk move with the desk. Wall items snap to walls, and the walls nearest the camera hide so you can see in.
- **Credits:** you start with 1,500. You earn more from:
  - ⚡ Create! sessions (a 20-second mini-game)
  - 🎯 Client goals
  - 🎁 A daily gift with a streak
  - 💌 Fans, who pay you based on your vibe (even while you're away)
  - Level-ups and 18 badges
  - Selling items
  - Liking other studios
- **Vibe score:** rates your studio on gear, work spot, comfort, lighting, nature and personality, and gives you tips.
- **Social:**
  - Share links that hold the whole studio (no server needed)
  - Share buttons for X, Facebook, WhatsApp, Reddit, LinkedIn and Telegram, plus picture download and the phone share menu
  - A Gallery of showcase studios and your friends' studios, where you can like and remix them
  - 🤝 Live co-building: send an invite link and build together in real time. You see each other's cursors and get chat and quick reactions.
- Day and night, photo mode, spinning tour, top view, chill music and sound effects, and a layout that works on phones.

## Tech (all free and open source)

- [Three.js](https://threejs.org) for the 3D
- [Vite](https://vite.dev) for building
- [PeerJS](https://peerjs.com) for live co-building. It is peer-to-peer and uses the free PeerJS cloud broker.
- Inter and JetBrains Mono fonts via Fontsource, Lucide line icons (dark editor-style interface)
- N8AO ambient occlusion and procedural PBR textures (wood grain, fabric, brushed metal, tile and plaster relief)
- three-gpu-pathtracer for the photoreal Render mode (sparkles button in the tool strip)

There are no image or model files. Models, textures and sounds are all made in code. Progress saves in the browser (localStorage).

## Project map

| Path | What it does |
| --- | --- |
| `src/main.js` | App controller: HUD, screens, visiting, live mode, undo |
| `src/engine/world.js` | 3D room, walls, lighting, day/night, placement and collision rules |
| `src/engine/interaction.js` | Drag & drop, selecting, moving, rotating |
| `src/data/catalog.js` | Every store item and its 3D model |
| `src/data/professions.js` | Jobs, room sizes, themes |
| `src/game/game.js` | Credits, XP, goals, badges, daily gift, saving |
| `src/game/score.js` | Vibe score |
| `src/game/minigame.js` | The Create! mini-game |
| `src/net/share.js`, `src/net/live.js` | Share links, live co-building |

## 3D models

22 detailed furniture, plant and decor models come from [Poly Haven](https://polyhaven.com/models) (CC0, no credit required). They live in `public/models/` (about 43 MB, 1k textures) and are listed in `src/data/models.js`. Items without a model use the code-built shapes in `src/data/catalog.js`, which also show while a model is still loading.
