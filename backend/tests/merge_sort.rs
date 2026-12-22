use dsa_visualizer_backend::algorithms::merge_sort::generate;
use dsa_visualizer_backend::model::Cell;

fn values(cells: &[Option<Cell>]) -> Vec<i64> {
    cells.iter().flatten().map(|cell| cell.value).collect()
}

#[test]
fn sorts_the_input() {
    let input = vec![5, 2, 9, 1, 7, 3, 8];
    let result = generate(&input);
    let last = result.steps.last().expect("at least one step");

    let mut expected = input.clone();
    expected.sort();
    assert_eq!(values(&last.nodes[0].cells), expected);
}
