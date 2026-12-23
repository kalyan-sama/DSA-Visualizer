# DSA Visualizer

Interactive visualizer for data structures and algorithms. It shows each
algorithm one step at a time, with a short message that explains the step.

Visualizers:

- Stack
- Queue
- Linked List
- Merge Sort
- Quick Sort
- Insertion Sort
- Linear Search
- Binary Search
- Binary Search Tree
- Dijkstra (weighted graph)

## How it works

The project has two parts:

- **Frontend** (`frontend/`): React + TypeScript + Vite. It sends the input to
  the backend and paints the steps it gets back.
- **Backend** (`backend/`): Rust + Axum. It validates the input, runs the
  algorithm, chooses node positions and builds the step list. The server keeps
  no state; each request contains the full input.

```
HTTP request -> routes -> Registry -> Algorithm::run -> Visualizer -> StepList JSON
```

The frontend is deployed on Cloudflare Pages. The backend runs on Cloudflare
Workers as WebAssembly (Wasm). It can also run locally as a normal Rust server.

## Project layout

```
.
├── README.md
├── frontend/          # React app (see frontend/README.md)
└── backend/           # Rust service (see backend/README.md)
```

## Run locally

Backend:

```bash
cd backend
cargo run
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Deploy

- Frontend (Cloudflare Pages): see `frontend/README.md`.
- Backend (Cloudflare Workers): see `backend/README.md`.
