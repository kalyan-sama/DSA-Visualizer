//! Queue: enqueue, dequeue, and clear.
//!
//! `items` is the queue from front to rear. Enqueue adds at the rear, dequeue
//! removes the front. The server keeps no state; the client sends the full
//! queue.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::algorithms::{parse_input, Algorithm};
use crate::error::ApiError;
use crate::model::{NodeStatus, StepList};
use crate::visualizer::{format_count, format_value, Visualizer};

const MAX_ITEMS: usize = 20;
/// Horizontal space between two queue items, in pixels.
const ITEM_SPACING: i64 = 110;

pub struct Queue;

#[derive(Debug, Serialize, Deserialize)]
pub struct QueueRequest {
    /// Items from front to rear.
    #[serde(default)]
    pub items: Vec<String>,
    /// `None` only draws the queue. Omit it or send `null`.
    #[serde(default)]
    pub operation: Option<QueueOperation>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum QueueOperation {
    Enqueue { value: String },
    Dequeue,
    Clear,
}

impl Algorithm for Queue {
    fn name(&self) -> &'static str {
        "queue"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: QueueRequest = parse_input(input)?;
        if req.items.len() > MAX_ITEMS {
            return Err(ApiError::bad_request(format!(
                "items has {} entries; the limit is {MAX_ITEMS}",
                req.items.len()
            )));
        }
        match &req.operation {
            Some(QueueOperation::Enqueue { value }) => {
                if value.is_empty() {
                    return Err(ApiError::bad_request("value must not be empty"));
                }
                if req.items.len() >= MAX_ITEMS {
                    return Err(ApiError::bad_request(format!(
                        "queue is full (max {MAX_ITEMS} items)"
                    )));
                }
            }
            Some(QueueOperation::Dequeue) => {
                if req.items.is_empty() {
                    return Err(ApiError::bad_request("queue is empty"));
                }
            }
            _ => {}
        }
        Ok(generate(&req.items, req.operation.as_ref()))
    }
}

/// Put the nodes in one row with the front at x = 0.
fn place(vis: &mut Visualizer, ids: &[String]) {
    for (i, id) in ids.iter().enumerate() {
        vis.set_position(id, i as i64 * ITEM_SPACING, 0);
    }
}

/// Build the full list of steps for one queue request.
pub fn generate(items: &[String], operation: Option<&QueueOperation>) -> StepList {
    let mut vis = Visualizer::new();
    let mut ids: Vec<String> = items
        .iter()
        .map(|item| vis.add_text_node(item, 0, 0))
        .collect();
    place(&mut vis, &ids);
    vis.snapshot(if items.is_empty() {
        "Queue is empty. Enqueue a value to start.".to_string()
    } else {
        format!("Queue ready with {} in it.", format_count(items.len()))
    });

    match operation {
        None => {}
        Some(QueueOperation::Enqueue { value }) => {
            let id = vis.add_text_node(value, 0, 0);
            ids.push(id.clone());
            place(&mut vis, &ids);
            vis.set_status(&id, NodeStatus::Active);
            vis.snapshot(format!(
                "Enqueuing {} at the rear of the queue.",
                format_value(value)
            ));
            vis.set_status(&id, NodeStatus::Sorted);
            vis.snapshot(format!(
                "Enqueued {} at the rear of the queue.",
                format_value(value)
            ));
        }
        Some(QueueOperation::Dequeue) => {
            let front_id = ids.remove(0);
            let value = items.first().expect("queue must not be empty");
            vis.set_status(&front_id, NodeStatus::Danger);
            vis.snapshot(format!(
                "Dequeuing {} from the front of the queue.",
                format_value(value)
            ));
            vis.remove_node(&front_id);
            place(&mut vis, &ids);
            vis.snapshot(format!(
                "Dequeued {} from the front of the queue.",
                format_value(value)
            ));
        }
        Some(QueueOperation::Clear) => {
            if items.is_empty() {
                vis.snapshot("The queue is already empty.");
            } else {
                for id in &ids {
                    vis.set_status(id, NodeStatus::Danger);
                }
                vis.snapshot(format!(
                    "Clearing all {} from the queue.",
                    format_count(items.len())
                ));
                for id in &ids {
                    vis.remove_node(id);
                }
                vis.snapshot("Queue cleared.");
            }
        }
    }

    vis.into_step_list(
        "queue",
        json!({ "items": items, "operation": operation }),
    )
}
