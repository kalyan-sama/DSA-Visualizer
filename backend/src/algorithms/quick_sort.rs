//! Quick sort: pick a pivot, move smaller values to its left, then sort each
//! side. This version uses the last value of the range as the pivot (Lomuto
//! partition) and shows the `Pivot`, `i` and `j` markers on every step.

use serde::Deserialize;
use serde_json::{json, Value};

use crate::algorithms::{parse_input, validate_array, Algorithm};
use crate::error::ApiError;
use crate::model::{Cell, NodeStatus, StepList};
use crate::visualizer::{format_array, Visualizer};

/// Horizontal space between two array cells, in pixels.
const NODE_SPACING: i64 = 70;

pub struct QuickSort;

#[derive(Debug, Deserialize)]
pub struct QuickSortRequest {
    pub array: Vec<i64>,
}

impl Algorithm for QuickSort {
    fn name(&self) -> &'static str {
        "quick-sort"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: QuickSortRequest = parse_input(input)?;
        validate_array(&req.array)?;
        Ok(generate(&req.array))
    }
}

/// Mutable state that is painted into snapshots while quick sort runs.
struct QuickSortState {
    values: Vec<i64>,
    /// Values already in their final place (sorted).
    done: Vec<bool>,
    /// One node ID per array index.
    ids: Vec<String>,
}

impl QuickSortState {
    /// Paint every cell from the current state and save one snapshot.
    #[allow(clippy::too_many_arguments)]
    fn render(
        &self,
        vis: &mut Visualizer,
        range: (usize, usize),
        pivot: Option<usize>,
        scanner: Option<usize>,
        swapped: Option<(usize, usize)>,
        pointers: Vec<(&str, usize)>,
        message: String,
    ) {
        for i in 0..self.values.len() {
            let mut cell = Cell::plain(self.values[i]);
            let mut status = if self.done[i] {
                NodeStatus::Sorted
            } else {
                NodeStatus::Normal
            };
            // Dull the cells outside the range that is sorted now.
            if !self.done[i] && (i < range.0 || i > range.1) {
                cell.consumed = true;
            }
            if pivot == Some(i) {
                status = NodeStatus::Active;
            }
            if scanner == Some(i) {
                cell.highlight = true;
            }
            if let Some((a, b)) = swapped {
                if i == a || i == b {
                    cell.selected = true;
                }
            }
            vis.set_status(&self.ids[i], status);
            vis.set_cells(&self.ids[i], vec![Some(cell)]);
        }
        vis.set_pointers(pointers);
        vis.snapshot(message);
    }
}

fn quick_sort_range(state: &mut QuickSortState, vis: &mut Visualizer, lo: usize, hi: usize) {
    if lo == hi {
        state.done[lo] = true;
        let value = state.values[lo];
        state.render(
            vis,
            (lo, hi),
            None,
            None,
            None,
            vec![],
            format!("{value} at index {lo} is alone in its range, so it is in its final place."),
        );
        return;
    }

    let pivot_value = state.values[hi];
    let mut i = lo;

    state.render(
        vis,
        (lo, hi),
        Some(hi),
        None,
        None,
        vec![("Pivot", hi), ("i", i)],
        format!(
            "Sort indices {lo} to {hi}. Pick the last value, {pivot_value} at index {hi}, as the pivot."
        ),
    );

    for j in lo..hi {
        let value = state.values[j];
        state.render(
            vis,
            (lo, hi),
            Some(hi),
            Some(j),
            None,
            vec![("Pivot", hi), ("i", i), ("j", j)],
            format!(
                "Compare {value} at index {j} with the pivot {pivot_value}. Is {value} smaller than {pivot_value}?"
            ),
        );

        if value < pivot_value {
            if i != j {
                let old = state.values[i];
                state.values.swap(i, j);
                i += 1;
                state.render(
                    vis,
                    (lo, hi),
                    Some(hi),
                    None,
                    Some((i - 1, j)),
                    vec![("Pivot", hi), ("i", i), ("j", j)],
                    format!(
                        "{value} is smaller than {pivot_value}. Swap {value} at index {j} with {old} at index {}. The smaller-value group grows.",
                        i - 1
                    ),
                );
            } else {
                i += 1;
                state.render(
                    vis,
                    (lo, hi),
                    Some(hi),
                    None,
                    None,
                    vec![("Pivot", hi), ("i", i), ("j", j)],
                    format!(
                        "{value} is smaller than {pivot_value}, and it is already at the left edge of the smaller-value group. Move i to index {}.",
                        i
                    ),
                );
            }
        } else {
            state.render(
                vis,
                (lo, hi),
                Some(hi),
                None,
                None,
                vec![("Pivot", hi), ("i", i), ("j", j)],
                format!(
                    "{value} is not smaller than {pivot_value}. Leave it where it is and move j forward."
                ),
            );
        }
    }

    // Put the pivot between the smaller values and the other values.
    let pivot_index = i;
    if pivot_index != hi {
        let other = state.values[pivot_index];
        state.values.swap(pivot_index, hi);
        state.done[pivot_index] = true;
        state.render(
            vis,
            (lo, hi),
            None,
            None,
            Some((pivot_index, hi)),
            vec![("Pivot", pivot_index)],
            format!(
                "Put the pivot in place. Swap {pivot_value} at index {hi} with {other} at index {pivot_index}."
            ),
        );
    } else {
        state.done[pivot_index] = true;
        state.render(
            vis,
            (lo, hi),
            None,
            None,
            None,
            vec![("Pivot", pivot_index)],
            format!("The pivot {pivot_value} is already at index {pivot_index}."),
        );
    }

    state.render(
        vis,
        (lo, hi),
        None,
        None,
        None,
        vec![],
        format!(
            "Pivot {pivot_value} is now at index {pivot_index}. Everything on its left is smaller, and everything on its right is not smaller. Now sort each side."
        ),
    );

    if lo < pivot_index {
        quick_sort_range(state, vis, lo, pivot_index - 1);
    }
    if pivot_index < hi {
        quick_sort_range(state, vis, pivot_index + 1, hi);
    }
}

/// Build the full list of steps for quick sort on `input`.
pub fn generate(input: &[i64]) -> StepList {
    let mut vis = Visualizer::new();
    let ids: Vec<String> = input
        .iter()
        .enumerate()
        .map(|(i, &value)| vis.add_value_node(value, i as i64 * NODE_SPACING, 0))
        .collect();

    let len = input.len();
    let mut state = QuickSortState {
        values: input.to_vec(),
        done: vec![false; len],
        ids,
    };

    state.render(
        &mut vis,
        (0, len - 1),
        None,
        None,
        None,
        vec![],
        format!(
            "Starting quick sort on [{}]. Pick a pivot, move smaller values to its left, then sort each side.",
            format_array(input)
        ),
    );

    quick_sort_range(&mut state, &mut vis, 0, len - 1);

    state.render(
        &mut vis,
        (0, len - 1),
        None,
        None,
        None,
        vec![],
        format!(
            "The array [{}] is sorted. Every value is in its final place.",
            format_array(&state.values)
        ),
    );

    vis.into_step_list("quick-sort", json!(input))
}
