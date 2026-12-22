use dsa_visualizer_backend::algorithms::linked_list::{generate, LinkedListOperation};

#[test]
fn insert_and_delete_change_the_list() {
    let inserted = generate(
        &["a".to_string(), "c".to_string()],
        Some(&LinkedListOperation::InsertAt {
            value: "b".to_string(),
            index: 1,
        }),
    );
    assert_eq!(inserted.steps.last().unwrap().nodes.len(), 3);

    let deleted = generate(
        &["a".to_string(), "b".to_string()],
        Some(&LinkedListOperation::DeleteAt { index: 0 }),
    );
    let last = deleted.steps.last().unwrap();
    assert_eq!(last.nodes.len(), 1);
    assert_eq!(last.nodes[0].cells[0].as_ref().unwrap().label.as_deref(), Some("b"));
}
