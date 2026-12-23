use dsa_visualizer_backend::algorithms::quick_sort::generate;
use dsa_visualizer_backend::model::{Cell, NodeStatus};

fn values(cells: &[Option<Cell>]) -> Vec<i64> {
    cells.iter().flatten().map(|cell| cell.value).collect()
}

fn final_values(step_list: &dsa_visualizer_backend::model::StepList) -> Vec<i64> {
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
}

#[test]
fn sorts_duplicates_and_single_items() {
    let duplicates = vec![4, 1, 4, 2, 1, 3];
    let result = generate(&duplicates);
    assert_eq!(final_values(&result), vec![1, 1, 2, 3, 4, 4]);

    let single = generate(&[7]);
    assert_eq!(final_values(&single), vec![7]);
    let last = single.steps.last().unwrap();
    assert!(last.nodes.iter().all(|node| node.status == NodeStatus::Sorted));
}

#[test]
fn ends_with_sorted_nodes_and_clear_message() {
    let result = generate(&[3, 1, 2]);
    let last = result.steps.last().unwrap();
    assert!(last.nodes.iter().all(|node| node.status == NodeStatus::Sorted));
    assert!(last.message.contains("[1, 2, 3]"));
    assert!(last.pointers.is_empty());
}
