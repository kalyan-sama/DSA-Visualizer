mod algorithms;
mod error;
mod model;
mod routes;
mod visualizer;

use std::sync::Arc;

use crate::algorithms::Registry;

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
