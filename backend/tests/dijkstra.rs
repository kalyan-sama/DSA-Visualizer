use std::collections::HashMap;

use dsa_visualizer_backend::algorithms::dijkstra::{generate, GraphEdge, Position};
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
    let result = generate(&nodes, &edges, "A", None);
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
fn longer_edge_means_bigger_weight() {
    let nodes: Vec<String> = ["A", "B", "C"].iter().map(|s| s.to_string()).collect();
    let edges = vec![edge("A", "B", 2), edge("A", "C", 10)];
    let result = generate(&nodes, &edges, "A", None);
    let step = &result.steps[0];
    let pos_of = |name: &str| {
        let node = step
            .nodes
            .iter()
            .find(|node| node.cells[0].as_ref().and_then(|c| c.label.as_deref()) == Some(name))
            .unwrap();
        (node.x as f64, node.y as f64)
    };
    let (ax, ay) = pos_of("A");
    let (bx, by) = pos_of("B");
    let (cx, cy) = pos_of("C");
    let light = ((ax - bx).powi(2) + (ay - by).powi(2)).sqrt();
    let heavy = ((ax - cx).powi(2) + (ay - cy).powi(2)).sqrt();
    assert!(
        heavy > light * 1.3,
        "expected the weight 10 edge ({heavy:.1}) to be clearly longer than the weight 2 edge ({light:.1})"
    );
}

#[test]
fn reports_unreachable_nodes() {
    let nodes = vec!["A".to_string(), "B".to_string(), "C".to_string()];
    let edges = vec![edge("A", "B", 1)];
    let result = generate(&nodes, &edges, "A", None);
    let message = &result.steps.last().unwrap().message;
    assert!(message.contains("C: unreachable"), "{message}");
    assert!(message.contains("Unreachable: C"), "{message}");
}

#[test]
fn uses_given_positions() {
    let nodes: Vec<String> = ["A", "B", "C", "D"]
        .iter()
        .map(|s| s.to_string())
        .collect();
    let edges = vec![
        edge("A", "B", 1),
        edge("B", "C", 1),
        edge("C", "D", 1),
        edge("D", "A", 1),
    ];
    let corners = [(100, 100), (200, 100), (200, 200), (100, 200)];
    let positions: HashMap<String, Position> = nodes
        .iter()
        .zip(corners)
        .map(|(name, (x, y))| (name.clone(), Position { x, y }))
        .collect();
    let result = generate(&nodes, &edges, "A", Some(&positions));
    let step = &result.steps[0];
    for node in &step.nodes {
        let name = node.cells[0]
            .as_ref()
            .and_then(|c| c.label.as_deref())
            .unwrap();
        let p = &positions[name];
        assert_eq!((node.x, node.y), (p.x, p.y), "node {name}");
    }
}
