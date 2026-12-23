//! Wire model shared by every algorithm.
//!
//! The JSON shape of these types is the contract between the backend and the
//! frontend. Change them only when all algorithms and all frontend viewers can
//! handle the change.

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// One cell in a node. `None` in a node's `cells` means "empty slot".
///
/// `label` is optional text (for stacks, queues, linked lists). When it is
/// present the frontend shows the label instead of the number.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Cell {
    pub value: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    pub highlight: bool,
    /// True for the cell the algorithm selected or moved (for example the
    /// value merge sort copies into the parent array).
    #[serde(default)]
    pub selected: bool,
    /// True after the algorithm has used this cell (for example a value that
    /// merge sort already copied into the parent array). The frontend shows
    /// used cells in a dull shade.
    #[serde(default)]
    pub consumed: bool,
}

impl Cell {
    pub fn plain(value: i64) -> Self {
        Cell {
            value,
            label: None,
            highlight: false,
            selected: false,
            consumed: false,
        }
    }

    /// Text cell for items that are strings, for example a stack item.
    pub fn text(label: impl Into<String>) -> Self {
        Cell {
            value: 0,
            label: Some(label.into()),
            highlight: false,
            selected: false,
            consumed: false,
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
    /// Optional size multiplier (1.0 is the default size). Graph algorithms
    /// use it to make the current node larger.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scale: Option<f32>,
}

/// Directed marker on an edge. The frontend draws a dotted line that moves
/// from node `from` to node `to` (both are node IDs).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EdgeFlow {
    pub from: String,
    pub to: String,
}

/// An edge between two nodes, drawn by the frontend.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Edge {
    pub id: String,
    pub source: String,
    pub target: String,
    /// Visual state of the edge, mapped to a color by the frontend.
    pub status: NodeStatus,
    /// Optional edge weight for weighted graphs (for example Dijkstra).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weight: Option<i64>,
    /// Optional directed flow marker (for example the edge Dijkstra checks now).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flow: Option<EdgeFlow>,
}

/// A labelled marker on one item of a visual (for example L, M, H in binary
/// search). `index` is the position in the input array.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pointer {
    pub label: String,
    pub index: usize,
}

/// One frame of the animation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Step {
    pub nodes: Vec<Node>,
    pub edges: Vec<Edge>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pointers: Vec<Pointer>,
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
