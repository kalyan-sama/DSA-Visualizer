import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactFlow, {
  BaseEdge,
  Background,
  Controls,
  Edge,
  EdgeLabelRenderer,
  EdgeProps,
  Node,
  ReactFlowInstance,
  useEdgesState,
  useNodesState,
} from "reactflow";
import "reactflow/dist/style.css";
import { ApiStep, NodeStatus, fetchSteps } from "../api/steps";
import StepMessage from "./StepMessage";

const STEP_DELAY_MS = 1000;
const MAX_NODES = 15;
const MAX_EDGES = 40;
const NODE_SIZE = 64;
const FIT_PADDING = 0.26;

interface GraphEdgeInput {
  source: string;
  target: string;
  weight: number;
}

type GraphPositions = Record<string, { x: number; y: number }>;

const SHAPE_CENTER = { x: 420, y: 320 };
/** Gap between node centers in a shape, wide enough for labels. */
const SHAPE_SPACING = 170;
const MIN_NODE_CLEARANCE = 62;

interface Point {
  x: number;
  y: number;
}

interface ShapeTemplate {
  offsets: Point[];
  baseEdges: [number, number][];
}

function ringShape(count: number, radius: number): ShapeTemplate {
  const offsets: Point[] = [];
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
    offsets.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  }
  const baseEdges: [number, number][] = offsets.map((_, i) => [
    i,
    (i + 1) % count,
  ]);
  return { offsets, baseEdges };
}

/** Fixed shapes so every generated graph has a clean, regular layout. */
const SHAPE_TEMPLATES: ShapeTemplate[] = (() => {
  const half = SHAPE_SPACING / 2;
  const square: ShapeTemplate = {
    offsets: [
      { x: -half, y: -half },
      { x: half, y: -half },
      { x: half, y: half },
      { x: -half, y: half },
    ],
    baseEdges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ],
  };

  // 3 columns and 2 rows, a rectangle.
  const rowGap = SHAPE_SPACING * 0.55;
  const gridOffsets: Point[] = [];
  for (const y of [-rowGap, rowGap]) {
    for (const x of [-SHAPE_SPACING, 0, SHAPE_SPACING]) {
      gridOffsets.push({ x, y });
    }
  }
  const grid: ShapeTemplate = {
    offsets: gridOffsets,
    baseEdges: [
      [0, 1],
      [1, 2],
      [3, 4],
      [4, 5],
      [0, 3],
      [1, 4],
      [2, 5],
    ],
  };

  return [
    square,
    ringShape(5, SHAPE_SPACING * 0.85),
    ringShape(6, SHAPE_SPACING * 0.9),
    grid,
  ];
})();

function turn(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point) {
  const eps = 1e-6;
  const o1 = turn(a, b, c);
  const o2 = turn(a, b, d);
  const o3 = turn(c, d, a);
  const o4 = turn(c, d, b);
  return (
    ((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
    ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))
  );
}

function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)
  );
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Count pairs of edges that cross each other. */
function crossingCount(pos: GraphPositions, edges: GraphEdgeInput[]): number {
  let count = 0;
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i];
      const b = edges[j];
      if (
        a.source === b.source ||
        a.source === b.target ||
        a.target === b.source ||
        a.target === b.target
      ) {
        continue;
      }
      const pa = pos[a.source];
      const pb = pos[a.target];
      const pc = pos[b.source];
      const pd = pos[b.target];
      if (!pa || !pb || !pc || !pd) continue;
      if (segmentsCross(pa, pb, pc, pd)) count++;
    }
  }
  return count;
}

/** Count edges that pass too close to a node that is not an end of the edge. */
function edgeNodeHits(
  pos: GraphPositions,
  names: string[],
  edges: GraphEdgeInput[]
): number {
  let hits = 0;
  for (const edge of edges) {
    const a = pos[edge.source];
    const b = pos[edge.target];
    if (!a || !b) continue;
    for (const name of names) {
      if (name === edge.source || name === edge.target) continue;
      const p = pos[name];
      if (p && distanceToSegment(p, a, b) < MIN_NODE_CLEARANCE) hits++;
    }
  }
  return hits;
}

function layoutScore(
  pos: GraphPositions,
  names: string[],
  edges: GraphEdgeInput[]
): number {
  return crossingCount(pos, edges) * 1000 + edgeNodeHits(pos, names, edges) * 10;
}

/**
 * Swap which node sits on which spot until no edge crosses another edge
 * and no edge runs through a node. Returns the input when it is already clean.
 */
function swapToClean(
  names: string[],
  edges: GraphEdgeInput[],
  slots: Point[]
): { positions: GraphPositions; score: number } {
  const order = names.map((_, i) => i);
  const build = () => {
    const out: GraphPositions = {};
    names.forEach((name, i) => {
      const slot = slots[order[i]];
      out[name] = { x: Math.round(slot.x), y: Math.round(slot.y) };
    });
    return out;
  };
  let positions = build();
  let score = layoutScore(positions, names, edges);
  for (let pass = 0; pass < 8 && score > 0; pass++) {
    let changed = false;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        [order[i], order[j]] = [order[j], order[i]];
        const nextPositions = build();
        const nextScore = layoutScore(nextPositions, names, edges);
        if (nextScore < score) {
          positions = nextPositions;
          score = nextScore;
          changed = true;
        } else {
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
    }
    if (!changed) break;
  }
  return { positions, score };
}

/** Try the given spots with a few random start orders and keep the best. */
function trySlots(
  names: string[],
  edges: GraphEdgeInput[],
  slots: Point[],
  restarts: number,
  best: { positions: GraphPositions; score: number }
) {
  for (let start = 0; start < restarts && best.score > 0; start++) {
    const shuffled = [...slots];
    if (start > 0) {
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
    }
    const trial = swapToClean(names, edges, shuffled);
    if (trial.score < best.score) best = trial;
  }
  return best;
}

/** Pick clean positions for the graph, keeping the current shape when possible. */
function cleanLayout(
  names: string[],
  edges: GraphEdgeInput[],
  base: GraphPositions
): GraphPositions {
  if (layoutScore(base, names, edges) === 0) return base;

  // First try the current spots: only move node names to other spots.
  const baseSlots = names.map((name) => base[name]);
  let best = swapToClean(names, edges, baseSlots);

  // If the shape itself is the problem, try the same names on a ring.
  if (best.score > 0 && names.length > 2) {
    const radius = Math.max(
      SHAPE_SPACING * 0.9,
      (SHAPE_SPACING * names.length) / (2 * Math.PI)
    );
    const ringSlots: Point[] = names.map((_, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / names.length;
      return {
        x: SHAPE_CENTER.x + radius * Math.cos(angle),
        y: SHAPE_CENTER.y + radius * Math.sin(angle),
      };
    });
    best = trySlots(names, edges, ringSlots, 6, best);
  }

  // Some graphs have one node inside the ring, so try a wheel shape too.
  if (best.score > 0 && names.length >= 4) {
    const outer = names.length - 1;
    const radius = Math.max(
      SHAPE_SPACING * 0.9,
      (MIN_NODE_CLEARANCE + 16) / Math.cos(Math.PI / outer)
    );
    const wheelSlots: Point[] = [];
    for (let i = 0; i < outer; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / outer;
      wheelSlots.push({
        x: SHAPE_CENTER.x + radius * Math.cos(angle),
        y: SHAPE_CENTER.y + radius * Math.sin(angle),
      });
    }
    wheelSlots.push({ ...SHAPE_CENTER });
    best = trySlots(names, edges, wheelSlots, 4, best);
  }
  return best.positions;
}

/** Pick a free spot for an extra node, away from all nodes already placed. */
function nextNodePosition(positions: GraphPositions): Point {
  const pts = Object.values(positions);
  if (pts.length === 0) return { ...SHAPE_CENTER };
  const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
  const cy = pts.reduce((sum, p) => sum + p.y, 0) / pts.length;
  let best: Point = { x: cx + SHAPE_SPACING, y: cy };
  let bestGap = -1;
  for (const factor of [0.95, 1.5, 2.1]) {
    const radius = SHAPE_SPACING * factor;
    let ringBest: Point = best;
    let ringGap = -1;
    for (let k = 0; k < 24; k++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * k) / 24;
      const p = {
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
      };
      const gap = Math.min(...pts.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
      if (gap > ringGap) {
        ringGap = gap;
        ringBest = p;
      }
    }
    if (ringGap > bestGap) {
      bestGap = ringGap;
      best = ringBest;
    }
    // Stop at the smallest ring that has enough room.
    if (ringGap >= SHAPE_SPACING * 0.8) break;
  }
  return { x: Math.round(best.x), y: Math.round(best.y) };
}

/** Build a small connected graph on a fixed shape, with random weights. */
function generateRandomGraph() {
  const shape =
    SHAPE_TEMPLATES[Math.floor(Math.random() * SHAPE_TEMPLATES.length)];
  const count = shape.offsets.length;
  const nodes = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(0, count).split("");

  const positions: GraphPositions = {};
  nodes.forEach((name, i) => {
    positions[name] = {
      x: Math.round(SHAPE_CENTER.x + shape.offsets[i].x),
      y: Math.round(SHAPE_CENTER.y + shape.offsets[i].y),
    };
  });

  const edges: GraphEdgeInput[] = [];
  const used = new Set<string>();
  const keyOf = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`);
  const indexOf = new Map(nodes.map((name, i) => [name, i]));

  const addIndexEdge = (i: number, j: number) => {
    const key = keyOf(i, j);
    if (i === j || used.has(key) || edges.length >= MAX_EDGES) return false;
    used.add(key);
    edges.push({
      source: nodes[i],
      target: nodes[j],
      weight: 1 + Math.floor(Math.random() * 10),
    });
    return true;
  };

  // The outline of the shape is always connected.
  for (const [i, j] of shape.baseEdges) addIndexEdge(i, j);

  // Add one or two extra edges. Keep the shape clean: no edge crosses
  // another edge, and no edge passes close to a node.
  const candidates: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      if (!used.has(keyOf(i, j))) candidates.push([i, j]);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const extra = 1 + Math.floor(Math.random() * 2);
  let added = 0;
  for (const [i, j] of candidates) {
    if (added >= extra) break;
    const a = shape.offsets[i];
    const b = shape.offsets[j];
    const crosses = edges.some((e) => {
      const ei = indexOf.get(e.source)!;
      const ej = indexOf.get(e.target)!;
      if (ei === i || ei === j || ej === i || ej === j) return false;
      return segmentsCross(a, b, shape.offsets[ei], shape.offsets[ej]);
    });
    if (crosses) continue;
    const tooClose = shape.offsets.some(
      (o, k) => k !== i && k !== j && distanceToSegment(o, a, b) < MIN_NODE_CLEARANCE
    );
    if (tooClose) continue;
    if (addIndexEdge(i, j)) added++;
  }

  // Shuffle the edge order so the list does not look sorted.
  for (let i = edges.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [edges[i], edges[j]] = [edges[j], edges[i]];
  }
  return { nodes, edges, positions };
}

interface NodeVisual {
  border: string;
  bg: string;
}

const NODE_VISUALS: Record<NodeStatus, NodeVisual> = {
  normal: { border: "#3d3a39", bg: "#1a1a1a" },
  active: { border: "#f5c451", bg: "rgba(245, 196, 81, 0.16)" },
  sorted: { border: "#00d992", bg: "rgba(0, 217, 146, 0.16)" },
  danger: { border: "#ff6b6b", bg: "rgba(255, 107, 107, 0.16)" },
};

const EDGE_COLORS: Record<NodeStatus, string> = {
  normal: "#5a5553",
  active: "#f5c451",
  sorted: "#00d992",
  danger: "#ff6b6b",
};

/** Data carried by each drawn edge so the custom edge knows where to draw. */
interface EdgeData {
  weight?: number;
  color: string;
  status: NodeStatus;
  source: { x: number; y: number };
  target: { x: number; y: number };
  center: { x: number; y: number };
  flow: boolean;
}

function pointAlong(
  from: { x: number; y: number },
  to: { x: number; y: number },
  distance: number
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: from.x + (dx / len) * distance,
    y: from.y + (dy / len) * distance,
  };
}

/**
 * Edge drawn as a straight line from node center to node center.
 * The line stops at the node edge so it does not cover the node.
 */
const StraightEdge: React.FC<EdgeProps<EdgeData>> = ({ id, data }) => {
  if (!data) return null;
  const { source, target, center, color, status, weight, flow } = data;
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  const midX = (source.x + target.x) / 2;
  const midY = (source.y + target.y) / 2;

  // Put the label on the side away from the graph center.
  if ((midX - center.x) * nx + (midY - center.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const start = pointAlong(source, target, NODE_SIZE / 2);
  const end = pointAlong(target, source, NODE_SIZE / 2);
  const path = `M ${start.x} ${start.y} L ${end.x} ${end.y}`;

  // Label at the edge middle, moved a little off the line so the edge does not cover it.
  const labelX = midX + nx * 12;
  const labelY = midY + ny * 12;

  const isSorted = status === "sorted";
  const isActive = status === "active";
  const strokeWidth = isSorted ? 3 : isActive ? 2.5 : 2;
  const glow = isSorted
    ? "drop-shadow(0 0 4px rgba(0, 217, 146, 0.65))"
    : isActive
    ? "drop-shadow(0 0 4px rgba(245, 196, 81, 0.5))"
    : "none";

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{
          stroke: color,
          strokeWidth,
          filter: glow,
          transition: "stroke 0.25s ease, stroke-width 0.25s ease",
        }}
      />
      {flow && (
        <>
          {/* Dotted line and moving dot from the current node to the checked node. */}
          <path
            d={path}
            fill="none"
            stroke="#f5c451"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="dijkstra-flow-dash"
          />
          <circle
            r={4.5}
            fill="#f5c451"
            style={{ filter: "drop-shadow(0 0 4px rgba(245, 196, 81, 0.8))" }}
          >
            <animateMotion dur="0.9s" repeatCount="indefinite" path={path} />
          </circle>
        </>
      )}
      {weight !== undefined && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              background: isSorted ? "#0b1f19" : isActive ? "#211a0c" : "#111111",
              color: isSorted ? "#d8fff2" : isActive ? "#ffdf9a" : "#f2f2f2",
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 11,
              fontWeight: 700,
              padding: "1px 6px",
              borderRadius: 4,
              border: `1.5px solid ${color}`,
              zIndex: 20,
              whiteSpace: "nowrap",
              boxShadow: isSorted
                ? "0 0 8px rgba(0, 217, 146, 0.35)"
                : isActive
                ? "0 0 8px rgba(245, 196, 81, 0.35)"
                : "none",
              transition: "background-color 0.25s ease, border-color 0.25s ease",
              pointerEvents: "none",
            }}
          >
            {weight}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
};

const EDGE_TYPES = { straight: StraightEdge };

const Dijkstra: React.FC = () => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [nodeNames, setNodeNames] = useState<string[]>([]);
  const [edgeList, setEdgeList] = useState<GraphEdgeInput[]>([]);
  const [graphPositions, setGraphPositions] = useState<GraphPositions | null>(
    null
  );
  const [newNodeInput, setNewNodeInput] = useState("");
  const [startNode, setStartNode] = useState("");
  const [edgeFrom, setEdgeFrom] = useState("");
  const [edgeTo, setEdgeTo] = useState("");
  const [edgeWeight, setEdgeWeight] = useState("1");
  const [inputError, setInputError] = useState("");
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isAutoMode, setIsAutoMode] = useState(false);

  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);
  const fittedSteps = useRef<ApiStep[] | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const resetAnimation = () => {
    setSteps([]);
    setCurrentStep(0);
    setError("");
    setIsAutoMode(false);
  };

  /** Layout of the graph on screen now. Keeps the graph steady on edits. */
  const basePositions = useCallback((): GraphPositions | null => {
    if (graphPositions) return graphPositions;
    const base = steps[0];
    if (!base || base.nodes.length === 0) return null;
    const out: GraphPositions = {};
    for (const node of base.nodes) {
      const name = node.cells[0]?.label ?? String(node.cells[0]?.value ?? "");
      if (name !== "") out[name] = { x: node.x, y: node.y };
    }
    return Object.keys(out).length === base.nodes.length ? out : null;
  }, [graphPositions, steps]);

  /** Reload the steps on the same layout, so the graph stays visible. */
  const refreshGraph = (
    nextNodes: string[],
    nextEdges: GraphEdgeInput[],
    nextStart: string,
    base: GraphPositions | null,
    newNode?: string,
    override?: GraphPositions | null
  ) => {
    let nextPositions: GraphPositions | null = override ?? null;
    if (!nextPositions && base) {
      nextPositions = {};
      for (const name of nextNodes) {
        if (base[name]) nextPositions[name] = base[name];
      }
      if (newNode) nextPositions[newNode] = nextNodePosition(nextPositions);
    }
    if (nextNodes.length === 0) {
      resetAnimation();
      setGraphPositions(null);
      return;
    }
    void loadSteps(nextNodes, nextEdges, nextStart, nextPositions);
  };

  const addNode = () => {
    const name = newNodeInput.trim();
    setInputError("");
    if (name === "") {
      setInputError("Enter a node name.");
      return;
    }
    if (!/^[A-Za-z0-9_]+$/.test(name)) {
      setInputError("Use only letters, numbers, or underscore.");
      return;
    }
    if (nodeNames.includes(name)) {
      setInputError(`Node ${name} already exists.`);
      return;
    }
    if (nodeNames.length >= MAX_NODES) {
      setInputError(`The limit is ${MAX_NODES} nodes.`);
      return;
    }
    const base = basePositions();
    const next = [...nodeNames, name];
    const nextStart =
      startNode === "" || !nodeNames.includes(startNode) ? name : startNode;
    setNodeNames(next);
    setStartNode(nextStart);
    const nextFrom =
      edgeFrom === "" || !nodeNames.includes(edgeFrom) ? name : edgeFrom;
    setEdgeFrom(nextFrom);
    if (edgeTo === "" || !nodeNames.includes(edgeTo) || edgeTo === nextFrom) {
      setEdgeTo(next.filter((n) => n !== nextFrom)[0] ?? name);
    }
    setNewNodeInput("");
    refreshGraph(next, edgeList, nextStart, base, name);
  };

  const removeNode = (name: string) => {
    const base = basePositions();
    const nextNodes = nodeNames.filter((n) => n !== name);
    const nextEdges = edgeList.filter(
      (e) => e.source !== name && e.target !== name
    );
    const nextStart = startNode === name ? nextNodes[0] ?? "" : startNode;
    setNodeNames(nextNodes);
    setEdgeList(nextEdges);
    setStartNode(nextStart);
    if (edgeFrom === name) setEdgeFrom(nextNodes[0] ?? "");
    if (edgeTo === name) setEdgeTo(nextNodes[1] ?? nextNodes[0] ?? "");
    refreshGraph(nextNodes, nextEdges, nextStart, base);
  };

  const addEdge = () => {
    const base = basePositions();
    setInputError("");
    if (
      edgeFrom === "" ||
      edgeTo === "" ||
      !nodeNames.includes(edgeFrom) ||
      !nodeNames.includes(edgeTo)
    ) {
      setInputError("Pick two nodes for the edge.");
      return;
    }
    if (edgeFrom === edgeTo) {
      setInputError("An edge must join two different nodes.");
      return;
    }
    const weight = Number(edgeWeight);
    if (!Number.isInteger(weight) || weight < 0) {
      setInputError("Weight must be a whole number of 0 or more.");
      return;
    }
    if (edgeList.length >= MAX_EDGES) {
      setInputError(`The limit is ${MAX_EDGES} edges.`);
      return;
    }
    const duplicate = edgeList.some(
      (e) =>
        (e.source === edgeFrom && e.target === edgeTo) ||
        (e.source === edgeTo && e.target === edgeFrom)
    );
    if (duplicate) {
      setInputError(`An edge between ${edgeFrom} and ${edgeTo} already exists.`);
      return;
    }
    const nextEdges = [...edgeList, { source: edgeFrom, target: edgeTo, weight }];
    setEdgeList(nextEdges);
    const nextPositions = base ? cleanLayout(nodeNames, nextEdges, base) : null;
    refreshGraph(nodeNames, nextEdges, startNode, base, undefined, nextPositions);
  };

  const removeEdge = (index: number) => {
    const base = basePositions();
    const nextEdges = edgeList.filter((_, i) => i !== index);
    setEdgeList(nextEdges);
    refreshGraph(nodeNames, nextEdges, startNode, base);
  };

  // Keep the whole graph in view when the canvas size changes.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        reactFlowInstance.current?.fitView({ padding: FIT_PADDING })
      );
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  const loadSteps = useCallback(
    async (
      nodesArg: string[] = nodeNames,
      edgesArg: GraphEdgeInput[] = edgeList,
      startArg: string = startNode,
      positionsArg: GraphPositions | null = null
    ) => {
      setInputError("");
      setError("");
      setIsAutoMode(false);
      if (nodesArg.length === 0) {
        setInputError("Add at least one node.");
        return;
      }
      if (!nodesArg.includes(startArg)) {
        setInputError("Pick a start node from the list.");
        return;
      }
      setIsLoading(true);
      try {
        const payload: Record<string, unknown> = {
          nodes: nodesArg,
          edges: edgesArg,
          start: startArg,
        };
        if (positionsArg) payload.positions = positionsArg;
        const newSteps = await fetchSteps("dijkstra", payload);
        setSteps(newSteps);
        setCurrentStep(0);
        if (positionsArg) setGraphPositions(positionsArg);
      } catch (err) {
        setSteps([]);
        setCurrentStep(0);
        setError(
          err instanceof Error
            ? err.message
            : "Could not load steps. Check your connection and try again."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [nodeNames, edgeList, startNode]
  );

  // Show a new random graph and its first run as soon as the page opens.
  useEffect(() => {
    generateGraph();
    // Run one time on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generateGraph = () => {
    const graph = generateRandomGraph();
    resetAnimation();
    setNodeNames(graph.nodes);
    setEdgeList(graph.edges);
    setGraphPositions(graph.positions);
    setStartNode(graph.nodes[0]);
    setEdgeFrom(graph.nodes[0]);
    setEdgeTo(graph.nodes[1]);
    setEdgeWeight("1");
    setInputError("");
    void loadSteps(graph.nodes, graph.edges, graph.nodes[0], graph.positions);
  };

  // Paint the current step. The UI only draws what the backend sent.
  useEffect(() => {
    const step = steps[currentStep];
    if (!step) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const centers = new Map(
      step.nodes.map((node) => [
        node.id,
        { x: node.x + NODE_SIZE / 2, y: node.y + NODE_SIZE / 2 },
      ])
    );
    const graphCenter = { x: 0, y: 0 };
    if (step.nodes.length > 0) {
      for (const c of centers.values()) {
        graphCenter.x += c.x / step.nodes.length;
        graphCenter.y += c.y / step.nodes.length;
      }
    }

    const flowNodes: Node[] = step.nodes.map((node) => {
      const visual = NODE_VISUALS[node.status];
      const name = node.cells[0]?.label ?? String(node.cells[0]?.value ?? "");
      const distCell = node.cells[1];
      const scale = node.scale ?? 1;
      const size = NODE_SIZE * scale;
      const center = centers.get(node.id)!;
      return {
        id: node.id,
        // Keep the node center fixed while its size changes.
        position: { x: center.x - size / 2, y: center.y - size / 2 },
        className: scale >= 1.3 ? "dijkstra-current" : undefined,
        data: {
          label: (
            <div className="dijkstra-node-label">
              <span
                className="dijkstra-node-name"
                style={{ fontSize: scale >= 1.3 ? 18 : 14 }}
              >
                {name}
              </span>
              {distCell && (
                <span
                  key={String(distCell.value)}
                  className="dijkstra-node-dist"
                >
                  dist {distCell.value}
                </span>
              )}
            </div>
          ),
        },
        style: {
          width: size,
          height: size,
          borderRadius: "50%",
          border: `${scale >= 1.3 ? 3 : 2}px solid ${visual.border}`,
          color: "#f2f2f2",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: visual.bg,
          boxShadow:
            node.status === "active"
              ? "0 0 18px rgba(245, 196, 81, 0.25)"
              : node.status === "sorted"
              ? "0 0 18px rgba(0, 217, 146, 0.25)"
              : "none",
        },
      };
    });

    const flowEdges: Edge<EdgeData>[] = step.edges.flatMap((edge) => {
      // When the backend sends a flow, draw the curve from its start to its end
      // so the dotted line moves from the current node to the checked node.
      const source = edge.flow
        ? centers.get(edge.flow.from)
        : centers.get(edge.source);
      const target = edge.flow
        ? centers.get(edge.flow.to)
        : centers.get(edge.target);
      if (!source || !target) return [];
      return [
        {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: "straight",
          data: {
            weight: edge.weight,
            color: EDGE_COLORS[edge.status],
            status: edge.status,
            source,
            target,
            center: graphCenter,
            flow: Boolean(edge.flow),
          },
        },
      ];
    });

    setNodes(flowNodes);
    setEdges(flowEdges);

    // Fit the view once per new run, not on every node move.
    if (fittedSteps.current !== steps) {
      fittedSteps.current = steps;
      if (steps.length > 0) {
        requestAnimationFrame(() =>
          reactFlowInstance.current?.fitView({ padding: FIT_PADDING })
        );
      }
    }
  }, [steps, currentStep, setNodes, setEdges]);

  useEffect(() => {
    if (!isAutoMode) return;
    if (currentStep >= steps.length - 1) {
      setIsAutoMode(false);
      return;
    }
    const timer = setTimeout(() => setCurrentStep((s) => s + 1), STEP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isAutoMode, currentStep, steps.length]);

  const onInit = useCallback((rfi: ReactFlowInstance) => {
    reactFlowInstance.current = rfi;
  }, []);

  const currentDistances = useMemo(() => {
    const step = steps[currentStep];
    if (!step) return [];
    return step.nodes.map((node) => ({
      name: node.cells[0]?.label ?? String(node.cells[0]?.value ?? ""),
      dist: node.cells[1]?.value,
      visited: node.status === "sorted",
    }));
  }, [steps, currentStep]);

  const message =
    steps[currentStep]?.message ??
    (isLoading ? "Building the steps..." : "");

  return (
    <div className="vz-shell">
      <aside className="vz-side dijkstra-side">
        <div className="vz-side-head">
          <span className="eyebrow">Algorithm · Graph</span>
          <h1 className="vz-title">Dijkstra's shortest path</h1>
          <p className="vz-sub">
            Find shortest paths in a weighted graph.
          </p>
        </div>

        <div className="control-group">
          <span className="side-label">Graph</span>
          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={generateGraph}
            disabled={isLoading || isAutoMode}
          >
            Generate new graph
          </button>
          <p className="side-hint">
            Starts a new graph with random nodes, edges and weights.
          </p>
        </div>

        <hr className="side-divider" />

        <div className="side-card">
          <p className="side-card-title">Nodes</p>
          <div className="pill-wrap">
            {nodeNames.map((name) => (
              <span key={name} className="pill">
                {name}
                <button
                  type="button"
                  onClick={() => removeNode(name)}
                  className="pill-remove"
                  aria-label={`Remove node ${name}`}
                >
                  ×
                </button>
              </span>
            ))}
            {nodeNames.length === 0 && (
              <span className="vz-sub">No nodes yet.</span>
            )}
          </div>
          <div className="inline-row">
            <input
              value={newNodeInput}
              onChange={(e) => setNewNodeInput(e.target.value)}
              className="input"
              placeholder="Node name"
              aria-label="Node name"
              onKeyDown={(e) => e.key === "Enter" && addNode()}
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={addNode}>
              Add node
            </button>
          </div>
          <p className="side-hint">
            Use short names like A, B. Click × to remove.
          </p>
        </div>

        <div className="side-card">
          <p className="side-card-title">Edges</p>
          {edgeList.length > 0 ? (
            <ul className="edge-list">
              {edgeList.map((edge, index) => (
                <li
                  key={`${edge.source}-${edge.target}-${index}`}
                  className="edge-row"
                >
                  <span>
                    {edge.source} — {edge.target} (w {edge.weight})
                  </span>
                  <button
                    type="button"
                    onClick={() => removeEdge(index)}
                    className="x-btn"
                    aria-label={`Remove edge ${edge.source} to ${edge.target}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <span className="vz-sub">No edges yet.</span>
          )}
          <div className="field-row">
            <div className="field">
              <label className="side-label" htmlFor="edge-from">
                From
              </label>
              <select
                id="edge-from"
                value={edgeFrom}
                onChange={(e) => setEdgeFrom(e.target.value)}
                className="select"
              >
                {nodeNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="side-label" htmlFor="edge-to">
                To
              </label>
              <select
                id="edge-to"
                value={edgeTo}
                onChange={(e) => setEdgeTo(e.target.value)}
                className="select"
              >
                {nodeNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label className="side-label" htmlFor="edge-weight">
                Weight
              </label>
              <input
                id="edge-weight"
                type="number"
                min={0}
                value={edgeWeight}
                onChange={(e) => setEdgeWeight(e.target.value)}
                className="input"
                placeholder="Weight"
              />
            </div>
            <button
              type="button"
              className="btn btn-outline"
              onClick={addEdge}
              style={{ alignSelf: "flex-end" }}
            >
              Add edge
            </button>
          </div>
          <p className="side-hint">Edges have no direction.</p>
        </div>

        {inputError && <p className="field-error">{inputError}</p>}

        <div className="side-card">
          <p className="side-card-title">Shortest paths</p>
          <div className="field">
            <label className="side-label" htmlFor="dijkstra-start">
              Start node
            </label>
            <select
              id="dijkstra-start"
              value={startNode}
              onChange={(e) => {
                const value = e.target.value;
                setStartNode(value);
                setInputError("");
                if (nodeNames.length > 0) {
                  void loadSteps(
                    nodeNames,
                    edgeList,
                    value,
                    basePositions()
                  );
                }
              }}
              className="select"
            >
              {nodeNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() =>
              void loadSteps(
                nodeNames,
                edgeList,
                startNode,
                basePositions()
              )
            }
            disabled={isLoading || isAutoMode}
          >
            Run shortest paths
          </button>
          <p className="side-hint">
            Click Generate new graph for a fresh graph, or edit nodes and
            edges. Then click Run shortest paths.
          </p>
        </div>

        <div className="control-group">
          <span className="side-label">Playback</span>
          <button
            type="button"
            className={`btn btn-block ${isAutoMode ? "btn-auto-on" : "btn-primary"}`}
            onClick={() => {
              if (!isAutoMode && currentStep >= steps.length - 1) {
                setCurrentStep(0);
              }
              setIsAutoMode((prev) => !prev);
            }}
            disabled={isLoading || steps.length <= 1}
          >
            {isAutoMode ? "Pause" : "Auto play"}
          </button>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setIsAutoMode(false);
                setCurrentStep((s) => Math.max(s - 1, 0));
              }}
              disabled={isLoading || steps.length === 0 || currentStep === 0}
            >
              Previous step
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setIsAutoMode(false);
                setCurrentStep((s) => Math.min(s + 1, steps.length - 1));
              }}
              disabled={
                isLoading ||
                steps.length === 0 ||
                currentStep === steps.length - 1
              }
            >
              Next step
            </button>
          </div>
          <p className="side-hint">
            Click Run shortest paths to build the steps. Then click Auto play
            to watch every step, or use Previous step and Next step.
          </p>
        </div>

        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
      </aside>

      <section className="vz-stage no-scroll">
        <div className="stage-flow dijkstra-flow">
          <div className="dijkstra-canvas" ref={canvasRef}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              edgeTypes={EDGE_TYPES}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onInit={onInit}
              nodesDraggable={false}
              fitView
            >
              <Background color="#262322" gap={22} />
              <Controls showInteractive={false}></Controls>
            </ReactFlow>
          </div>
          {currentDistances.length > 0 && (
            <div className="graph-dist-panel">
              <p className="side-card-title">Distances</p>
              <div className="dist-list">
                {currentDistances.map((item) => (
                  <div
                    className={`dist-row ${item.visited ? "dist-visited" : ""}`}
                    key={item.name}
                  >
                    <span>
                      {item.visited ? "● " : "○ "}Node {item.name}
                    </span>
                    <b>{item.dist ?? "∞"}</b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="stage-footer">
          <div className="step-panel">
            <div className="step-panel-head">
              <span className="step-panel-title">Shortest path steps</span>
              <span className="step-count">
                {steps.length > 0
                  ? `Step ${currentStep + 1} of ${steps.length}`
                  : "Idle"}
              </span>
            </div>
            <p className="step-msg">
              <StepMessage text={message || "No step yet."} />
            </p>
            <div className="legend merge-legend">
              <span className="legend-item">
                <span className="legend-dot dot-normal" /> Normal
              </span>
              <span className="legend-item">
                <span className="legend-dot dot-active" /> Checking edge
              </span>
              <span className="legend-item">
                <span className="legend-dot dot-current" /> Current node
              </span>
              <span className="legend-item">
                <span className="legend-dot dot-sorted" /> Visited / best path
              </span>
            </div>
            <div className="chip-row">
              <span className="chip">
                Start <b>{startNode || "not set"}</b>
              </span>
              <span className="chip">
                Nodes <b>{nodeNames.length}</b>
              </span>
              <span className="chip">
                Edges <b>{edgeList.length}</b>
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Dijkstra;
