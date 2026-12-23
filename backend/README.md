# DSA Visualizer Backend

Rust + Axum service. The backend does all algorithm work, builds every
animation frame, and chooses node positions. The frontend only paints the
frames it receives.

## Run

```bash
cd backend
cargo run
```

The server listens on `http://127.0.0.1:8000`. Set `PORT` to change it.
During development the Vite dev server forwards `/api` to this address.

## Test

```bash
cargo test
```

Tests live in `backend/tests/`, one file per algorithm. They use the library
crate (`src/lib.rs`), not private helpers.

## Deploy to Cloudflare Workers

The backend runs on Cloudflare Workers as WebAssembly (Wasm). The Worker uses
the same Axum router as the local server. Only the entry point differs:
`src/worker.rs` is compiled for `wasm32` and `src/main.rs` is used for the
local server.

One-time setup:

```bash
rustup target add wasm32-unknown-unknown
cargo install worker-build
npx wrangler login
```

Deploy from the `backend/` folder:

```bash
cd backend
npx wrangler deploy
```

Wrangler runs the build command in `wrangler.toml`
(`worker-build --release`) and uploads the Worker. The command prints the
Worker URL, for example
`https://dsa-visualizer-backend.<your-subdomain>.workers.dev`.

Check it:

```bash
curl https://dsa-visualizer-backend.<your-subdomain>.workers.dev/api/health
```

The response is `ok`. Then set `VITE_API_URL` in the frontend to this URL (see
`../frontend/README.md`).

Test the Worker runtime locally:

```bash
npx wrangler dev
```

Notes:

- The Worker allows all origins (CORS) so the Pages frontend can call it.
- Server state is not used. Each request has the full input, so the Worker
  needs no database or storage.

## Folder layout

```
backend/
├── README.md
├── Cargo.toml
├── wrangler.toml               # Cloudflare Workers config and build command
├── tests/                      # integration tests, one file per algorithm
│   ├── merge_sort.rs
│   ├── quick_sort.rs
│   ├── insertion_sort.rs
│   ├── bst.rs
│   ├── stack.rs
│   ├── queue.rs
│   ├── linked_list.rs
│   ├── linear_search.rs
│   ├── binary_search.rs
│   └── dijkstra.rs
└── src/
    ├── main.rs                 # local server entry point: bind port
    ├── worker.rs               # Cloudflare Workers entry point (wasm32 only)
    ├── lib.rs                  # library crate: exposes modules to tests
    ├── routes.rs               # HTTP layer: health check + algorithm dispatch
    ├── error.rs                # ApiError -> { "error": "message" } JSON response
    ├── model.rs                # wire model shared by all algorithms
    ├── visualizer.rs           # shared step builder (snapshot pattern)
    └── algorithms/
        ├── mod.rs              # Algorithm trait, Registry, shared input checks
        ├── merge_sort.rs       # one file per algorithm
        ├── quick_sort.rs
        ├── insertion_sort.rs
        ├── bst.rs
        ├── stack.rs
        ├── queue.rs
        ├── linked_list.rs
        ├── linear_search.rs
        ├── binary_search.rs
        └── dijkstra.rs
```

## Layers and patterns

Data flows in one direction:

```
HTTP request -> routes.rs -> Registry -> Algorithm::run -> Visualizer -> StepList JSON
```

- **Wire model (`model.rs`)** is the JSON contract with the frontend:
  `Step { nodes, edges, pointers?, message }` inside `StepList`. All algorithms share it.
  `pointers` is optional and holds labelled markers on array indexes (for example L, M, H).
  Optional visual extras on nodes and edges: `Node.scale` (size multiplier) and
  `Edge.flow` (`{ from, to }` directed marker for dotted traversal lines).
- **Step builder (`visualizer.rs`)** is the snapshot pattern. An algorithm
  changes nodes and edges, then calls `snapshot(message)`. Each snapshot is
  one frame. `Visualizer` also assigns node IDs and stores positions.
- **Algorithm trait (`algorithms/mod.rs`)** separates algorithm logic from
  HTTP. Routes know only the trait.
- **Registry (`algorithms/mod.rs`)** maps a name to an algorithm.
  `POST /api/{name}` looks up the name in the registry.
- **Errors (`error.rs`)** give one JSON shape for all failures:
  `{ "error": "message" }`. Use `ApiError::bad_request` for bad input and
  `ApiError::not_found` for an unknown algorithm.

### API

| Method | Path                  | Body                                                                 | Response        |
| ------ | --------------------- | -------------------------------------------------------------------- | --------------- |
| GET    | `/api/health`         | -                                                                    | `ok`            |
| POST   | `/api/merge-sort`     | `{ "array": [5, 2, 9, 1] }`                                          | `StepList` JSON |
| POST   | `/api/quick-sort`     | `{ "array": [5, 2, 9, 1] }`                                          | `StepList` JSON |
| POST   | `/api/insertion-sort` | `{ "array": [5, 2, 9, 1] }`                                          | `StepList` JSON |
| POST   | `/api/bst`            | `{ "values": [50, 20, 60], "operation": { "type": "insert", "value": 30 } }` | `StepList` JSON |
| POST   | `/api/stack`          | `{ "items": ["a"], "operation": { "type": "push", "value": "b" } }` | `StepList` JSON |
| POST   | `/api/queue`          | `{ "items": ["a"], "operation": { "type": "enqueue", "value": "b" } }` | `StepList` JSON |
| POST   | `/api/linked-list`    | `{ "items": ["a", "b"], "operation": { "type": "insertAt", "value": "c", "index": 1 } }` | `StepList` JSON |
| POST   | `/api/linear-search`  | `{ "array": [4, 2, 9], "key": 9 }`                                    | `StepList` JSON |
| POST   | `/api/binary-search`  | `{ "array": [1, 3, 5, 7, 9], "key": 7 }`                              | `StepList` JSON |
| POST   | `/api/dijkstra`       | `{ "nodes": ["A", "B"], "edges": [{ "source": "A", "target": "B", "weight": 4 }], "start": "A" }` | `StepList` JSON |

Stack, queue, and linked list details:

- `items` is the full structure in order: stack bottom to top, queue front to rear,
  linked list head to tail. `operation` is optional; omit it or send `null` to
  only draw the structure.
- Operations: stack `push` / `pop` / `clear`; queue `enqueue` / `dequeue` /
  `clear`; linked list `insertHead` / `insertTail` / `insertAt` / `deleteHead` /
  `deleteTail` / `deleteAt` (index ops take `index`).
- Limits: stack and queue 20 items, linked list 15 items. Invalid operations
  return 400 with a message.
- The client sends the new `items` list on the next request. Text items use
  `Cell.label`; numeric cells omit `label`.

Search details:

- `array` must not be empty and at most `MAX_ARRAY_SIZE` items. `key` is a number.
- Binary search returns 400 if the array is not sorted.

BST details:

- `values` is the tree in insertion order. Duplicates are ignored, and an
  empty list is allowed. Limit: `MAX_ARRAY_SIZE` items.
- `operation` is optional. Use `null` or leave it out to only draw the tree.
  Types: `insert`, `search`, `delete`, each with a `value`.
- The server keeps no state. After an insert or delete, the client updates
  its `values` list for the next request.
- Edge objects also carry a `status`, so the frontend can color traversed
  edges. Algorithms that do not use it send `normal`.

Dijkstra details:

- The graph is undirected and weighted. `nodes` holds unique node names
  (up to 15), `edges` holds `source`, `target`, and `weight` (0 or more, up to
  40 edges), and `start` must be in `nodes`.
- Self loops are rejected with 400. The server places nodes with a small
  force-directed layout (connected nodes pull together, all nodes push apart),
  so the picture depends on the graph and is not a fixed circle.
- Each node shows its name and, when known, its best distance as a second cell.
  Weighted edges carry `weight` in the step JSON. The final step message lists
  every distance and the unreachable nodes.
- Optional visual fields used by this algorithm:
  - `Node.scale`: size multiplier; the current node uses `1.4`.
  - `Edge.flow` (`{ from, to }` with node IDs): the checked edge. The frontend
    draws a moving dotted line from `from` to `to`.
  - Each step checks the edges of the current node one by one. A node that gets
    a better distance only updates its distance cell, nothing moves.
  - After all edges are checked, the node with the smallest distance is picked.
    That node moves toward the current node, the other unvisited nodes move a
    bit farther away, and its best edge turns green. So movement and the green
    edge happen once per pick, not during each comparison.

The server keeps no state. Each request contains the full input.

### Rules for algorithms

- Do not keep state on the server. All state lives in the request.
- Validate input first. Use `validate_array` for arrays (not empty, at most
  `MAX_ARRAY_SIZE`).
- Every visual change ends with `snapshot(message)`. A step message describes
  what happens in that frame.
- Give each node a unique ID from `Visualizer`. Do not use values as IDs,
  because values can repeat.
- The backend chooses node positions (`x`, `y`) and semantic node status
  (`Normal`, `Sorted`, `Active`, `Danger`). The frontend maps status to colors.
- Keep the visual state of a node in `cells`. A single value is a node with
  one cell (`add_value_node`).

## Add a new algorithm

1. Create `src/algorithms/<name>.rs`.
2. Define a unit struct and a request type.
3. Implement `Algorithm` for the struct: set `name()` and parse + validate in
   `run()`.
4. Build steps with `Visualizer`, then call `into_step_list`.
5. Register the struct in `Registry::with_builtins` in `src/algorithms/mod.rs`.
6. Add a frontend component that calls `POST /api/<name>` and paints `steps`.

Template:

```rust
use serde::Deserialize;
use serde_json::Value;

use crate::algorithms::{parse_input, validate_array, Algorithm};
use crate::error::ApiError;
use crate::model::{NodeStatus, StepList};
use crate::visualizer::Visualizer;

pub struct MyAlgorithm;

#[derive(Debug, Deserialize)]
pub struct MyRequest {
    pub array: Vec<i64>,
}

impl Algorithm for MyAlgorithm {
    fn name(&self) -> &'static str {
        "my-algorithm"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: MyRequest = parse_input(input)?;
        validate_array(&req.array)?;
        Ok(generate(&req.array))
    }
}

pub fn generate(input: &[i64]) -> StepList {
    let mut vis = Visualizer::new();
    let node_id = vis.add_value_node(input[0], 0, 0);
    vis.snapshot("Start");
    vis.set_status(&node_id, NodeStatus::Sorted);
    vis.snapshot("Done");
    // Echo the parsed input or the raw JSON input.
    vis.into_step_list("my-algorithm", serde_json::json!(input))
}
```

Add the registration line:

```rust
registry.register(my_algorithm::MyAlgorithm);
```

Example: `POST /api/my-algorithm` with `{ "array": [3] }` returns
`StepList` with the two steps from `generate`.

## Extending the wire model

Add a field or enum value only when an algorithm needs it. Keep it optional or
backward compatible so old frontend viewers keep working. For example, graph
algorithms can add an optional edge weight field later.
