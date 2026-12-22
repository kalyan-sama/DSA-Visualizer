//! HTTP layer: maps URLs to the algorithm registry.
//!
//! Routes do no algorithm work. They look up the algorithm by name, parse the
//! JSON body, and call `Algorithm::run`.

use std::sync::Arc;

use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::Value;
use tower_http::cors::CorsLayer;

use crate::algorithms::Registry;
use crate::error::ApiError;
use crate::model::StepList;

pub fn router(registry: Arc<Registry>) -> Router {
    Router::new()
        .route("/api/health", get(health))
        .route("/api/{algorithm}", post(run_algorithm))
        // Allow any origin in development. Restrict this before you deploy.
        .layer(CorsLayer::permissive())
        .with_state(registry)
}

async fn health() -> &'static str {
    "ok"
}

/// POST /api/{algorithm} with the algorithm's request JSON.
/// For example POST /api/merge-sort with `{ "array": [5, 2, 9, 1] }`.
/// Returns the full step list. No state is kept on the server.
async fn run_algorithm(
    State(registry): State<Arc<Registry>>,
    Path(name): Path<String>,
    body: Result<Json<Value>, JsonRejection>,
) -> Result<Json<StepList>, ApiError> {
    let algorithm = registry
        .get(&name)
        .ok_or_else(|| ApiError::not_found(format!("unknown algorithm: {name}")))?;

    let Json(input) = body.map_err(|err| ApiError::bad_request(err.body_text()))?;

    Ok(Json(algorithm.run(input)?))
}
