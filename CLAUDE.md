# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

"Christchindlis Guetzli-Jagd": a Swiss-Christmas maze-chase browser game (the Christchindli eats Guetzli, Zimtsterne turn the snowmen into prey) with a global leaderboard, deployed to a k3s homelab in namespace `santa`. Two independent parts:

- **Frontend** (repo root): static `index.html` (markup + inline CSS, responsive layout incl. touch d-pad) and `game.js` (all game logic, vanilla JS rendering to a `<canvas>` — no framework, no build step). Served by an unprivileged nginx image on port 8080.
- **Backend** (`backend/`): single-file Go stdlib HTTP server (`main.go`, no third-party deps) storing the leaderboard in `/app/data/rankings.json` (PVC-mounted in k8s).

`classic/` holds separate games linked from the main page via the hub `classic/index.html` (tiles for every game; game back links point to `../`). Each game is a self-contained `index.html` + `game.js` with local high scores only (no leaderboard): `schneeballschlacht/` (fixed shooter, destructible snow forts), `schlittespur/` (light-trail duel vs. bots or 2 players; bot AI in `botThink` uses flood-fill area), `gschaenkli-turm/` (one-tap stacking), `guetzli-memory/` (pairs, solo or 2 players, DOM cards), `schlittelbahn/` (endless downhill dodge), `chugle-match/` (match-3 with level goals), `schneeballwurf/` (slingshot with a small AABB impulse physics; `LEVELS` items are auto-stacked by `buildLevel`). The newer five share `classic/shared/kit.js` (storage, Web Audio sounds, overlays, `fitCanvas`) and `classic/shared/games.css`. `save/` and `game.js.backup` are older snapshots — not used; don't edit them.

## Commands

There are no tests or linters.

```bash
# Frontend locally: any static server works, e.g.
python3 -m http.server 8000          # then open http://localhost:8000
make docker-build && make docker-run # nginx image on http://localhost:8081

# Backend locally (note: writes to /app/data, which must be creatable)
make backend-run                     # go run main.go, port 8080 or $PORT
curl http://localhost:8080/api/scores

# Build/push/deploy (docker.io/bigg01/*, kubectl against current context)
make all            # frontend: build, push, pin digest, apply deployment/, scale to 2
make backend-all    # backend: build, push, pin digest, apply backend deployment+svc
make full-deploy    # both
make scale REPLICAS=n / make backend-scale REPLICAS=n
```

Talos deploy: `make full-deploy KUBECONFIG=/home/guo/myprojects/myproxmox/ansible_prox/.talos/talos-proxmox10/kubeconfig` (namespace `santa`; backend PVC uses StorageClass `proxmox-data-ext4`; ghcr.io packages must be public or the pods hit ImagePullBackOff).

Deploy targets record the pushed image digest in `image_digest.txt` / `backend/image_digest.txt` and `sed` it into `deployment/*.yaml`, so those files change after a deploy.

## Architecture notes

- **API**: `GET /api/scores` (top 10), `POST /api/scores` (`{"name","score","level"}`), `POST /api/scores/reset`, `GET /api/health`. Rankings are held in memory behind a mutex and rewritten to JSON on every change. Because storage is a single RWO file, the backend must stay at 1 replica for consistent data.
- **Routing**: `deployment/ingress.yaml` sends `/api` (Prefix, no rewrite) to `santa-backend` and `/` to the frontend service, so backend routes must keep the `/api` prefix. Ingress controller is Traefik (`ingressClassName: traefik`), host `xmas.apps.g01.talos.local`. Deploy target is a Talos cluster: pass `KUBECONFIG=`/`KUBE_CONTEXT=` to make.
- **Frontend → backend**: `Leaderboard.candidates` in `game.js` (same-origin `/api` first, then hardcoded hosts); the first one whose `/health` answers is used. The classic/ games do not talk to the backend.
- **Game structure (`game.js`)**: the maze is the `MAZE` string array (`#` wall, `.` Guetzli, `o` Zimtstern, `-` door, `G` snowmen workshop, `P` start; rows open at both edges wrap as tunnels). Changing it requires keeping `DOOR_EXIT`, `HOUSE_CENTER`, `GIFT_TILE` and the `SNOWMEN[].start` tiles consistent. Movers use tile coords plus progress `p` toward the next tile and only turn at tile centers (`advance`). Game flow is the `game.state` machine (`title → ready → play → dying/clear → over`) driven by `update(dt)` with fixed 1/120 s substeps; `render()` draws from a pre-rendered maze layer rebuilt on resize.
- **Difficulty** tuning lives at the top of `game.js`: `chindliSpeed`/`snowmanSpeed`, `frightSeconds`, `MODE_SCHEDULE`, release delays in `resetPositions`.
- **Cache busting**: `index.html` loads `game.js?v=...` — bump that query string when changing `game.js` so browsers pick up the new version.
- The root `Dockerfile` copies the entire repo into the nginx html dir (there is no `.dockerignore`).
