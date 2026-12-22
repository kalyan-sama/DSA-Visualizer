use dsa_visualizer_backend::algorithms::binary_search::generate;

#[test]
fn finds_and_misses_the_key() {
    let found = generate(&[1, 3, 5, 7, 9], 7);
    assert_eq!(
        found.steps.last().unwrap().message,
        "Key 7 found at index 3"
    );

    let missing = generate(&[1, 3, 5, 7, 9], 4);
    assert_eq!(
        missing.steps.last().unwrap().message,
        "Key 4 not found in the array"
    );
}
