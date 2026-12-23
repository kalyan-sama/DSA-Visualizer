use dsa_visualizer_backend::algorithms::bst::{generate, BstOperation};
use dsa_visualizer_backend::model::Step;

fn node_values(step: &Step) -> Vec<i64> {
    let mut values: Vec<i64> = step
        .nodes
        .iter()
        .filter_map(|node| node.cells.first().and_then(|cell| cell.as_ref()))
        .map(|cell| cell.value)
        .collect();
    values.sort();
    values
}

#[test]
fn draws_tree_without_operation() {
    let result = generate(&[50, 20, 60], None);
    assert_eq!(node_values(&result.steps[0]), vec![20, 50, 60]);
    assert_eq!(result.steps[0].edges.len(), 2);
}

#[test]
fn insert_adds_node() {
    let result = generate(&[50, 20, 60], Some(&BstOperation::Insert { value: 30 }));
    assert_eq!(node_values(result.steps.last().unwrap()), vec![20, 30, 50, 60]);

    let duplicate = generate(&[50, 20], Some(&BstOperation::Insert { value: 20 }));
    assert_eq!(node_values(duplicate.steps.last().unwrap()), vec![20, 50]);
}

#[test]
fn search_finds_and_misses() {
    let found = generate(&[50, 20, 60, 10], Some(&BstOperation::Search { value: 10 }));
    assert!(found.steps.iter().any(|step| step.message == "Found 10 in the tree."));

    let missing = generate(&[50, 20, 60], Some(&BstOperation::Search { value: 99 }));
    assert!(missing
        .steps
        .iter()
        .any(|step| step.message == "Reached a missing child. 99 is not in the tree."));
}

#[test]
fn delete_handles_leaf_one_child_and_two_children() {
    let leaf = generate(&[50, 20, 60, 10], Some(&BstOperation::Delete { value: 10 }));
    assert_eq!(node_values(leaf.steps.last().unwrap()), vec![20, 50, 60]);

    let one_child = generate(&[50, 20, 60, 10], Some(&BstOperation::Delete { value: 20 }));
    assert_eq!(node_values(one_child.steps.last().unwrap()), vec![10, 50, 60]);

    let two_children = generate(
        &[50, 30, 70, 20, 40, 60, 80],
        Some(&BstOperation::Delete { value: 50 }),
    );
    assert_eq!(
        node_values(two_children.steps.last().unwrap()),
        vec![20, 30, 40, 60, 70, 80]
    );
}
