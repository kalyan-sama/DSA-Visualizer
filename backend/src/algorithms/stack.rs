//! Stack: push, pop, and clear.
//!
//! `items` is the stack from bottom to top. Push adds at the top, pop removes
//! the top. The server keeps no state; the client sends the full stack.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::algorithms::{parse_input, Algorithm};
use crate::error::ApiError;
use crate::model::{NodeStatus, StepList};
use crate::visualizer::{format_count, format_value, Visualizer};

const MAX_ITEMS: usize = 20;
/// Vertical space between two stack items, in pixels.
const ITEM_SPACING: i64 = 70;

pub struct Stack;

#[derive(Debug, Serialize, Deserialize)]
pub struct StackRequest {
    /// Items from bottom to top.
    #[serde(default)]
    pub items: Vec<String>,
    /// `None` only draws the stack. Omit it or send `null`.
    #[serde(default)]
    pub operation: Option<StackOperation>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum StackOperation {
    Push { value: String },
    Pop,
    Clear,
}

impl Algorithm for Stack {
    fn name(&self) -> &'static str {
        "stack"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: StackRequest = parse_input(input)?;
        if req.items.len() > MAX_ITEMS {
            return Err(ApiError::bad_request(format!(
                "items has {} entries; the limit is {MAX_ITEMS}",
                req.items.len()
            )));
        }
        match &req.operation {
            Some(StackOperation::Push { value }) => {
                if value.is_empty() {
                    return Err(ApiError::bad_request("value must not be empty"));
                }
                if req.items.len() >= MAX_ITEMS {
                    return Err(ApiError::bad_request(format!(
                        "stack is full (max {MAX_ITEMS} items)"
                    )));
                }
            }
            Some(StackOperation::Pop) => {
                if req.items.is_empty() {
                    return Err(ApiError::bad_request("cannot pop from an empty stack"));
                }
            }
            _ => {}
        }
        Ok(generate(&req.items, req.operation.as_ref()))
    }
}

/// Put the nodes in one column with the top item at y = 0.
fn place(vis: &mut Visualizer, ids: &[String]) {
    let len = ids.len() as i64;
    for (i, id) in ids.iter().enumerate() {
        vis.set_position(id, 0, (len - 1 - i as i64) * ITEM_SPACING);
    }
}

/// Build the full list of steps for one stack request.
pub fn generate(items: &[String], operation: Option<&StackOperation>) -> StepList {
    let mut vis = Visualizer::new();
    let mut ids: Vec<String> = items
        .iter()
        .map(|item| vis.add_text_node(item, 0, 0))
        .collect();
    place(&mut vis, &ids);
    vis.snapshot(if items.is_empty() {
        "Stack is empty. Push a value to start.".to_string()
    } else {
        format!("Stack ready with {} on it.", format_count(items.len()))
    });

    match operation {
        None => {}
        Some(StackOperation::Push { value }) => {
            let id = vis.add_text_node(value, 0, 0);
            ids.push(id.clone());
            place(&mut vis, &ids);
            vis.set_status(&id, NodeStatus::Active);
            vis.snapshot(format!(
                "Pushing {} on top of the stack.",
                format_value(value)
            ));
            vis.set_status(&id, NodeStatus::Sorted);
            vis.snapshot(format!(
                "Pushed {}. It is now on top of the stack.",
                format_value(value)
            ));
        }
        Some(StackOperation::Pop) => {
            let top_id = ids.pop().expect("stack must not be empty");
            let value = items.last().expect("stack must not be empty");
            vis.set_status(&top_id, NodeStatus::Danger);
            vis.snapshot(format!(
                "Popping {} from the top of the stack.",
                format_value(value)
            ));
            vis.remove_node(&top_id);
            place(&mut vis, &ids);
            vis.snapshot(format!(
                "Popped {} from the stack.",
                format_value(value)
            ));
        }
        Some(StackOperation::Clear) => {
            if items.is_empty() {
                vis.snapshot("The stack is already empty.");
            } else {
                for id in &ids {
                    vis.set_status(id, NodeStatus::Danger);
                }
                vis.snapshot(format!(
                    "Clearing all {} from the stack.",
                    format_count(items.len())
                ));
                for id in &ids {
                    vis.remove_node(id);
                }
                vis.snapshot("Stack cleared.");
            }
        }
    }

    vis.into_step_list(
        "stack",
        json!({ "items": items, "operation": operation }),
    )
}
