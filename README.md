# Berlin Wanderlust: Real-time P2P Photo Gallery

A distributed, peer-to-peer photo gallery. Add a photo on one device and see it appear on others in real time. Built with IPFS (network/storage), OrbitDB (shared DB), and a modern browser UI.

## Features
- Real-time sync across browsers/devices (no central server for data)
- Camera capture and local upload (WebP conversion)
- Tagging and search
- Minimalist, responsive UI
- Dockerized static app
- Connects to a local go-ipfs daemon for robust networking

## Architecture
See docs/architecture-diagram.png.

Core flow:
Browser App -> go-ipfs (local API 5001)
go-ipfs <-> IPFS Network (P2P + pubsub)
OrbitDB (shared DB) replicates entries via IPFS
Other browser instances auto-update

## Quick Start (Docker)
1. Build
   docker build -t berlin-wanderlust-app .
2. Run
   docker run -d -p 8080:80 --name berlin-app berlin-wanderlust-app
3. Open http://localhost:8080

## Multi-Peer Sync (Recommended)
Each device/VM runs a local go-ipfs daemon. The browser app connects to it.

1. Install go-ipfs and init:
   ipfs init
2. Enable CORS for your app origin (edit ~/.ipfs/config API.HTTPHeaders):
   - Access-Control-Allow-Origin: ["http://localhost:8080","http://127.0.0.1:8080"]
   - Access-Control-Allow-Methods: ["GET","POST"]
   - Access-Control-Allow-Headers: ["Authorization","Content-Type"]
   - Access-Control-Allow-Credentials: ["true"]
3. Start daemon:
   ipfs daemon --enable-pubsub-experiment
4. Open the app. Repeat on other machines/VMs.

Detailed steps: docs/setup-ipfs.md

## Development
- index.html, style.css, script.js (vanilla JS)
- Architecture: IPFS (network/storage), OrbitDB (shared log store)
- Seed demo images in /images

## Tech Stack
- JavaScript (ES6+), HTML5, CSS3
- IPFS (go-ipfs daemon + ipfs-core client)
- OrbitDB
- Docker + Nginx

## Why Decentralized?
No central DB. Data lives in the P2P network. Peers replicate records via OrbitDB.

## License
MIT (see LICENSE)