//! Dijkstra's shortest path on a weighted, undirected graph.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::algorithms::{parse_input, Algorithm};
use crate::error::ApiError;
use crate::model::{Cell, NodeStatus, StepList};
use crate::visualizer::Visualizer;

/// Largest graph the API accepts. Big graphs make too many steps.
pub const MAX_GRAPH_NODES: usize = 15;
/// Largest number of edges the API accepts.
pub const MAX_GRAPH_EDGES: usize = 40;

/// Size multiplier for the node the algorithm works on now.
const CURRENT_SCALE: f32 = 1.4;
/// How far the picked node moves toward the current node (share of the gap).
const PULL_FACTOR: f64 = 0.35;
/// How far every other unvisited node moves away from the current node.
const PUSH_FACTOR: f64 = 0.10;
/// Smallest gap to keep when a node moves toward the current node.
const MIN_PULL_GAP: f64 = 105.0;

pub struct Dijkstra;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphEdge {
    pub source: String,
    pub target: String,
    pub weight: i64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Position {
    pub x: i64,
    pub y: i64,
}

#[derive(Debug, Deserialize)]
pub struct DijkstraRequest {
    pub nodes: Vec<String>,
    pub edges: Vec<GraphEdge>,
    pub start: String,
    /// Optional node positions chosen by the caller, for example a shape.
    /// When set, the layout step is skipped and these positions are used.
    #[serde(default)]
    pub positions: Option<HashMap<String, Position>>,
}

impl Algorithm for Dijkstra {
    fn name(&self) -> &'static str {
        "dijkstra"
    }

    fn run(&self, input: Value) -> Result<StepList, ApiError> {
        let req: DijkstraRequest = parse_input(input)?;
        validate(&req)?;
        Ok(generate(
            &req.nodes,
            &req.edges,
            &req.start,
            req.positions.as_ref(),
        ))
    }
}

fn validate(req: &DijkstraRequest) -> Result<(), ApiError> {
    if req.nodes.is_empty() {
        return Err(ApiError::bad_request("nodes must not be empty"));
    }
    if req.nodes.len() > MAX_GRAPH_NODES {
        return Err(ApiError::bad_request(format!(
            "graph has {} nodes; the limit is {MAX_GRAPH_NODES}",
            req.nodes.len()
        )));
    }
    if req.edges.len() > MAX_GRAPH_EDGES {
        return Err(ApiError::bad_request(format!(
            "graph has {} edges; the limit is {MAX_GRAPH_EDGES}",
            req.edges.len()
        )));
    }
    for (i, name) in req.nodes.iter().enumerate() {
        if name.trim().is_empty() {
            return Err(ApiError::bad_request("node names must not be empty"));
        }
        if req.nodes[..i].contains(name) {
            return Err(ApiError::bad_request(format!("duplicate node: {name}")));
        }
    }
    for edge in &req.edges {
        if !req.nodes.contains(&edge.source) || !req.nodes.contains(&edge.target) {
            return Err(ApiError::bad_request(format!(
                "edge {} - {} uses an unknown node",
                edge.source, edge.target
            )));
        }
        if edge.source == edge.target {
            return Err(ApiError::bad_request(format!(
                "self loop on node {} is not supported",
                edge.source
            )));
        }
        if edge.weight < 0 {
            return Err(ApiError::bad_request(
                "Dijkstra needs weights of 0 or more",
            ));
        }
    }
    if !req.nodes.contains(&req.start) {
        return Err(ApiError::bad_request(format!(
            "start node {} is not in nodes",
            req.start
        )));
    }
    if let Some(positions) = &req.positions {
        for name in &req.nodes {
            if !positions.contains_key(name) {
                return Err(ApiError::bad_request(format!(
                    "position for node {name} is missing"
                )));
            }
        }
        for name in positions.keys() {
            if !req.nodes.contains(name) {
                return Err(ApiError::bad_request(format!(
                    "position for unknown node: {name}"
                )));
            }
        }
    }
    Ok(())
}

/// Cost of one layout: crossings between edges are expensive, and an edge
/// that is far from its weighted rest length adds a small cost.
fn layout_cost(
    pos: &[(f64, f64)],
    links: &[(usize, usize, f64)],
    crossing_cost: f64,
    length_cost: f64,
) -> f64 {
    let mut cost = 0.0;
    for &(a, b, rest) in links {
        let d = ((pos[a].0 - pos[b].0).powi(2) + (pos[a].1 - pos[b].1).powi(2)).sqrt();
        let err = (d - rest) / rest;
        cost += length_cost * err * err;
    }
    for i in 0..links.len() {
        for j in (i + 1)..links.len() {
            let (a, b, _) = links[i];
            let (c, d, _) = links[j];
            if a == c || a == d || b == c || b == d {
                continue;
            }
            if segments_cross(pos[a], pos[b], pos[c], pos[d]) {
                cost += crossing_cost;
            }
        }
    }
    cost
}

/// True when two segments cross or lie on top of each other.
fn segments_cross(p1: (f64, f64), p2: (f64, f64), p3: (f64, f64), p4: (f64, f64)) -> bool {
    let orient = |a: (f64, f64), b: (f64, f64), c: (f64, f64)| {
        (b.0 - a.0) * (c.1 - a.1) - (b.1 - a.1) * (c.0 - a.0)
    };
    let o1 = orient(p1, p2, p3);
    let o2 = orient(p1, p2, p4);
    let o3 = orient(p3, p4, p1);
    let o4 = orient(p3, p4, p2);
    let eps = 1e-6;
    if ((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps))
        && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))
    {
        return true;
    }
    // Collinear edges that overlap also count as a crossing.
    if o1.abs() <= eps && o2.abs() <= eps && o3.abs() <= eps && o4.abs() <= eps {
        let axis_x = (p2.0 - p1.0).abs() >= (p2.1 - p1.1).abs();
        let proj = |p: (f64, f64)| if axis_x { p.0 } else { p.1 };
        let (a1, a2) = (proj(p1).min(proj(p2)), proj(p1).max(proj(p2)));
        let (b1, b2) = (proj(p3).min(proj(p4)), proj(p3).max(proj(p4)));
        return (a2.min(b2) - a1.max(b1)) > 1.0;
    }
    false
}

/// Place every node with a small force-directed layout, chosen by the backend.
/// Connected nodes pull together and every pair pushes apart. The weight only
/// sets a soft rest length for each edge, so a heavy edge looks longer without
/// fixing the exact length. After the forces, node positions are swapped while
/// that removes crossings between edges. The result is deterministic, so the
/// same graph always looks the same.
fn layout(nodes: &[String], edges: &[GraphEdge]) -> HashMap<String, (i64, i64)> {
    const CENTER_X: f64 = 420.0;
    const CENTER_Y: f64 = 320.0;
    const MIN_GAP: f64 = 120.0;
    /// Repulsion size for the force between every pair of nodes.
    const REPULSION: f64 = 62.0;
    /// Rest length of an edge with weight 0, in layout pixels.
    const BASE_EDGE_LEN: f64 = 80.0;
    /// Extra rest length for each unit of weight. Heavy edges are longer.
    const EDGE_LEN_PER_WEIGHT: f64 = 14.0;
    /// Largest weight used for layout, so huge weights do not blow up the graph.
    const MAX_LAYOUT_WEIGHT: i64 = 10;
    /// Soft spring strength. It keeps the weight hint and leaves room for the
    /// step animation that pulls nodes toward their parent.
    const SPRING: f64 = 1.6;
    /// Cost of one crossing between two edges.
    const CROSSING_COST: f64 = 100.0;
    /// Cost of an edge whose length is far from its rest length.
    const LENGTH_COST: f64 = 9.0;
    /// Number of different starts tried for the crossing cleanup.
    const RESTARTS: usize = 3;

    let count = nodes.len();
    let index: HashMap<&str, usize> = nodes
        .iter()
        .enumerate()
        .map(|(i, name)| (name.as_str(), i))
        .collect();
    let links: Vec<(usize, usize, f64)> = edges
        .iter()
        .filter_map(|edge| {
            let a = *index.get(edge.source.as_str())?;
            let b = *index.get(edge.target.as_str())?;
            let weight = edge.weight.clamp(0, MAX_LAYOUT_WEIGHT) as f64;
            let rest = BASE_EDGE_LEN + EDGE_LEN_PER_WEIGHT * weight;
            Some((a, b, rest))
        })
        .collect();

    if count == 1 {
        let mut out = HashMap::new();
        out.insert(nodes[0].clone(), (CENTER_X as i64, CENTER_Y as i64));
        return out;
    }

    let mut best_pos: Option<Vec<(f64, f64)>> = None;
    let mut best_cost = f64::INFINITY;

    for restart in 0..RESTARTS {
        // Start on a circle, then let the forces move the nodes.
        let offset = restart as f64 * 0.7;
        let mut pos: Vec<(f64, f64)> = (0..count)
            .map(|i| {
                let angle = 2.0 * std::f64::consts::PI * i as f64 / count as f64
                    - std::f64::consts::FRAC_PI_2
                    + offset;
                (190.0 * angle.cos(), 190.0 * angle.sin())
            })
            .collect();

        let mut temperature = 90.0_f64;
        for _ in 0..180 {
            let mut disp = vec![(0.0_f64, 0.0_f64); count];

            // Push every pair of nodes apart.
            for i in 0..count {
                for j in (i + 1)..count {
                    let mut dx = pos[i].0 - pos[j].0;
                    let mut dy = pos[i].1 - pos[j].1;
                    let mut d = (dx * dx + dy * dy).sqrt();
                    if d < 0.01 {
                        dx = 1.0;
                        dy = 0.5 * (j - i + 1) as f64;
                        d = (dx * dx + dy * dy).sqrt();
                    }
                    let force = REPULSION * REPULSION / d;
                    let ux = dx / d;
                    let uy = dy / d;
                    disp[i].0 += ux * force;
                    disp[i].1 += uy * force;
                    disp[j].0 -= ux * force;
                    disp[j].1 -= uy * force;
                }
            }

            // Each edge is a soft spring toward its weighted rest length.
            for &(a, b, rest) in &links {
                let dx = pos[a].0 - pos[b].0;
                let dy = pos[a].1 - pos[b].1;
                let d = (dx * dx + dy * dy).sqrt().max(0.01);
                let force = (d - rest) * SPRING;
                let ux = dx / d;
                let uy = dy / d;
                disp[a].0 -= ux * force;
                disp[a].1 -= uy * force;
                disp[b].0 += ux * force;
                disp[b].1 += uy * force;
            }

            for i in 0..count {
                let (dx, dy) = disp[i];
                let len = (dx * dx + dy * dy).sqrt();
                if len > 0.0 {
                    let step = len.min(temperature);
                    pos[i].0 += dx / len * step;
                    pos[i].1 += dy / len * step;
                }
            }
            temperature = (temperature * 0.96).max(1.0);
        }

        // Center the picture.
        let mean_x = pos.iter().map(|p| p.0).sum::<f64>() / count as f64;
        let mean_y = pos.iter().map(|p| p.1).sum::<f64>() / count as f64;
        for p in pos.iter_mut() {
            p.0 -= mean_x;
            p.1 -= mean_y;
        }

        // Swap node positions while that lowers the cost, so fewer edges cross.
        let mut cost = layout_cost(&pos, &links, CROSSING_COST, LENGTH_COST);
        loop {
            let mut changed = false;
            for i in 0..count {
                for j in (i + 1)..count {
                    pos.swap(i, j);
                    let next = layout_cost(&pos, &links, CROSSING_COST, LENGTH_COST);
                    if next + 1e-9 < cost {
                        cost = next;
                        changed = true;
                    } else {
                        pos.swap(i, j);
                    }
                }
            }
            if !changed {
                break;
            }
        }

        if cost < best_cost {
            best_cost = cost;
            best_pos = Some(pos);
        }
    }

    let mut pos = best_pos.expect("layout has at least one restart");

    // Push the picture apart when two nodes are closer than MIN_GAP.
    let mut min_dist = f64::INFINITY;
    for i in 0..count {
        for j in (i + 1)..count {
            let d = ((pos[i].0 - pos[j].0).powi(2) + (pos[i].1 - pos[j].1).powi(2)).sqrt();
            min_dist = min_dist.min(d);
        }
    }
    if min_dist < MIN_GAP && min_dist > 0.0 {
        let factor = (MIN_GAP / min_dist).min(2.5);
        for p in pos.iter_mut() {
            p.0 *= factor;
            p.1 *= factor;
        }
    }

    nodes
        .iter()
        .enumerate()
        .map(|(i, name)| {
            (
                name.clone(),
                (
                    (CENTER_X + pos[i].0).round() as i64,
                    (CENTER_Y + pos[i].1).round() as i64,
                ),
            )
        })
        .collect()
}

/// Show `label`, and the distance as a second cell when it is known.
fn set_distance(vis: &mut Visualizer, id: &str, label: &str, distance: Option<i64>) {
    let mut cells = vec![Some(Cell::text(label))];
    if let Some(distance) = distance {
        cells.push(Some(Cell::plain(distance)));
    }
    vis.set_cells(id, cells);
}

/// Build the full list of steps for Dijkstra's algorithm.
/// `positions` is optional: when given, these node positions replace the
/// automatic layout (for example, the frontend's generated shapes).
pub fn generate(
    nodes: &[String],
    edges: &[GraphEdge],
    start: &str,
    positions: Option<&HashMap<String, Position>>,
) -> StepList {
    let input = json!({
        "nodes": nodes,
        "edges": edges,
        "start": start,
        "positions": positions,
    });
    let mut vis = Visualizer::new();

    let base: HashMap<String, (i64, i64)> = match positions {
        Some(given) => given
            .iter()
            .map(|(name, p)| (name.clone(), (p.x, p.y)))
            .collect(),
        None => layout(nodes, edges),
    };
    let ids: HashMap<&str, String> = nodes
        .iter()
        .map(|name| {
            let (x, y) = base[name.as_str()];
            (name.as_str(), vis.add_text_node(name, x, y))
        })
        .collect();
    let mut pos: HashMap<&str, (f64, f64)> = nodes
        .iter()
        .map(|name| {
            let (x, y) = base[name.as_str()];
            (name.as_str(), (x as f64, y as f64))
        })
        .collect();
    for edge in edges {
        vis.add_weighted_edge(&ids[edge.source.as_str()], &ids[edge.target.as_str()], edge.weight);
    }

    let mut dist: HashMap<&str, i64> = HashMap::new();
    let mut parent: HashMap<&str, &str> = HashMap::new();
    let mut visited: Vec<&str> = Vec::new();
    dist.insert(start, 0);

    set_distance(&mut vis, &ids[start], start, Some(0));
    vis.set_status(&ids[start], NodeStatus::Active);
    vis.set_scale(&ids[start], CURRENT_SCALE);
    vis.snapshot(format!("Start at {start}. Its distance is 0."));

    let mut current: &str = start;
    loop {
        let current_dist = dist[current];
        let current_id = &ids[current];

        for edge in edges {
            let other = if edge.source == current {
                edge.target.as_str()
            } else if edge.target == current {
                edge.source.as_str()
            } else {
                continue;
            };
            if visited.contains(&other) {
                continue;
            }

            let edge_source = &ids[edge.source.as_str()];
            let edge_target = &ids[edge.target.as_str()];
            let other_id = &ids[other];

            // Yellow edge and node, plus a dotted flow from current to other.
            vis.set_edge_status(edge_source, edge_target, NodeStatus::Active);
            vis.set_edge_flow(edge_source, edge_target, current_id, other_id);
            vis.set_status(other_id, NodeStatus::Active);
            let candidate = current_dist + edge.weight;
            vis.snapshot(format!(
                "Check edge {current} - {other} (weight {}): path length {current_dist} + {} = {candidate}.",
                edge.weight, edge.weight
            ));

            let old = dist.get(other).copied();
            if old.map_or(true, |old| candidate < old) {
                dist.insert(other, candidate);
                parent.insert(other, current);
                set_distance(&mut vis, other_id, other, Some(candidate));
                vis.snapshot(format!(
                    "New best distance to {other}: {candidate}. Best path so far: {current} to {other}."
                ));
            } else {
                vis.snapshot(format!(
                    "No change. {other} keeps distance {}; {candidate} is not smaller.",
                    old.unwrap_or(candidate)
                ));
            }

            // End of the check: clear the flow and the yellow marks.
            vis.clear_edge_flow(edge_source, edge_target);
            vis.set_edge_status(edge_source, edge_target, NodeStatus::Normal);
            vis.set_status(other_id, NodeStatus::Normal);
        }

        visited.push(current);
        vis.set_status(current_id, NodeStatus::Sorted);
        vis.clear_scale(current_id);
        vis.snapshot(format!(
            "Visit {current}. Its shortest distance is {current_dist}."
        ));

        // Pick the unvisited reachable node with the smallest distance.
        let next = nodes
            .iter()
            .filter(|name| !visited.contains(&name.as_str()))
            .filter_map(|name| dist.get(name.as_str()).map(|&d| (name.as_str(), d)))
            .min_by_key(|&(_, d)| d);
        let Some((next, next_dist)) = next else {
            break;
        };
        let next_id = &ids[next];

        // Move the picked node toward the current node and push the other
        // unvisited nodes a bit farther away.
        let (cx, cy) = pos[current];
        let (ox, oy) = pos[next];
        let dx = cx - ox;
        let dy = cy - oy;
        let gap = (dx * dx + dy * dy).sqrt();
        if gap > 0.0 {
            let move_by = (gap * PULL_FACTOR).min((gap - MIN_PULL_GAP).max(0.0));
            let nx = ox + dx / gap * move_by;
            let ny = oy + dy / gap * move_by;
            pos.insert(next, (nx, ny));
            vis.set_position(next_id, nx.round() as i64, ny.round() as i64);
        }
        for name in nodes.iter().map(|name| name.as_str()) {
            if name == next || visited.contains(&name) {
                continue;
            }
            let (ox, oy) = pos[name];
            let dx = ox - cx;
            let dy = oy - cy;
            let gap = (dx * dx + dy * dy).sqrt();
            if gap <= 0.0 {
                continue;
            }
            let nx = ox + dx * PUSH_FACTOR;
            let ny = oy + dy * PUSH_FACTOR;
            pos.insert(name, (nx, ny));
            vis.set_position(&ids[name], nx.round() as i64, ny.round() as i64);
        }

        // The best edge to the picked node is part of the shortest path: green.
        let parent_of_next = parent[next];
        for edge in edges {
            let connects = (edge.source == parent_of_next && edge.target == next)
                || (edge.target == parent_of_next && edge.source == next);
            if connects {
                vis.set_edge_status(
                    &ids[edge.source.as_str()],
                    &ids[edge.target.as_str()],
                    NodeStatus::Sorted,
                );
            }
        }
        vis.set_status(next_id, NodeStatus::Active);
        vis.set_scale(next_id, CURRENT_SCALE);
        vis.snapshot(format!(
            "Pick {next} because it has the smallest distance: {next_dist}. The best path to {next} comes from {parent_of_next}."
        ));
        current = next;
    }

    let mut parts: Vec<String> = nodes
        .iter()
        .map(|name| match dist.get(name.as_str()) {
            Some(d) => format!("{name}: {d}"),
            None => format!("{name}: unreachable"),
        })
        .collect();
    parts.sort();
    let unreachable: Vec<&str> = nodes
        .iter()
        .filter(|name| !dist.contains_key(name.as_str()))
        .map(|name| name.as_str())
        .collect();
    let mut message = format!(
        "Done. Shortest distances from {start}: {}.",
        parts.join(", ")
    );
    if !unreachable.is_empty() {
        message.push_str(&format!(" Unreachable: {}", unreachable.join(", ")));
    }
    vis.snapshot(message);

    vis.into_step_list("dijkstra", input)
}
