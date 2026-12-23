//! Linear search: check each array element from left to right.

use serde::Deserialize;
use serde_json::{json, Value};

use crate::algorithms::{parse_input, validate_array, Algorithm};
use crate::error::ApiError;
use crate::model::{NodeStatus, StepList};
use crate::visualizer::{format_array, Visualizer};

/// Horizontal space between two array cells, in pixels.
const NODE_SPACING: i64 = 60;

pub struct LinearSearch;

#[derive(Debug, Deserialize)]
pub struct LinearSearchRequest {
    pub array: Vec<i64>,
    pub key: i64,
}

impl Algorithm for LinearSearch {
    fn name(&self) -> &'static str {
        "linear-search"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: LinearSearchRequest = parse_input(input)?;
        validate_array(&req.array)?;
        Ok(generate(&req.array, req.key))
    }
}

/// Build the full list of steps for linear search.
pub fn generate(array: &[i64], key: i64) -> StepList {
    let input = json!({ "array": array, "key": key });
    let mut vis = Visualizer::new();
    let ids: Vec<String> = array
        .iter()
        .enumerate()
        .map(|(i, &value)| vis.add_value_node(value, i as i64 * NODE_SPACING, 0))
        .collect();

    vis.snapshot(format!(
        "Searching for {key} in [{}]. Check each value from left to right.",
        format_array(array)
    ));

    for (i, &value) in array.iter().enumerate() {
        vis.set_status(&ids[i], NodeStatus::Active);
        if value == key {
            vis.snapshot(format!(
                "Index {i} has {value}, which matches the key {key}."
            ));
            vis.set_status(&ids[i], NodeStatus::Sorted);
            vis.snapshot(format!("Found the key {key} at index {i}."));
            return vis.into_step_list("linear-search", input);
        }
        vis.snapshot(format!(
            "Index {i} has {value}. That is not {key}, so check the next item."
        ));
        vis.set_status(&ids[i], NodeStatus::Normal);
    }

    vis.snapshot(format!(
        "Checked all {} values. The key {key} is not in the array.",
        array.len()
    ));
    vis.into_step_list("linear-search", input)
}
