//! Wire model shared by every algorithm.
//!
//! The JSON shape of these types is the contract between the backend and the
//! frontend. Change them only when all algorithms and all frontend viewers can
//! handle the change.

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// One cell in an array node. `None` in a node's `cells` means "empty slot".
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Cell {
    pub value: i64,
    pub highlight: bool,
}

impl Cell {
    pub fn plain(value: i64) -> Self {
        Cell {
            value,
            highlight: false,
        }
    }
}

/// Visual state of a node. The frontend maps each state to a color.
///
/// - `Normal`: default look.
/// - `Sorted`: final / done (green).
/// - `Active`: the node the algorithm looks at now (yellow).
/// - `Danger`: the node to remove or a failed target (red).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NodeStatus {
    Normal,
    Sorted,
    Active,
    Danger,
}

/// A node drawn by the frontend.
///
/// Arrays and single values use `cells` (a single value is a node with one
/// cell). `x` and `y` are positions in pixels chosen by the backend.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Node {
    pub id: String,
    pub x: i64,
    pub y: i64,
    pub cells: Vec<Option<Cell>>,
    pub status: NodeStatus,
}

/// An edge between two nodes, drawn by the frontend.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Edge {
    pub id: String,
    pub source: String,
    pub target: String,
    /// Visual state of the edge, mapped to a color by the frontend.
    pub status: NodeStatus,
}

/// One frame of the animation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Step {
    pub nodes: Vec<Node>,
    pub edges: Vec<Edge>,
    pub message: String,
}

/// The full response for one algorithm run.
///
/// `input` is the parsed request input, echoed back for debugging. Its shape
/// depends on the algorithm.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StepList {
    pub algorithm: String,
    pub input: Value,
    pub steps: Vec<Step>,
}
