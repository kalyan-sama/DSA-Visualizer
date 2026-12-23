//! Binary search tree: insert, search, and delete.
//!
//! The server keeps no state. Each request sends the tree as the list of
//! values in insertion order, plus one optional operation. An insert or
//! delete updates that list on the client for the next request.
//!
//! Node IDs stay stable during one operation, so the frontend can animate
//! layout changes.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::algorithms::{parse_input, Algorithm, MAX_ARRAY_SIZE};
use crate::error::ApiError;
use crate::model::{Cell, NodeStatus, StepList};
use crate::visualizer::Visualizer;

/// Vertical distance between a parent and its children, in pixels.
const LEVEL_HEIGHT: i64 = 120;
/// Horizontal distance between two nodes in sorted order, in pixels.
const NODE_SPACING: i64 = 80;

pub struct Bst;

#[derive(Debug, Serialize, Deserialize)]
pub struct BstRequest {
    /// Values in insertion order. Duplicates are ignored.
    pub values: Vec<i64>,
    /// `None` only draws the tree. Omit it or send `null`.
    #[serde(default)]
    pub operation: Option<BstOperation>,
}

/// One operation, sent as `{ "type": "insert", "value": 30 }`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum BstOperation {
    Insert { value: i64 },
    Search { value: i64 },
    Delete { value: i64 },
}

impl Algorithm for Bst {
    fn name(&self) -> &'static str {
        "bst"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: BstRequest = parse_input(input)?;
        if req.values.len() > MAX_ARRAY_SIZE {
            return Err(ApiError::bad_request(format!(
                "values has {} items; the limit is {MAX_ARRAY_SIZE}",
                req.values.len()
            )));
        }
        Ok(generate(&req.values, req.operation.as_ref()))
    }
}

struct TreeNode {
    value: i64,
    id: String,
    left: Option<Box<TreeNode>>,
    right: Option<Box<TreeNode>>,
}

fn build(values: &[i64], vis: &mut Visualizer) -> Option<Box<TreeNode>> {
    let mut root: Option<Box<TreeNode>> = None;
    for &value in values {
        root = insert_value(root, value, vis);
    }
    if let Some(ref tree) = root {
        draw(vis, tree);
    }
    root
}

/// Insert `value`. Equal values are ignored, so the tree has unique values.
fn insert_value(
    node: Option<Box<TreeNode>>,
    value: i64,
    vis: &mut Visualizer,
) -> Option<Box<TreeNode>> {
    match node {
        None => {
            let id = vis.add_value_node(value, 0, 0);
            Some(Box::new(TreeNode {
                value,
                id,
                left: None,
                right: None,
            }))
        }
        Some(mut current) => {
            if value < current.value {
                current.left = insert_value(current.left.take(), value, vis);
            } else if value > current.value {
                current.right = insert_value(current.right.take(), value, vis);
            }
            Some(current)
        }
    }
}

/// Sync the visual scene with the tree: clean layout, fresh edges, and the
/// current value in each node. Node statuses are left alone.
fn draw(vis: &mut Visualizer, root: &TreeNode) {
    let mut counter = 0i64;
    place(vis, root, 0, &mut counter);
    vis.clear_edges();
    add_edges(vis, root);
}

/// Put nodes in sorted order from left to right and one level down per depth.
fn place(vis: &mut Visualizer, node: &TreeNode, depth: i64, counter: &mut i64) {
    if let Some(left) = &node.left {
        place(vis, left, depth + 1, counter);
    }
    let x = *counter * NODE_SPACING;
    *counter += 1;
    vis.set_cells(&node.id, vec![Some(Cell::plain(node.value))]);
    vis.set_position(&node.id, x, depth * LEVEL_HEIGHT);
    if let Some(right) = &node.right {
        place(vis, right, depth + 1, counter);
    }
}

fn add_edges(vis: &mut Visualizer, node: &TreeNode) {
    if let Some(left) = &node.left {
        vis.add_edge(&node.id, &left.id);
        add_edges(vis, left);
    }
    if let Some(right) = &node.right {
        vis.add_edge(&node.id, &right.id);
        add_edges(vis, right);
    }
}

fn find_ref<'a>(node: &'a TreeNode, value: i64) -> Option<&'a TreeNode> {
    if value == node.value {
        return Some(node);
    }
    if value < node.value {
        node.left
            .as_deref()
            .and_then(|child| find_ref(child, value))
    } else {
        node.right
            .as_deref()
            .and_then(|child| find_ref(child, value))
    }
}

fn find_mut<'a>(node: &'a mut TreeNode, value: i64) -> Option<&'a mut TreeNode> {
    if value == node.value {
        return Some(node);
    }
    if value < node.value {
        node.left
            .as_deref_mut()
            .and_then(|child| find_mut(child, value))
    } else {
        node.right
            .as_deref_mut()
            .and_then(|child| find_mut(child, value))
    }
}

/// Remove the smallest node from a subtree. Returns its value and its ID.
fn remove_min(node: &mut Option<Box<TreeNode>>) -> Option<(i64, String)> {
    let current = node.as_mut()?;
    if current.left.is_none() {
        let removed = node.take().unwrap();
        let TreeNode {
            value, id, right, ..
        } = *removed;
        *node = right;
        return Some((value, id));
    }
    remove_min(&mut current.left)
}

/// Delete `value` from the tree. Returns the ID of the node that was removed
/// from the drawing.
///
/// A node with two children keeps its ID and takes the inorder successor
/// value. The successor node is the one removed.
fn delete_rec(node: &mut Option<Box<TreeNode>>, value: i64) -> Option<String> {
    let current = node.as_mut()?;
    if value < current.value {
        return delete_rec(&mut current.left, value);
    }
    if value > current.value {
        return delete_rec(&mut current.right, value);
    }
    match (current.left.is_some(), current.right.is_some()) {
        (false, false) => Some(node.take().unwrap().id),
        (true, false) | (false, true) => {
            let removed = node.take().unwrap();
            let TreeNode {
                id, left, right, ..
            } = *removed;
            *node = if left.is_some() { left } else { right };
            Some(id)
        }
        (true, true) => {
            let (successor_value, successor_id) =
                remove_min(&mut current.right).expect("right subtree must have a minimum");
            current.value = successor_value;
            Some(successor_id)
        }
    }
}

fn run_insert(vis: &mut Visualizer, root: &mut Option<Box<TreeNode>>, value: i64) {
    if root.is_none() {
        let id = vis.add_value_node(value, 0, 0);
        let new_root = Some(Box::new(TreeNode {
            value,
            id: id.clone(),
            left: None,
            right: None,
        }));
        draw(vis, new_root.as_deref().unwrap());
        vis.set_status(&id, NodeStatus::Active);
        vis.snapshot(format!(
            "Insert {value}: the tree is empty, so {value} becomes the root."
        ));
        vis.set_status(&id, NodeStatus::Sorted);
        vis.snapshot(format!("{value} is now the root of the tree."));
        vis.reset_statuses();
        vis.snapshot(format!("Insertion complete. {value} is in the tree."));
        *root = new_root;
        return;
    }

    vis.snapshot(format!("Insert {value}: find its place in the tree."));

    // Traverse on an immutable borrow to collect the path and the result.
    let mut path: Vec<(String, i64)> = Vec::new();
    // (parent id, parent value, go left)
    let mut parent: Option<(String, i64, bool)> = None;
    let mut exists = false;
    {
        let mut current = Some(root.as_deref().unwrap());
        while let Some(node) = current {
            path.push((node.id.clone(), node.value));
            if value == node.value {
                exists = true;
                break;
            }
            if value < node.value {
                match node.left.as_deref() {
                    Some(child) => current = Some(child),
                    None => {
                        parent = Some((node.id.clone(), node.value, true));
                        break;
                    }
                }
            } else {
                match node.right.as_deref() {
                    Some(child) => current = Some(child),
                    None => {
                        parent = Some((node.id.clone(), node.value, false));
                        break;
                    }
                }
            }
        }
    }

    for (i, (id, node_value)) in path.iter().enumerate() {
        vis.set_status(id, NodeStatus::Active);
        if i > 0 {
            let parent_value = path[i - 1].1;
            let (word, dir) = if value < parent_value {
                ("smaller", "left")
            } else {
                ("larger", "right")
            };
            vis.set_edge_status(&path[i - 1].0, id, NodeStatus::Active);
            vis.snapshot(format!(
                "{value} is {word} than {parent_value}, so go {dir} to {node_value}."
            ));
        } else {
            vis.snapshot(format!(
                "Insert {value}: start at the root, node {node_value}."
            ));
        }
    }

    if exists {
        vis.snapshot(format!(
            "{value} is already in the tree. Nothing to insert."
        ));
    } else if let Some((parent_id, parent_value, go_left)) = parent {
        let new_id = vis.add_value_node(value, 0, 0);
        {
            let parent_node =
                find_mut(root.as_deref_mut().unwrap(), parent_value).expect("parent must exist");
            let new_node = Box::new(TreeNode {
                value,
                id: new_id.clone(),
                left: None,
                right: None,
            });
            if go_left {
                parent_node.left = Some(new_node);
            } else {
                parent_node.right = Some(new_node);
            }
        }
        draw(vis, root.as_deref().unwrap());
        vis.set_status(&new_id, NodeStatus::Sorted);
        vis.set_edge_status(&parent_id, &new_id, NodeStatus::Sorted);
        let side = if go_left { "left" } else { "right" };
        vis.snapshot(format!(
            "{value} becomes the {side} child of {parent_value}."
        ));
    }

    vis.reset_statuses();
    vis.snapshot(format!("Insertion complete. {value} is in the tree."));
}

fn run_search(vis: &mut Visualizer, root: Option<&TreeNode>, value: i64) {
    vis.snapshot(format!("Search {value}: start at the root."));

    let Some(root) = root else {
        vis.snapshot(format!(
            "The tree is empty, so {value} is not in the tree."
        ));
        vis.reset_statuses();
        vis.snapshot("Search complete. Nothing was found.");
        return;
    };

    let mut path: Vec<(String, i64)> = Vec::new();
    let mut found = false;
    let mut current = Some(root);
    while let Some(node) = current {
        path.push((node.id.clone(), node.value));
        if value == node.value {
            found = true;
            break;
        }
        current = if value < node.value {
            node.left.as_deref()
        } else {
            node.right.as_deref()
        };
    }

    for (i, (id, node_value)) in path.iter().enumerate() {
        vis.set_status(id, NodeStatus::Active);
        if i > 0 {
            let parent_value = path[i - 1].1;
            let (word, dir) = if value < parent_value {
                ("smaller", "left")
            } else {
                ("larger", "right")
            };
            vis.set_edge_status(&path[i - 1].0, id, NodeStatus::Active);
            vis.snapshot(format!(
                "{value} is {word} than {parent_value}, so go {dir} to {node_value}."
            ));
        } else {
            vis.snapshot(format!(
                "Search {value}: start at the root, node {node_value}."
            ));
        }
    }

    if found {
        vis.set_status(&path.last().unwrap().0, NodeStatus::Sorted);
        vis.snapshot(format!("Found {value} in the tree."));
    } else {
        vis.snapshot(format!(
            "Reached a missing child. {value} is not in the tree."
        ));
    }

    vis.reset_statuses();
    vis.snapshot("Search complete.");
}

fn run_delete(vis: &mut Visualizer, root: &mut Option<Box<TreeNode>>, value: i64) {
    vis.snapshot(format!("Delete {value}: find the node first."));

    if root.is_none() {
        vis.snapshot(format!(
            "The tree is empty, so {value} is not in the tree."
        ));
        vis.reset_statuses();
        vis.snapshot("Deletion complete. Nothing was removed.");
        return;
    }

    // Search for the node on an immutable borrow.
    let mut path: Vec<(String, i64)> = Vec::new();
    let mut found = false;
    {
        let mut current = Some(root.as_deref().unwrap());
        while let Some(node) = current {
            path.push((node.id.clone(), node.value));
            if value == node.value {
                found = true;
                break;
            }
            current = if value < node.value {
                node.left.as_deref()
            } else {
                node.right.as_deref()
            };
        }
    }

    for (i, (id, node_value)) in path.iter().enumerate() {
        vis.set_status(id, NodeStatus::Active);
        if i > 0 {
            let parent_value = path[i - 1].1;
            let (word, dir) = if value < parent_value {
                ("smaller", "left")
            } else {
                ("larger", "right")
            };
            vis.set_edge_status(&path[i - 1].0, id, NodeStatus::Active);
            vis.snapshot(format!(
                "{value} is {word} than {parent_value}, so go {dir} to {node_value}."
            ));
        } else {
            vis.snapshot(format!(
                "Delete {value}: start at the root, node {node_value}."
            ));
        }
    }

    if !found {
        vis.snapshot(format!(
            "Reached a missing child. {value} is not in the tree."
        ));
        vis.reset_statuses();
        vis.snapshot("Deletion complete. Nothing was removed.");
        return;
    }

    let (target_id, target_value) = path.last().unwrap().clone();
    let parent = if path.len() >= 2 {
        Some(path[path.len() - 2].0.clone())
    } else {
        None
    };

    vis.set_status(&target_id, NodeStatus::Danger);
    if let Some(parent_id) = &parent {
        vis.set_edge_status(parent_id, &target_id, NodeStatus::Danger);
    }
    vis.snapshot(format!("Found the node to delete: {target_value}."));

    enum Case {
        Leaf,
        OneChild(String, i64),
        TwoChildren(String, i64),
    }

    let case = {
        let target = find_ref(root.as_deref().unwrap(), value).expect("target must exist");
        match (target.left.as_deref(), target.right.as_deref()) {
            (None, None) => Case::Leaf,
            (Some(child), None) | (None, Some(child)) => {
                Case::OneChild(child.id.clone(), child.value)
            }
            (Some(_), Some(right)) => {
                let mut successor = right;
                while let Some(left) = successor.left.as_deref() {
                    successor = left;
                }
                Case::TwoChildren(successor.id.clone(), successor.value)
            }
        }
    };

    match case {
        Case::Leaf => {
            vis.snapshot(format!("{target_value} has no children. Remove it."));
        }
        Case::OneChild(child_id, child_value) => {
            vis.set_status(&child_id, NodeStatus::Sorted);
            if let Some(parent_id) = &parent {
                vis.set_edge_status(parent_id, &child_id, NodeStatus::Sorted);
            }
            vis.snapshot(format!(
                "{target_value} has one child, {child_value}. Move {child_value} up to take its place."
            ));
        }
        Case::TwoChildren(successor_id, successor_value) => {
            // Find the full route to the inorder successor so the UI can show
            // it: first go to the right child, then keep going left.
            let target =
                find_ref(root.as_deref().unwrap(), value).expect("target must exist");
            let right = target.right.as_deref().expect("right child must exist");
            let mut route: Vec<(String, i64)> = vec![(right.id.clone(), right.value)];
            let mut node = right;
            while let Some(left) = node.left.as_deref() {
                route.push((left.id.clone(), left.value));
                node = left;
            }

            let (first_id, first_value) = &route[0];
            vis.set_status(first_id, NodeStatus::Active);
            vis.set_edge_status(&target_id, first_id, NodeStatus::Active);
            vis.snapshot(format!(
                "{target_value} has two children. To find its inorder successor, first go to its right child, {first_value}."
            ));

            for i in 1..route.len() {
                let (prev_id, prev_value) = &route[i - 1];
                let (id, node_value) = &route[i];
                vis.set_status(id, NodeStatus::Active);
                vis.set_edge_status(prev_id, id, NodeStatus::Active);
                vis.snapshot(format!(
                    "Keep going left to find the smallest key in this subtree. {node_value} is smaller than {prev_value}, so go left to {node_value}."
                ));
            }

            vis.set_status(&successor_id, NodeStatus::Sorted);
            if route.len() == 1 {
                vis.snapshot(format!(
                    "{successor_value} has no left child, so it is the inorder successor of {target_value}."
                ));
            } else {
                vis.snapshot(format!(
                    "{successor_value} has no left child. So {successor_value} is the inorder successor of {target_value}."
                ));
            }

            vis.set_status(&target_id, NodeStatus::Sorted);
            if let Some(parent_id) = &parent {
                vis.set_edge_status(parent_id, &target_id, NodeStatus::Sorted);
            }
            vis.snapshot(format!(
                "Replace {target_value} with {successor_value}, then remove the old {successor_value} node."
            ));
        }
    }

    if let Some(removed_id) = delete_rec(root, value) {
        vis.remove_node(&removed_id);
    }
    if let Some(tree) = root.as_deref() {
        draw(vis, tree);
    }
    vis.snapshot(format!("Deleted {value} from the tree."));
    vis.reset_statuses();
    vis.snapshot("Deletion complete.");
}

/// Build the full list of steps for one BST request.
pub fn generate(values: &[i64], operation: Option<&BstOperation>) -> StepList {
    let mut vis = Visualizer::new();
    let mut root = build(values, &mut vis);

    match operation {
        None => vis.snapshot("Tree ready. Insert, search, or delete a key."),
        Some(BstOperation::Insert { value }) => run_insert(&mut vis, &mut root, *value),
        Some(BstOperation::Search { value }) => run_search(&mut vis, root.as_deref(), *value),
        Some(BstOperation::Delete { value }) => run_delete(&mut vis, &mut root, *value),
    }

    vis.into_step_list("bst", json!({ "values": values, "operation": operation }))
}
