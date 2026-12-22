use dsa_visualizer_backend::algorithms::linear_search::generate;

#[test]
fn finds_and_misses_the_key() {
    let found = generate(&[4, 2, 9], 9);
    assert_eq!(
        found.steps.last().unwrap().message,
        "Key 9 found at index 2"
    );

    let missing = generate(&[4, 2, 9], 7);
    assert_eq!(
        missing.steps.last().unwrap().message,
        "Key 7 not found in the array"
    );
}
