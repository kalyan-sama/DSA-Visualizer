use dsa_visualizer_backend::algorithms::stack::{generate, StackOperation};

#[test]
fn push_and_pop_change_the_stack() {
    let pushed = generate(
        &["a".to_string()],
        Some(&StackOperation::Push {
            value: "b".to_string(),
        }),
    );
    assert_eq!(pushed.steps.last().unwrap().nodes.len(), 2);

    let popped = generate(
        &["a".to_string(), "b".to_string()],
        Some(&StackOperation::Pop),
    );
    assert_eq!(popped.steps.last().unwrap().nodes.len(), 1);
}
