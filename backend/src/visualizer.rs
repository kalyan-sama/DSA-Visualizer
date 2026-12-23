//! Shared step builder used by every visual algorithm.
//!
//! An algorithm changes a `Visualizer` while it runs. Every change ends with a
//! `snapshot` call, which stores the full visual state as one frame. The
//! frontend receives these frames and only paints them.

use serde_json::Value;

use crate::model::{Cell, Edge, EdgeFlow, Node, NodeStatus, Pointer, Step, StepList};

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
            scale: None,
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
        self.push_edge(source, target, None);
    }

    /// Add an edge with a weight (for weighted graphs).
    pub fn add_weighted_edge(&mut self, source: &str, target: &str, weight: i64) {
        self.push_edge(source, target, Some(weight));
    }

    fn push_edge(&mut self, source: &str, target: &str, weight: Option<i64>) {
        self.edges.push(Edge {
            id: format!("{source}-{target}"),
            source: source.to_string(),
            target: target.to_string(),
            status: NodeStatus::Normal,
            weight,
            flow: None,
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

    /// Draw a node larger or smaller than the default size (`1.0`).
    pub fn set_scale(&mut self, id: &str, scale: f32) {
        self.node_mut(id).scale = Some(scale);
    }

    /// Return a node to the default size.
    pub fn clear_scale(&mut self, id: &str) {
        self.node_mut(id).scale = None;
    }

    /// Mark the edge between `a` and `b` so its flow moves from `from` to `to`.
    /// `a` and `b` are node IDs, `from` and `to` are node IDs too.
    pub fn set_edge_flow(&mut self, a: &str, b: &str, from: &str, to: &str) {
        let edge = self.edge_mut(a, b);
        edge.flow = Some(EdgeFlow {
            from: from.to_string(),
            to: to.to_string(),
        });
    }

    /// Remove the flow marker from the edge between `a` and `b`.
    pub fn clear_edge_flow(&mut self, a: &str, b: &str) {
        self.edge_mut(a, b).flow = None;
    }

    fn edge_mut(&mut self, a: &str, b: &str) -> &mut Edge {
        self.edges
            .iter_mut()
            .find(|edge| {
                (edge.source == a && edge.target == b) || (edge.source == b && edge.target == a)
            })
            .expect("edge must exist")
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
            node.scale = None;
            for cell in node.cells.iter_mut().flatten() {
                cell.highlight = false;
                cell.selected = false;
                cell.consumed = false;
            }
        }
        for edge in self.edges.iter_mut() {
            edge.status = NodeStatus::Normal;
            edge.flow = None;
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

    /// Mark one cell as selected and clear the other selected marks on the node.
    pub fn select(&mut self, id: &str, index: usize) {
        let node = self.node_mut(id);
        for (i, cell) in node.cells.iter_mut().enumerate() {
            if let Some(cell) = cell {
                cell.selected = i == index;
            }
        }
    }

    pub fn clear_selected(&mut self, id: &str) {
        let node = self.node_mut(id);
        for cell in node.cells.iter_mut().flatten() {
            cell.selected = false;
        }
    }

    /// Mark one cell as used. Used cells stay dull in later steps.
    pub fn consume(&mut self, id: &str, index: usize) {
        let node = self.node_mut(id);
        if let Some(Some(cell)) = node.cells.get_mut(index) {
            cell.consumed = true;
        }
    }

    pub fn clear_consumed(&mut self, id: &str) {
        let node = self.node_mut(id);
        for cell in node.cells.iter_mut().flatten() {
            cell.consumed = false;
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

/// Wrap a text value in quotes for step messages, for example `"apple"`.
/// The frontend styles quoted text as a value chip.
pub fn format_value(value: &str) -> String {
    format!("\"{}\"", value.replace('"', "'"))
}

/// `1 item` or `3 items`, for step messages.
pub fn format_count(count: usize) -> String {
    if count == 1 {
        "1 item".to_string()
    } else {
        format!("{count} items")
    }
}
