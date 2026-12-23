//! Algorithm layer: one module per algorithm, a trait for the HTTP layer,
//! and a registry so a new algorithm needs only one registration line.

pub mod binary_search;
pub mod bst;
pub mod dijkstra;
pub mod insertion_sort;
pub mod linear_search;
pub mod linked_list;
pub mod merge_sort;
pub mod queue;
pub mod quick_sort;
pub mod stack;

use std::collections::HashMap;

use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::error::ApiError;
use crate::model::StepList;

/// Largest array the API accepts for array algorithms. Bigger arrays make too
/// many steps.
pub const MAX_ARRAY_SIZE: usize = 50;

/// One visualization algorithm. The HTTP layer knows only this trait.
pub trait Algorithm: Send + Sync {
    /// URL name and response `algorithm` field, for example `merge-sort`.
    fn name(&self) -> &'static str;

    /// Validate the JSON input and return the complete step list.
    fn run(&self, input: Value) -> Result<StepList, ApiError>;
}

/// All algorithms the server serves, keyed by `Algorithm::name`.
pub struct Registry {
    algorithms: HashMap<&'static str, Box<dyn Algorithm>>,
}

impl Registry {
    /// Create an empty registry. Add algorithms with `register`.
    pub fn new() -> Self {
        Registry {
            algorithms: HashMap::new(),
        }
    }

    /// Registry with every algorithm this backend supports.
    /// Add new algorithms here.
    pub fn with_builtins() -> Self {
        let mut registry = Registry::new();
        registry.register(merge_sort::MergeSort);
        registry.register(quick_sort::QuickSort);
        registry.register(insertion_sort::InsertionSort);
        registry.register(bst::Bst);
        registry.register(stack::Stack);
        registry.register(queue::Queue);
        registry.register(linked_list::LinkedList);
        registry.register(linear_search::LinearSearch);
        registry.register(binary_search::BinarySearch);
        registry.register(dijkstra::Dijkstra);
        registry
    }

    pub fn register(&mut self, algorithm: impl Algorithm + 'static) {
        self.algorithms.insert(algorithm.name(), Box::new(algorithm));
    }

    pub fn get(&self, name: &str) -> Option<&dyn Algorithm> {
        self.algorithms.get(name).map(|boxed| boxed.as_ref())
    }
}

/// Parse the request JSON into the request type of one algorithm.
pub fn parse_input<T: DeserializeOwned>(input: Value) -> Result<T, ApiError> {
    serde_json::from_value(input)
        .map_err(|err| ApiError::bad_request(format!("invalid input: {err}")))
}

/// Shared check for algorithms that take an array.
pub fn validate_array(array: &[i64]) -> Result<(), ApiError> {
    if array.is_empty() {
        return Err(ApiError::bad_request("array must not be empty"));
    }
    if array.len() > MAX_ARRAY_SIZE {
        return Err(ApiError::bad_request(format!(
            "array has {} items; the limit is {MAX_ARRAY_SIZE}",
            array.len()
        )));
    }
    Ok(())
}
