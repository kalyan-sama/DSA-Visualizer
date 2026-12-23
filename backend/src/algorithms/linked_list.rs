//! Singly linked list: insert and delete at the head, tail, or an index.
//!
//! `items` is the list from head to tail. The server keeps no state; the
//! client sends the full list.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::algorithms::{parse_input, Algorithm};
use crate::error::ApiError;
use crate::model::{NodeStatus, StepList};
use crate::visualizer::{format_count, format_value, Visualizer};

const MAX_ITEMS: usize = 15;
/// Horizontal space between two list nodes, in pixels.
const NODE_SPACING: i64 = 150;

pub struct LinkedList;

#[derive(Debug, Serialize, Deserialize)]
pub struct LinkedListRequest {
    /// Items from head to tail.
    #[serde(default)]
    pub items: Vec<String>,
    /// `None` only draws the list. Omit it or send `null`.
    #[serde(default)]
    pub operation: Option<LinkedListOperation>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum LinkedListOperation {
    InsertHead { value: String },
    InsertTail { value: String },
    InsertAt { value: String, index: i64 },
    DeleteHead,
    DeleteTail,
    DeleteAt { index: i64 },
}

impl Algorithm for LinkedList {
    fn name(&self) -> &'static str {
        "linked-list"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: LinkedListRequest = parse_input(input)?;
        let len = req.items.len();
        if len > MAX_ITEMS {
            return Err(ApiError::bad_request(format!(
                "items has {} entries; the limit is {MAX_ITEMS}",
                len
            )));
        }
        if let Some(operation) = &req.operation {
            match operation {
                LinkedListOperation::InsertHead { value }
                | LinkedListOperation::InsertTail { value }
                | LinkedListOperation::InsertAt { value, .. } => {
                    if value.is_empty() {
                        return Err(ApiError::bad_request("value must not be empty"));
                    }
                    if len >= MAX_ITEMS {
                        return Err(ApiError::bad_request(format!(
                            "cannot insert more than {MAX_ITEMS} elements"
                        )));
                    }
                }
                LinkedListOperation::DeleteHead
                | LinkedListOperation::DeleteTail
                | LinkedListOperation::DeleteAt { .. } => {
                    if len == 0 {
                        return Err(ApiError::bad_request("list is empty"));
                    }
                }
            }
            match operation {
                LinkedListOperation::InsertAt { index, .. } => {
                    if *index < 0 || *index > len as i64 {
                        return Err(ApiError::bad_request("invalid index for insertion"));
                    }
                }
                LinkedListOperation::DeleteAt { index } => {
                    if *index < 0 || *index >= len as i64 {
                        return Err(ApiError::bad_request("invalid index for deletion"));
                    }
                }
                _ => {}
            }
        }
        Ok(generate(&req.items, req.operation.as_ref()))
    }
}

/// Update positions and rebuild the arrow edges between nodes.
fn refresh(vis: &mut Visualizer, ids: &[String]) {
    for (i, id) in ids.iter().enumerate() {
        vis.set_position(id, i as i64 * NODE_SPACING, 0);
    }
    vis.clear_edges();
    for pair in ids.windows(2) {
        vis.add_edge(&pair[0], &pair[1]);
    }
}

/// Build the full list of steps for one linked list request.
pub fn generate(items: &[String], operation: Option<&LinkedListOperation>) -> StepList {
    let mut vis = Visualizer::new();
    let mut ids: Vec<String> = items
        .iter()
        .map(|item| vis.add_text_node(item, 0, 0))
        .collect();
    refresh(&mut vis, &ids);
    vis.snapshot(if items.is_empty() {
        "List is empty. Add a value to start.".to_string()
    } else {
        format!("List ready with {}.", format_count(items.len()))
    });

    match operation {
        None => {}
        Some(LinkedListOperation::InsertHead { value }) => {
            let id = vis.add_text_node(value, 0, 0);
            ids.insert(0, id.clone());
            refresh(&mut vis, &ids);
            vis.set_status(&id, NodeStatus::Active);
            vis.snapshot(format!(
                "Inserting {} at the head of the list.",
                format_value(value)
            ));
            vis.set_status(&id, NodeStatus::Sorted);
            vis.snapshot(format!(
                "Inserted {}. It is now the head of the list.",
                format_value(value)
            ));
        }
        Some(LinkedListOperation::InsertTail { value }) => {
            let id = vis.add_text_node(value, 0, 0);
            ids.push(id.clone());
            refresh(&mut vis, &ids);
            vis.set_status(&id, NodeStatus::Active);
            vis.snapshot(format!(
                "Inserting {} at the end of the list.",
                format_value(value)
            ));
            vis.set_status(&id, NodeStatus::Sorted);
            vis.snapshot(format!(
                "Inserted {}. It is now the last node of the list.",
                format_value(value)
            ));
        }
        Some(LinkedListOperation::InsertAt { value, index }) => {
            let idx = *index as usize;
            for i in 0..idx {
                vis.set_status(&ids[i], NodeStatus::Active);
                vis.snapshot(format!(
                    "Looking for index {idx}: passing node {i} with value {}.",
                    format_value(&items[i])
                ));
            }
            vis.reset_statuses();
            let id = vis.add_text_node(value, 0, 0);
            ids.insert(idx, id.clone());
            refresh(&mut vis, &ids);
            vis.set_status(&id, NodeStatus::Active);
            vis.snapshot(format!(
                "Inserting {} at index {idx}.",
                format_value(value)
            ));
            vis.set_status(&id, NodeStatus::Sorted);
            vis.snapshot(format!(
                "Inserted {} at index {idx}.",
                format_value(value)
            ));
        }
        Some(LinkedListOperation::DeleteHead) => {
            let id = ids.remove(0);
            let value = items.first().expect("list must not be empty");
            vis.set_status(&id, NodeStatus::Danger);
            vis.snapshot(format!(
                "Deleting the head node {}.",
                format_value(value)
            ));
            vis.remove_node(&id);
            refresh(&mut vis, &ids);
            vis.snapshot(format!(
                "Removed {} from the head of the list.",
                format_value(value)
            ));
        }
        Some(LinkedListOperation::DeleteTail) => {
            let id = ids.pop().expect("list must not be empty");
            let value = items.last().expect("list must not be empty");
            vis.set_status(&id, NodeStatus::Danger);
            vis.snapshot(format!(
                "Deleting the last node {}.",
                format_value(value)
            ));
            vis.remove_node(&id);
            refresh(&mut vis, &ids);
            vis.snapshot(format!(
                "Removed {} from the end of the list.",
                format_value(value)
            ));
        }
        Some(LinkedListOperation::DeleteAt { index }) => {
            let idx = *index as usize;
            for i in 0..idx {
                vis.set_status(&ids[i], NodeStatus::Active);
                vis.snapshot(format!(
                    "Looking for index {idx}: passing node {i} with value {}.",
                    format_value(&items[i])
                ));
            }
            vis.reset_statuses();
            let id = ids[idx].clone();
            let value = &items[idx];
            vis.set_status(&id, NodeStatus::Danger);
            vis.snapshot(format!(
                "Deleting {} at index {idx}.",
                format_value(value)
            ));
            ids.remove(idx);
            vis.remove_node(&id);
            refresh(&mut vis, &ids);
            vis.snapshot(format!(
                "Removed {} from index {idx}.",
                format_value(value)
            ));
        }
    }

    vis.into_step_list(
        "linked-list",
        json!({ "items": items, "operation": operation }),
    )
}
