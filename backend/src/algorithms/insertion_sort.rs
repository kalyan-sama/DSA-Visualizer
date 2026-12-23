//! Insertion sort: build a sorted section on the left one value at a time.
//! Each pass lifts the next value as the `key` (leaving an empty slot in the
//! array), shifts larger sorted values one slot right, and inserts the `key`
//! into the open slot.

use serde::Deserialize;
use serde_json::{json, Value};

use crate::algorithms::{parse_input, validate_array, Algorithm};
use crate::error::ApiError;
use crate::model::{Cell, NodeStatus, StepList};
use crate::visualizer::{format_array, Visualizer};

/// Horizontal space between two array cells, in pixels.
const NODE_SPACING: i64 = 70;
/// Vertical offset for the lifted key node while a slot is open.
const KEY_Y: i64 = -100;

pub struct InsertionSort;

#[derive(Debug, Deserialize)]
pub struct InsertionSortRequest {
    pub array: Vec<i64>,
}

impl Algorithm for InsertionSort {
    fn name(&self) -> &'static str {
        "insertion-sort"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: InsertionSortRequest = parse_input(input)?;
        validate_array(&req.array)?;
        Ok(generate(&req.array))
    }
}

/// Mutable state painted into snapshots while insertion sort runs.
struct InsertionSortState {
    /// Current value in each slot. `None` marks the open slot while a key is lifted.
    slots: Vec<Option<i64>>,
    /// One stable node ID per array slot.
    ids: Vec<String>,
    /// Node ID of the lifted key hovering above the open slot, if any.
    key_node_id: Option<String>,
}

impl InsertionSortState {
    /// Paint every slot (and the lifted key, if present) and save one snapshot.
    #[allow(clippy::too_many_arguments)]
    fn render(
        &self,
        vis: &mut Visualizer,
        sorted_end: usize,
        compare: Option<usize>,
        selected: Option<usize>,
        hole: Option<usize>,
        pointers: Vec<(&str, usize)>,
        message: String,
    ) {
        for i in 0..self.slots.len() {
            let status = if hole == Some(i) || compare == Some(i) {
                NodeStatus::Active
            } else if i < sorted_end {
                NodeStatus::Sorted
            } else {
                NodeStatus::Normal
            };

            let cells = match self.slots[i] {
                Some(value) => {
                    let mut cell = Cell::plain(value);
                    if compare == Some(i) {
                        cell.highlight = true;
                    }
                    if selected == Some(i) {
                        cell.selected = true;
                    }
                    vec![Some(cell)]
                }
                None => vec![None],
            };

            vis.set_status(&self.ids[i], status);
            vis.set_cells(&self.ids[i], cells);
        }

        if let (Some(key_id), Some(hole_index)) = (&self.key_node_id, hole) {
            vis.set_position(key_id, hole_index as i64 * NODE_SPACING, KEY_Y);
            vis.set_status(key_id, NodeStatus::Active);
        }

        vis.set_pointers(pointers);
        vis.snapshot(message);
    }

    fn current_values(&self) -> Vec<i64> {
        self.slots.iter().filter_map(|&v| v).collect()
    }
}

/// Build the full list of steps for insertion sort on `input`.
pub fn generate(input: &[i64]) -> StepList {
    let mut vis = Visualizer::new();
    let ids: Vec<String> = input
        .iter()
        .enumerate()
        .map(|(i, &value)| vis.add_value_node(value, i as i64 * NODE_SPACING, 0))
        .collect();

    let len = input.len();
    let mut state = InsertionSortState {
        slots: input.iter().map(|&v| Some(v)).collect(),
        ids,
        key_node_id: None,
    };

    state.render(
        &mut vis,
        0,
        None,
        None,
        None,
        vec![],
        format!(
            "Starting insertion sort on [{}]. We build a sorted section on the left, one value at a time.",
            format_array(input)
        ),
    );

    state.render(
        &mut vis,
        1,
        None,
        None,
        None,
        vec![],
        format!(
            "Index 0 holds {}. A single value is already sorted, so the sorted section starts as [{}].",
            input[0], input[0]
        ),
    );

    let mut comparisons: usize = 0;
    let mut shifts: usize = 0;

    for i in 1..len {
        let key = state.slots[i].expect("slot must hold a value before pass starts");
        let mut hole = i;

        // Lift the key out of the array, opening an empty slot at `i`.
        state.slots[i] = None;
        let key_id = vis.add_value_node(key, hole as i64 * NODE_SPACING, KEY_Y);
        vis.set_status(&key_id, NodeStatus::Active);
        state.key_node_id = Some(key_id.clone());

        state.render(
            &mut vis,
            i + 1,
            None,
            None,
            Some(hole),
            vec![("i", i), ("Key", hole)],
            format!(
                "Pass {i}: Pick key {key} at index {i} and lift it out. This opens an empty slot so larger values can shift right."
            ),
        );

        let mut j = i as i64 - 1;
        while j >= 0 {
            let ju = j as usize;
            let left_value = state.slots[ju].expect("sorted slot must hold a value");
            comparisons += 1;

            state.render(
                &mut vis,
                i + 1,
                Some(ju),
                None,
                Some(hole),
                vec![("i", i), ("j", ju), ("Key", hole)],
                format!(
                    "Compare {left_value} at index {ju} with key {key}. Is {left_value} greater than {key}?"
                ),
            );

            if left_value > key {
                // Shift the larger value one slot right; the open slot moves left.
                state.slots[hole] = Some(left_value);
                state.slots[ju] = None;
                hole = ju;
                shifts += 1;

                state.render(
                    &mut vis,
                    i + 1,
                    None,
                    Some(ju + 1),
                    Some(hole),
                    vec![("i", i), ("j", ju), ("Key", hole)],
                    format!(
                        "Yes, {left_value} is greater than {key}. Shift {left_value} one slot right to index {}. The empty slot moves left to index {hole}.",
                        ju + 1
                    ),
                );
                j -= 1;
            } else {
                let reason = if left_value == key {
                    format!(
                        "No, {left_value} equals {key}, so leave it on the left to keep the sort stable. Stop shifting — index {hole} is the right spot for key {key}."
                    )
                } else {
                    format!(
                        "No, {left_value} is not greater than {key}. Stop shifting — index {hole} is the right spot for key {key}."
                    )
                };
                state.render(
                    &mut vis,
                    i + 1,
                    Some(ju),
                    None,
                    Some(hole),
                    vec![("i", i), ("j", ju), ("Key", hole)],
                    reason,
                );
                break;
            }
        }

        // Drop the lifted key into the open slot.
        vis.remove_node(&key_id);
        state.key_node_id = None;
        state.slots[hole] = Some(key);

        let insert_message = if hole == i {
            format!(
                "Key {key} is already in order. Place it back at index {hole}."
            )
        } else if hole == 0 {
            format!(
                "Reached the start of the array. Insert key {key} into the empty slot at index 0."
            )
        } else {
            format!(
                "Insert key {key} into the empty slot at index {hole}."
            )
        };

        state.render(
            &mut vis,
            i + 1,
            None,
            Some(hole),
            None,
            vec![("i", i), ("Key", hole)],
            insert_message,
        );

        let sorted_prefix: Vec<i64> = state.slots[..=i]
            .iter()
            .filter_map(|&v| v)
            .collect();
        state.render(
            &mut vis,
            i + 1,
            None,
            None,
            None,
            vec![],
            format!(
                "Pass {i} complete. The sorted section is now [{}].",
                format_array(&sorted_prefix)
            ),
        );
    }

    let final_values = state.current_values();
    let comp_word = if comparisons == 1 {
        "comparison"
    } else {
        "comparisons"
    };
    let shift_word = if shifts == 1 { "shift" } else { "shifts" };

    state.render(
        &mut vis,
        len,
        None,
        None,
        None,
        vec![],
        format!(
            "The array [{}] is sorted in {comparisons} {comp_word} and {shifts} {shift_word}. Every value is in its final place.",
            format_array(&final_values)
        ),
    );

    vis.into_step_list("insertion-sort", json!(input))
}
