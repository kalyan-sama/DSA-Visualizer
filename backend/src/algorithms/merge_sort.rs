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
        vis.snapshot(format!(
            "Array [{}] is already sorted.",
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
        "Splitting [{}] into [{}] and [{}]",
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
    vis.snapshot(format!("Sorted [{}]", format_array(&merged)));

    merged
}

/// Merge two sorted arrays and record the comparison steps.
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

    while i < left.len() && j < right.len() {
        vis.highlight(left_id, i);
        vis.highlight(right_id, j);
        show_merged(vis, parent_id, &result, total_len);
        vis.snapshot(format!("Comparing {} and {}", left[i], right[j]));

        if left[i] <= right[j] {
            result.push(left[i]);
            i += 1;
        } else {
            result.push(right[j]);
            j += 1;
        }
    }

    while i < left.len() {
        vis.clear_highlights(right_id);
        vis.highlight(left_id, i);
        result.push(left[i]);
        i += 1;
        show_merged(vis, parent_id, &result, total_len);
        vis.snapshot(format!(
            "Adding remaining element from left array: {}",
            left[i - 1]
        ));
    }

    while j < right.len() {
        vis.clear_highlights(left_id);
        vis.highlight(right_id, j);
        result.push(right[j]);
        j += 1;
        show_merged(vis, parent_id, &result, total_len);
        vis.snapshot(format!(
            "Adding remaining element from right array: {}",
            right[j - 1]
        ));
    }

    vis.clear_highlights(left_id);
    vis.clear_highlights(right_id);
    show_merged(vis, parent_id, &result, total_len);
    vis.snapshot(format!("Merged into [{}]", format_array(&result)));

    result
}

/// Build the full list of steps for merge sort on `input`.
pub fn generate(input: &[i64]) -> StepList {
    let mut vis = Visualizer::new();
    let root_id = add_array_node(&mut vis, input, 0, 0);
    vis.snapshot(format!(
        "Starting merge sort on [{}]",
        format_array(input)
    ));

    sort_node(&mut vis, &root_id, input, 0, 0);

    vis.into_step_list("merge-sort", json!(input))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn values(cells: &[Option<Cell>]) -> Vec<i64> {
        cells.iter().flatten().map(|cell| cell.value).collect()
    }

    #[test]
    fn sorts_the_input() {
        let input = vec![5, 2, 9, 1, 7, 3, 8];
        let result = generate(&input);
        let last = result.steps.last().expect("at least one step");

        assert_eq!(last.nodes.len(), 1);
        assert_eq!(last.nodes[0].status, NodeStatus::Sorted);

        let mut expected = input.clone();
        expected.sort();
        assert_eq!(values(&last.nodes[0].cells), expected);
    }

    #[test]
    fn handles_edge_cases() {
        for input in [vec![1], vec![2, 1], vec![3, 3, 1, 3, 2], vec![-5, 0, -5, 100]] {
            let result = generate(&input);
            let last = result.steps.last().unwrap();
            let mut expected = input.clone();
            expected.sort();
            assert_eq!(values(&last.nodes[0].cells), expected, "input {input:?}");
            assert!(result.steps.len() > 1, "input {input:?} must produce steps");
        }
    }

    #[test]
    fn inputs_are_not_changed() {
        let input = vec![4, 1, 3];
        let result = generate(&input);
        assert_eq!(result.input, json!(input));
        assert_eq!(result.algorithm, "merge-sort");
    }
}
