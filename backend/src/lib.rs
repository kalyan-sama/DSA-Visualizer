pub mod algorithms;
pub mod error;
pub mod model;
pub mod routes;
pub mod visualizer;

#[cfg(target_arch = "wasm32")]
pub mod worker;
