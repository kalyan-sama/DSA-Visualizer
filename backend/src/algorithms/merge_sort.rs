//! Merge sort: split an array into halves, sort each half, then merge them.
//! Each tree node holds one array; a split adds two child nodes, and the
//! merged result goes back into the parent node.

use serde::Deserialize;
use serde_json::{json, Value};

use crate::algorithms::{parse_input, validate_array, Algorithm};
use crate::error::ApiError;
use crate::model::{Cell, NodeStatus, StepList};
use crate::visualizer::{format_array, Visualizer};

/// Vertical distance between a parent node and its children, in pixels.
const LEVEL_HEIGHT: i64 = 150;
/// Horizontal space per element between sibling nodes, in pixels.
const CHILD_SPACING: i64 = 200;

pub struct MergeSort;

#[derive(Debug, Deserialize)]
pub struct MergeSortRequest {
    pub array: Vec<i64>,
}

impl Algorithm for MergeSort {
    fn name(&self) -> &'static str {
        "merge-sort"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: MergeSortRequest = parse_input(input)?;
        validate_array(&req.array)?;
        Ok(generate(&req.array))
    }
}

fn add_array_node(vis: &mut Visualizer, values: &[i64], x: i64, y: i64) -> String {
    let cells = values.iter().map(|&v| Some(Cell::plain(v))).collect();
    vis.add_node(cells, x, y)
}

/// Show `result` in the parent node. The rest of the cells stay empty.
fn show_merged(vis: &mut Visualizer, id: &str, result: &[i64], total_len: usize) {
    let mut cells: Vec<Option<Cell>> = result.iter().map(|&v| Some(Cell::plain(v))).collect();
    cells.resize(total_len, None);
    vis.set_cells(id, cells);
}

/// Split, sort, and merge the node `node_id`. Returns the sorted values.
fn sort_node(
    vis: &mut Visualizer,
    node_id: &str,
    input: &[i64],
    x: i64,
    y: i64,
) -> Vec<i64> {
    if input.len() <= 1 {
        vis.set_status(node_id, NodeStatus::Sorted);
        vis.snapshot(format!(
            "[{}] has one value, so it is already sorted.",
            format_array(input)
        ));
        return input.to_vec();
    }

    let mid = input.len() / 2;
    let left = &input[..mid];
    let right = &input[mid..];

    let child_y = y + LEVEL_HEIGHT;
    let left_x = x - (mid as i64 * CHILD_SPACING) / 2;
    let right_x = x + (mid as i64 * CHILD_SPACING) / 2;

    let left_id = add_array_node(vis, left, left_x, child_y);
    let right_id = add_array_node(vis, right, right_x, child_y);
    vis.add_edge(node_id, &left_id);
    vis.add_edge(node_id, &right_id);
    vis.snapshot(format!(
        "Split [{}] into [{}] and [{}].",
        format_array(input),
        format_array(left),
        format_array(right)
    ));

    let sorted_left = sort_node(vis, &left_id, left, left_x, child_y);
    let sorted_right = sort_node(vis, &right_id, right, right_x, child_y);

    let merged = merge(
        vis,
        node_id,
        &left_id,
        &right_id,
        &sorted_left,
        &sorted_right,
        input.len(),
    );

    // The parent now holds the sorted result. Hide the children.
    vis.remove_node(&left_id);
    vis.remove_node(&right_id);
    vis.set_status(node_id, NodeStatus::Sorted);
    vis.snapshot(format!(
        "[{}] is now sorted.",
        format_array(&merged)
    ));

    merged
}

/// Clear the compare and selection marks on the nodes of one merge.
/// Used cells stay dull until the merge ends.
fn clear_marks(vis: &mut Visualizer, parent_id: &str, left_id: &str, right_id: &str) {
    for id in [parent_id, left_id, right_id] {
        vis.clear_highlights(id);
        vis.clear_selected(id);
    }
}

/// Merge two sorted arrays and record the comparison and pick steps.
fn merge(
    vis: &mut Visualizer,
    parent_id: &str,
    left_id: &str,
    right_id: &str,
    left: &[i64],
    right: &[i64],
    total_len: usize,
) -> Vec<i64> {
    let mut result = Vec::with_capacity(total_len);
    let (mut i, mut j) = (0usize, 0usize);
    vis.clear_consumed(left_id);
    vis.clear_consumed(right_id);

    while i < left.len() && j < right.len() {
        // Compare: mark both candidates and light up both child edges.
        clear_marks(vis, parent_id, left_id, right_id);
        show_merged(vis, parent_id, &result, total_len);
        vis.highlight(left_id, i);
        vis.highlight(right_id, j);
        vis.set_edge_status(parent_id, left_id, NodeStatus::Active);
        vis.set_edge_status(parent_id, right_id, NodeStatus::Active);
        vis.snapshot(format!(
            "Compare {} from the left half with {} from the right half.",
            left[i], right[j]
        ));

        // Pick: mark the smaller value and move it into the parent array.
        let from_left = left[i] <= right[j];
        let (value, side) = if from_left {
            (left[i], "left")
        } else {
            (right[j], "right")
        };
        clear_marks(vis, parent_id, left_id, right_id);
        if from_left {
            vis.select(left_id, i);
            vis.consume(left_id, i);
            i += 1;
        } else {
            vis.select(right_id, j);
            vis.consume(right_id, j);
            j += 1;
        }
        vis.set_edge_status(
            parent_id,
            left_id,
            if from_left {
                NodeStatus::Active
            } else {
                NodeStatus::Normal
            },
        );
        vis.set_edge_status(
            parent_id,
            right_id,
            if from_left {
                NodeStatus::Normal
            } else {
                NodeStatus::Active
            },
        );
        result.push(value);
        show_merged(vis, parent_id, &result, total_len);
        vis.select(parent_id, result.len() - 1);
        vis.snapshot(format!(
            "{value} is smaller. Move {value} from the {side} half into the merged array."
        ));
    }

    while i < left.len() {
        clear_marks(vis, parent_id, left_id, right_id);
        vis.set_edge_status(parent_id, left_id, NodeStatus::Active);
        vis.set_edge_status(parent_id, right_id, NodeStatus::Normal);
        vis.select(left_id, i);
        vis.consume(left_id, i);
        let value = left[i];
        i += 1;
        result.push(value);
        show_merged(vis, parent_id, &result, total_len);
        vis.select(parent_id, result.len() - 1);
        vis.snapshot(format!(
            "The right half is empty. Move {value} from the left half into the merged array."
        ));
    }

    while j < right.len() {
        clear_marks(vis, parent_id, left_id, right_id);
        vis.set_edge_status(parent_id, left_id, NodeStatus::Normal);
        vis.set_edge_status(parent_id, right_id, NodeStatus::Active);
        vis.select(right_id, j);
        vis.consume(right_id, j);
        let value = right[j];
        j += 1;
        result.push(value);
        show_merged(vis, parent_id, &result, total_len);
        vis.select(parent_id, result.len() - 1);
        vis.snapshot(format!(
            "The left half is empty. Move {value} from the right half into the merged array."
        ));
    }

    clear_marks(vis, parent_id, left_id, right_id);
    vis.set_edge_status(parent_id, left_id, NodeStatus::Normal);
    vis.set_edge_status(parent_id, right_id, NodeStatus::Normal);
    show_merged(vis, parent_id, &result, total_len);
    vis.snapshot(format!(
        "Merged [{}] and [{}] into [{}].",
        format_array(left),
        format_array(right),
        format_array(&result)
    ));

    result
}

/// Build the full list of steps for merge sort on `input`.
pub fn generate(input: &[i64]) -> StepList {
    let mut vis = Visualizer::new();
    let root_id = add_array_node(&mut vis, input, 0, 0);
    vis.snapshot(format!(
        "Starting merge sort on [{}]. First, split it into smaller parts.",
        format_array(input)
    ));

    sort_node(&mut vis, &root_id, input, 0, 0);

    vis.into_step_list("merge-sort", json!(input))
}
