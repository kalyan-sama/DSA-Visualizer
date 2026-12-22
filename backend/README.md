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

## Folder layout

```
backend/
├── README.md
├── tests/                      # integration tests, one file per algorithm
│   ├── merge_sort.rs
│   └── bst.rs
└── src/
    ├── main.rs                 # entry point: build registry and router, bind port
    ├── lib.rs                  # library crate: exposes modules to tests
    ├── routes.rs               # HTTP layer: health check + algorithm dispatch
    ├── error.rs                # ApiError -> { "error": "message" } JSON response
    ├── model.rs                # wire model shared by all algorithms
    ├── visualizer.rs           # shared step builder (snapshot pattern)
    └── algorithms/
        ├── mod.rs              # Algorithm trait, Registry, shared input checks
        ├── merge_sort.rs       # one file per algorithm
        └── bst.rs
```

## Layers and patterns

Data flows in one direction:

```
HTTP request -> routes.rs -> Registry -> Algorithm::run -> Visualizer -> StepList JSON
```

- **Wire model (`model.rs`)** is the JSON contract with the frontend:
  `Step { nodes, edges, message }` inside `StepList`. All algorithms share it.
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

| Method | Path              | Body                                                                 | Response        |
| ------ | ----------------- | -------------------------------------------------------------------- | --------------- |
| GET    | `/api/health`     | -                                                                    | `ok`            |
| POST   | `/api/merge-sort` | `{ "array": [5, 2, 9, 1] }`                                          | `StepList` JSON |
| POST   | `/api/bst`        | `{ "values": [50, 20, 60], "operation": { "type": "insert", "value": 30 } }` | `StepList` JSON |

BST details:

- `values` is the tree in insertion order. Duplicates are ignored, and an
  empty list is allowed. Limit: `MAX_ARRAY_SIZE` items.
- `operation` is optional. Use `null` or leave it out to only draw the tree.
  Types: `insert`, `search`, `delete`, each with a `value`.
- The server keeps no state. After an insert or delete, the client updates
  its `values` list for the next request.
- Edge objects also carry a `status`, so the frontend can color traversed
  edges. Algorithms that do not use it send `normal`.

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
