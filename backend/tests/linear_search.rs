use dsa_visualizer_backend::algorithms::linear_search::generate;

#[test]
fn finds_and_misses_the_key() {
    let found = generate(&[4, 2, 9], 9);
    assert_eq!(
        found.steps.last().unwrap().message,
        "Found the key 9 at index 2."
    );

    let missing = generate(&[4, 2, 9], 7);
    assert_eq!(
        missing.steps.last().unwrap().message,
        "Checked all 3 values. The key 7 is not in the array."
    );
}
