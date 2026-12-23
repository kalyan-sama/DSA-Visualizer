# DSA Visualizer Frontend

React + TypeScript + Vite app. It draws data structure and algorithm steps.
The Rust backend does all algorithm work and sends a list of steps. This app
only paints the steps.

## Folder layout

```
frontend/
├── index.html
├── package.json
├── vite.config.ts          # Vite config; /api proxy to the local backend
├── public/
│   └── utils/              # code and explanation files shown in the popup
└── src/
    ├── main.tsx
    ├── App.tsx             # visualizer picker and list of visualizers
    ├── App.css
    ├── api/
    │   └── steps.ts        # API types, backend URL and fetchSteps()
    └── components/
        ├── stackVisualizer.tsx
        ├── QueueVisualizer.tsx
        ├── LinkedListVisualizer.tsx
        ├── mergeSortVisualizer.tsx
        ├── quickSortVisualizer.tsx
        ├── insertionSortVisualizer.tsx
        ├── LinearSearchVisualizer.tsx
        ├── binarySearchVisualizer.tsx
        ├── BST.tsx
        ├── Dijkstra.tsx
        └── popup.tsx
```

## Run locally

Start the backend first (see `../backend/README.md`). Then:

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. In development Vite forwards `/api` to
`http://127.0.0.1:8000`.

## Backend URL

`VITE_API_URL` sets the backend base URL. Leave it empty in development to use
the Vite proxy. For production, set it to the deployed Worker URL:

```bash
VITE_API_URL=https://dsa-visualizer-backend.<your-subdomain>.workers.dev
```

Create a `.env` file in `frontend/` for local builds, or set the variable in
the Cloudflare Pages project settings (see below). Trailing slashes are
ignored.

## Build

```bash
npm run build
```

The output goes to `frontend/dist`.

## Deploy to Cloudflare Pages

### Automatic deploy on push

The Pages project is connected to the Git repository. The frontend now lives
in `frontend/`, so update the Pages project **once** in the Cloudflare
dashboard:

1. Open **Workers & Pages** -> your Pages project -> **Settings** ->
   **Build & deployments**.
2. Set **Root directory** to `frontend`.
3. Set **Build command** to `npm run build`.
4. Set **Build output directory** to `dist`.
5. Add an environment variable `VITE_API_URL` with the Worker URL of the
   backend.
6. Save.

After that, every push to your branch builds and deploys the frontend again
as before.

### Manual deploy

```bash
cd frontend
npm run build
npx wrangler pages deploy dist --project-name <your-pages-project-name>
```

Run `npx wrangler login` once before the first manual deploy.
