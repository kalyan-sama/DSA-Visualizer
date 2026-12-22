//! Cloudflare Workers entry point. Compiled only for `wasm32`.
//!
//! It uses the same Axum router as the local server. Only the entry point
//! differs: Workers call `fetch` instead of binding a TCP port.

use std::sync::Arc;

use tower_service::Service;
use worker::*;

use crate::algorithms::Registry;

#[event(fetch)]
async fn fetch(
    req: HttpRequest,
    _env: Env,
    _ctx: Context,
) -> Result<axum::http::Response<axum::body::Body>> {
    let registry = Arc::new(Registry::with_builtins());
    let mut app = crate::routes::router(registry);
    Ok(app.call(req).await?)
}
