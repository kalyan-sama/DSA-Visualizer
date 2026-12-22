//! Shared step builder used by every visual algorithm.
//!
//! An algorithm changes a `Visualizer` while it runs. Every change ends with a
//! `snapshot` call, which stores the full visual state as one frame. The
//! frontend receives these frames and only paints them.

use serde_json::Value;

use crate::model::{Cell, Edge, Node, NodeStatus, Pointer, Step, StepList};

/// Collects the visual state and saves a snapshot after every change.
pub struct Visualizer {
    nodes: Vec<Node>,
    edges: Vec<Edge>,
    pointers: Vec<Pointer>,
    steps: Vec<Step>,
    next_id: usize,
}

impl Visualizer {
    pub fn new() -> Self {
        Visualizer {
            nodes: Vec::new(),
            edges: Vec::new(),
            pointers: Vec::new(),
            steps: Vec::new(),
            next_id: 1,
        }
    }

    /// Save the current state as one frame of the animation.
    pub fn snapshot(&mut self, message: impl Into<String>) {
        self.steps.push(Step {
            nodes: self.nodes.clone(),
            edges: self.edges.clone(),
            pointers: self.pointers.clone(),
            message: message.into(),
        });
    }

    /// Replace the labelled markers of the next frames.
    pub fn set_pointers(&mut self, pointers: Vec<(&str, usize)>) {
        self.pointers = pointers
            .into_iter()
            .map(|(label, index)| Pointer {
                label: label.to_string(),
                index,
            })
            .collect();
    }

    /// Add a node with several cells (for example one array).
    /// The node ID is unique and stays stable for later lookups.
    pub fn add_node(&mut self, cells: Vec<Option<Cell>>, x: i64, y: i64) -> String {
        let id = self.next_id.to_string();
        self.next_id += 1;
        self.nodes.push(Node {
            id: id.clone(),
            x,
            y,
            cells,
            status: NodeStatus::Normal,
        });
        id
    }

    /// Add a node with one value (for trees, graphs, and other single-value nodes).
    pub fn add_value_node(&mut self, value: i64, x: i64, y: i64) -> String {
        self.add_node(vec![Some(Cell::plain(value))], x, y)
    }

    /// Add a node that shows one text value (for stacks, queues, linked lists).
    pub fn add_text_node(&mut self, label: impl Into<String>, x: i64, y: i64) -> String {
        self.add_node(vec![Some(Cell::text(label))], x, y)
    }

    pub fn add_edge(&mut self, source: &str, target: &str) {
        self.edges.push(Edge {
            id: format!("{source}-{target}"),
            source: source.to_string(),
            target: target.to_string(),
            status: NodeStatus::Normal,
        });
    }

    /// Remove every edge. Nodes keep their state.
    pub fn clear_edges(&mut self) {
        self.edges.clear();
    }

    /// Move a node to a new position.
    pub fn set_position(&mut self, id: &str, x: i64, y: i64) {
        let node = self.node_mut(id);
        node.x = x;
        node.y = y;
    }

    /// Set the status of the edge from `source` to `target`, if it exists.
    pub fn set_edge_status(&mut self, source: &str, target: &str, status: NodeStatus) {
        if let Some(edge) = self
            .edges
            .iter_mut()
            .find(|edge| edge.source == source && edge.target == target)
        {
            edge.status = status;
        }
    }

    /// Return every node and edge to the default look.
    pub fn reset_statuses(&mut self) {
        for node in self.nodes.iter_mut() {
            node.status = NodeStatus::Normal;
            for cell in node.cells.iter_mut().flatten() {
                cell.highlight = false;
            }
        }
        for edge in self.edges.iter_mut() {
            edge.status = NodeStatus::Normal;
        }
    }

    pub fn remove_node(&mut self, id: &str) {
        self.nodes.retain(|node| node.id != id);
        self.edges.retain(|edge| edge.source != id && edge.target != id);
    }

    #[allow(dead_code)] // Part of the shared builder for algorithms that read nodes.
    pub fn node(&self, id: &str) -> &Node {
        self.nodes
            .iter()
            .find(|node| node.id == id)
            .expect("node must exist")
    }

    pub fn node_mut(&mut self, id: &str) -> &mut Node {
        self.nodes
            .iter_mut()
            .find(|node| node.id == id)
            .expect("node must exist")
    }

    /// Mark one cell of a node and clear the highlight on the other cells.
    pub fn highlight(&mut self, id: &str, index: usize) {
        let node = self.node_mut(id);
        for (i, cell) in node.cells.iter_mut().enumerate() {
            if let Some(cell) = cell {
                cell.highlight = i == index;
            }
        }
    }

    pub fn clear_highlights(&mut self, id: &str) {
        let node = self.node_mut(id);
        for cell in node.cells.iter_mut().flatten() {
            cell.highlight = false;
        }
    }

    pub fn set_status(&mut self, id: &str, status: NodeStatus) {
        self.node_mut(id).status = status;
    }

    /// Set the cells of a node. Use `None` for an empty slot.
    pub fn set_cells(&mut self, id: &str, cells: Vec<Option<Cell>>) {
        self.node_mut(id).cells = cells;
    }

    /// Finish the run and build the response.
    pub fn into_step_list(self, algorithm: &str, input: Value) -> StepList {
        StepList {
            algorithm: algorithm.to_string(),
            input,
            steps: self.steps,
        }
    }
}

/// Format values like `5, 2, 9, 1` for step messages.
pub fn format_array(values: &[i64]) -> String {
    values
        .iter()
        .map(|v| v.to_string())
        .collect::<Vec<_>>()
        .join(", ")
}
