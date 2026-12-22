use dsa_visualizer_backend::algorithms::dijkstra::{generate, GraphEdge};
use dsa_visualizer_backend::model::{NodeStatus, Step};

fn edge(source: &str, target: &str, weight: i64) -> GraphEdge {
    GraphEdge {
        source: source.to_string(),
        target: target.to_string(),
        weight,
    }
}

#[test]
fn computes_shortest_distances() {
    let nodes: Vec<String> = ["A", "B", "C", "D"].iter().map(|s| s.to_string()).collect();
    let edges = vec![
        edge("A", "B", 4),
        edge("A", "C", 2),
        edge("B", "C", 1),
        edge("C", "D", 3),
        edge("B", "D", 10),
    ];
    let result = generate(&nodes, &edges, "A");
    let message = &result.steps.last().unwrap().message;
    assert!(message.contains("A: 0"), "{message}");
    assert!(message.contains("B: 3"), "{message}");
    assert!(message.contains("C: 2"), "{message}");
    assert!(message.contains("D: 5"), "{message}");

    // A checked edge carries a flow from one node to another.
    let has_flow = result.steps.iter().any(|step| {
        step.edges
            .iter()
            .any(|edge| edge.flow.as_ref().is_some_and(|flow| flow.from != flow.to))
    });
    assert!(has_flow, "expected a step with an edge flow");

    // The current node is drawn larger at some step.
    let has_larger = result
        .steps
        .iter()
        .any(|step| step.nodes.iter().any(|node| node.scale.is_some_and(|s| s > 1.0)));
    assert!(has_larger, "expected a step with a larger node");

    // When C is picked, the best edge A - C is green and C is the big node.
    let id_of = |step: &Step, name: &str| {
        step.nodes
            .iter()
            .find(|node| node.cells[0].as_ref().and_then(|c| c.label.as_deref()) == Some(name))
            .unwrap()
            .id
            .clone()
    };
    let pick_c = result
        .steps
        .iter()
        .find(|step| step.message.starts_with("Pick C "))
        .expect("expected a step that picks C");
    let a = id_of(pick_c, "A");
    let c = id_of(pick_c, "C");
    let green = pick_c.edges.iter().any(|edge| {
        edge.status == NodeStatus::Sorted
            && ((edge.source == a && edge.target == c) || (edge.source == c && edge.target == a))
    });
    assert!(green, "expected the A - C edge to be green when C is picked");
    let c_node = pick_c.nodes.iter().find(|node| node.id == c).unwrap();
    assert!(c_node.scale.is_some_and(|s| s > 1.0), "expected C to be larger");
}

#[test]
fn reports_unreachable_nodes() {
    let nodes = vec!["A".to_string(), "B".to_string(), "C".to_string()];
    let edges = vec![edge("A", "B", 1)];
    let result = generate(&nodes, &edges, "A");
    let message = &result.steps.last().unwrap().message;
    assert!(message.contains("C: unreachable"), "{message}");
    assert!(message.contains("Unreachable: C"), "{message}");
}
