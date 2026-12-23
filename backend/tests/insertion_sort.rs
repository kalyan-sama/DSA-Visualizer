use dsa_visualizer_backend::algorithms::insertion_sort::{generate, InsertionSort};
use dsa_visualizer_backend::algorithms::Algorithm;
use dsa_visualizer_backend::model::{Cell, NodeStatus, StepList};
use serde_json::json;

fn values(cells: &[Option<Cell>]) -> Vec<i64> {
    cells.iter().flatten().map(|cell| cell.value).collect()
}

fn final_values(step_list: &StepList) -> Vec<i64> {
    let last = step_list.steps.last().expect("at least one step");
    let mut result = Vec::new();
    for node in &last.nodes {
        result.extend(values(&node.cells));
    }
    result
}

#[test]
fn sorts_the_input() {
    let input = vec![5, 2, 9, 1, 7, 3, 8];
    let result = generate(&input);
    let mut expected = input.clone();
    expected.sort();
    assert_eq!(final_values(&result), expected);
    assert_eq!(result.algorithm, "insertion-sort");
}

#[test]
fn sorts_duplicates_negatives_reversed_and_single_items() {
    let duplicates = vec![4, 1, 4, 2, 1, 3];
    assert_eq!(final_values(&generate(&duplicates)), vec![1, 1, 2, 3, 4, 4]);

    let negatives = vec![-3, 5, -1, 0, 2, -3];
    assert_eq!(final_values(&generate(&negatives)), vec![-3, -3, -1, 0, 2, 5]);

    let reversed = vec![5, 4, 3, 2, 1];
    assert_eq!(final_values(&generate(&reversed)), vec![1, 2, 3, 4, 5]);

    let single = generate(&[7]);
    assert_eq!(final_values(&single), vec![7]);
    let last = single.steps.last().unwrap();
    assert_eq!(last.nodes.len(), 1);
    assert!(last.nodes.iter().all(|node| node.status == NodeStatus::Sorted));
    assert!(last.message.contains("0 comparisons"));
    assert!(last.message.contains("0 shifts"));
}

#[test]
fn already_sorted_uses_no_shifts() {
    let sorted = generate(&[1, 2, 3, 4]);
    let last = sorted.steps.last().unwrap();
    assert_eq!(final_values(&sorted), vec![1, 2, 3, 4]);
    assert!(last.message.contains("3 comparisons"));
    assert!(last.message.contains("0 shifts"));
}

#[test]
fn lifts_key_and_opens_slot_during_passes() {
    let result = generate(&[4, 2, 3]);
    let lifted_step = result
        .steps
        .iter()
        .find(|step| step.nodes.iter().any(|node| node.y < 0))
        .expect("should lift key above the array");

    let hole_count = lifted_step
        .nodes
        .iter()
        .filter(|node| node.y == 0 && node.cells.iter().all(|c| c.is_none()))
        .count();
    assert_eq!(hole_count, 1, "expected exactly one empty slot while key is lifted");

    let last = result.steps.last().unwrap();
    assert!(last.nodes.iter().all(|node| node.y == 0));
    assert!(last.nodes.iter().all(|node| node.status == NodeStatus::Sorted));
    assert!(last.message.contains("[2, 3, 4]"));
    assert!(last.pointers.is_empty());
}

#[test]
fn validates_input_through_algorithm_trait() {
    let algo = InsertionSort;
    assert_eq!(algo.name(), "insertion-sort");
    assert!(algo.run(json!({ "array": [] })).is_err());
    assert!(algo.run(json!({ "array": vec![1; 51] })).is_err());
    assert!(algo.run(json!({ "wrong": [1, 2] })).is_err());

    let ok = algo.run(json!({ "array": [3, 1, 2] })).expect("valid input");
    assert_eq!(final_values(&ok), vec![1, 2, 3]);
}
