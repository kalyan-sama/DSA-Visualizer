//! Binary search: compare the key with the middle of a sorted array.

use serde::Deserialize;
use serde_json::{json, Value};

use crate::algorithms::{parse_input, validate_array, Algorithm};
use crate::error::ApiError;
use crate::model::{NodeStatus, StepList};
use crate::visualizer::{format_array, Visualizer};

/// Horizontal space between two array cells, in pixels.
const NODE_SPACING: i64 = 60;

pub struct BinarySearch;

#[derive(Debug, Deserialize)]
pub struct BinarySearchRequest {
    pub array: Vec<i64>,
    pub key: i64,
}

impl Algorithm for BinarySearch {
    fn name(&self) -> &'static str {
        "binary-search"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: BinarySearchRequest = parse_input(input)?;
        validate_array(&req.array)?;
        if !req.array.windows(2).all(|pair| pair[0] <= pair[1]) {
            return Err(ApiError::bad_request("array must be sorted"));
        }
        Ok(generate(&req.array, req.key))
    }
}

/// Build the full list of steps for binary search.
pub fn generate(array: &[i64], key: i64) -> StepList {
    let input = json!({ "array": array, "key": key });
    let mut vis = Visualizer::new();
    let ids: Vec<String> = array
        .iter()
        .enumerate()
        .map(|(i, &value)| vis.add_value_node(value, i as i64 * NODE_SPACING, 0))
        .collect();

    let len = array.len();
    let show_pointers = |vis: &mut Visualizer, low: i64, high: i64, mid: Option<usize>| {
        let mut pointers: Vec<(&str, usize)> = Vec::new();
        if low >= 0 && (low as usize) < len {
            pointers.push(("L", low as usize));
        }
        if let Some(mid) = mid {
            pointers.push(("M", mid));
        }
        if high >= 0 && (high as usize) < len {
            pointers.push(("H", high as usize));
        }
        vis.set_pointers(pointers);
    };

    let mut low = 0i64;
    let mut high = len as i64 - 1;
    show_pointers(&mut vis, low, high, None);
    vis.snapshot(format!(
        "Searching for {key} in [{}]. Low, mid and high show the current range.",
        format_array(array)
    ));

    while low <= high {
        let mid = ((low + high) / 2) as usize;
        vis.set_status(&ids[mid], NodeStatus::Active);
        show_pointers(&mut vis, low, high, Some(mid));
        vis.snapshot(format!(
            "Range {low} to {high}: mid is {mid}, which holds {}. Compare it with {key}.",
            array[mid]
        ));

        if array[mid] == key {
            vis.set_status(&ids[mid], NodeStatus::Sorted);
            show_pointers(&mut vis, low, high, Some(mid));
            vis.snapshot(format!("Found the key {key} at index {mid}."));
            return vis.into_step_list("binary-search", input);
        }

        vis.set_status(&ids[mid], NodeStatus::Normal);
        if array[mid] < key {
            low = mid as i64 + 1;
            show_pointers(&mut vis, low, high, None);
            vis.snapshot(format!(
                "{} is less than {key}, so move low past mid to index {low}.",
                array[mid]
            ));
        } else {
            high = mid as i64 - 1;
            show_pointers(&mut vis, low, high, None);
            vis.snapshot(format!(
                "{} is greater than {key}, so move high below mid to index {high}.",
                array[mid]
            ));
        }
    }

    show_pointers(&mut vis, low, high, None);
    vis.snapshot(format!(
        "The range is empty. The key {key} is not in the array."
    ));
    vis.into_step_list("binary-search", input)
}
