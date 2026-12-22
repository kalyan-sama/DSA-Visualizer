#[cfg(not(target_arch = "wasm32"))]
use std::sync::Arc;

#[cfg(not(target_arch = "wasm32"))]
use dsa_visualizer_backend::algorithms::Registry;
#[cfg(not(target_arch = "wasm32"))]
use dsa_visualizer_backend::routes;

#[cfg(not(target_arch = "wasm32"))]
#[tokio::main]
async fn main() {
    let registry = Arc::new(Registry::with_builtins());
    let app = routes::router(registry);

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|value| value.parse().ok())
        .filter(|&port| port != 0)
        .unwrap_or(8000);
    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], port));

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind the port");
    println!("backend listening on http://{addr}");
    axum::serve(listener, app)
        .await
        .expect("server stopped with an error");
}

// The wasm build uses `worker.rs` as its entry point. Keep a dummy main so
// the binary target still compiles on wasm32.
#[cfg(target_arch = "wasm32")]
fn main() {}
