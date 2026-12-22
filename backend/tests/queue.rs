use dsa_visualizer_backend::algorithms::queue::{generate, QueueOperation};

#[test]
fn enqueue_and_dequeue_change_the_queue() {
    let enqueued = generate(
        &["a".to_string()],
        Some(&QueueOperation::Enqueue {
            value: "b".to_string(),
        }),
    );
    assert_eq!(enqueued.steps.last().unwrap().nodes.len(), 2);

    let dequeued = generate(
        &["a".to_string(), "b".to_string()],
        Some(&QueueOperation::Dequeue),
    );
    assert_eq!(dequeued.steps.last().unwrap().nodes.len(), 1);
}
