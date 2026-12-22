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

const STEP_DELAY_MS = 1000;
const MAX_NODES = 15;
const MAX_EDGES = 40;
const NODE_SIZE = 64;

const SAMPLE_NODES = ["A", "B", "C", "D", "E"];
const SAMPLE_EDGES = [
  { source: "A", target: "B", weight: 4 },
  { source: "A", target: "C", weight: 2 },
  { source: "B", target: "C", weight: 1 },
  { source: "B", target: "D", weight: 5 },
  { source: "C", target: "D", weight: 8 },
  { source: "C", target: "E", weight: 10 },
  { source: "D", target: "E", weight: 2 },
];

interface GraphEdgeInput {
  source: string;
  target: string;
  weight: number;
}

interface NodeVisual {
  border: string;
  bg: string;
}

const NODE_VISUALS: Record<NodeStatus, NodeVisual> = {
  normal: { border: "white", bg: "rgba(75, 85, 99, 0.6)" },
  active: { border: "#eab308", bg: "#713f12" },
  sorted: { border: "#0ad655", bg: "#166534" },
  danger: { border: "#fc1302", bg: "#901717" },
};

const EDGE_COLORS: Record<NodeStatus, string> = {
  normal: "white",
  active: "#eab308",
  sorted: "#0ad655",
  danger: "#fc1302",
};

/** Data carried by each drawn edge so the custom edge can pick its curve. */
interface CurveData {
  weight?: number;
  color: string;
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
 * Edge drawn as a quadratic curve that bows away from the graph center.
 * This keeps edges apart in the circle layout.
 */
const CurvedEdge: React.FC<EdgeProps<CurveData>> = ({ id, data }) => {
  if (!data) return null;
  const { source, target, center, color, weight, flow } = data;
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  const midX = (source.x + target.x) / 2;
  const midY = (source.y + target.y) / 2;

  // Turn the curve away from the graph center.
  if ((midX - center.x) * nx + (midY - center.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const bow = Math.min(80, Math.max(36, len * 0.22));
  const control = { x: midX + nx * bow, y: midY + ny * bow };
  const start = pointAlong(source, control, NODE_SIZE / 2);
  const end = pointAlong(target, control, NODE_SIZE / 2);
  const path = `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`;

  // Label at the middle of the curve (quadratic Bezier at t = 0.5).
  const labelX = 0.25 * start.x + 0.5 * control.x + 0.25 * end.x;
  const labelY = 0.25 * start.y + 0.5 * control.y + 0.25 * end.y;

  return (
    <>
      <BaseEdge id={id} path={path} style={{ stroke: color, strokeWidth: 2 }} />
      {flow && (
        <>
          {/* Dotted line and moving dot from the current node to the checked node. */}
          <path
            d={path}
            fill="none"
            stroke="#fde047"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="dijkstra-flow-dash"
          />
          <circle r={4} fill="#fde047">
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
              background: "#1f2937",
              color: "white",
              fontSize: 11,
              fontWeight: 600,
              padding: "1px 5px",
              borderRadius: 4,
              border: `1px solid ${color}`,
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

const EDGE_TYPES = { curved: CurvedEdge };

const Dijkstra: React.FC = () => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [nodeNames, setNodeNames] = useState<string[]>(SAMPLE_NODES);
  const [edgeList, setEdgeList] = useState<GraphEdgeInput[]>(SAMPLE_EDGES);
  const [newNodeInput, setNewNodeInput] = useState("");
  const [startNode, setStartNode] = useState("A");
  const [edgeFrom, setEdgeFrom] = useState("A");
  const [edgeTo, setEdgeTo] = useState("B");
  const [edgeWeight, setEdgeWeight] = useState("1");
  const [inputError, setInputError] = useState("");
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isAutoMode, setIsAutoMode] = useState(false);

  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);
  const fittedSteps = useRef<ApiStep[] | null>(null);

  const resetAnimation = () => {
    setSteps([]);
    setCurrentStep(0);
    setError("");
    setIsAutoMode(false);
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
    const next = [...nodeNames, name];
    setNodeNames(next);
    if (startNode === "" || !nodeNames.includes(startNode)) {
      setStartNode(name);
    }
    if (edgeFrom === "" || !nodeNames.includes(edgeFrom)) {
      setEdgeFrom(name);
    }
    setNewNodeInput("");
  };

  const removeNode = (name: string) => {
    const nextNodes = nodeNames.filter((n) => n !== name);
    const nextEdges = edgeList.filter((e) => e.source !== name && e.target !== name);
    setNodeNames(nextNodes);
    setEdgeList(nextEdges);
    if (startNode === name) setStartNode(nextNodes[0] ?? "");
    if (edgeFrom === name) setEdgeFrom(nextNodes[0] ?? "");
    if (edgeTo === name) setEdgeTo(nextNodes[1] ?? nextNodes[0] ?? "");
    resetAnimation();
  };

  const addEdge = () => {
    setInputError("");
    if (edgeFrom === "" || edgeTo === "" || !nodeNames.includes(edgeFrom) || !nodeNames.includes(edgeTo)) {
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
    setEdgeList([...edgeList, { source: edgeFrom, target: edgeTo, weight }]);
  };

  const removeEdge = (index: number) => {
    setEdgeList(edgeList.filter((_, i) => i !== index));
    resetAnimation();
  };

  const loadSample = () => {
    setNodeNames(SAMPLE_NODES);
    setEdgeList(SAMPLE_EDGES);
    setStartNode("A");
    setEdgeFrom("A");
    setEdgeTo("B");
    setEdgeWeight("1");
    setInputError("");
    resetAnimation();
  };

  const loadSteps = useCallback(async () => {
    setInputError("");
    setError("");
    setIsAutoMode(false);
    if (nodeNames.length === 0) {
      setInputError("Add at least one node.");
      return;
    }
    if (!nodeNames.includes(startNode)) {
      setInputError("Pick a start node from the list.");
      return;
    }
    setIsLoading(true);
    try {
      const newSteps = await fetchSteps("dijkstra", {
        nodes: nodeNames,
        edges: edgeList,
        start: startNode,
      });
      setSteps(newSteps);
      setCurrentStep(0);
    } catch (err) {
      setSteps([]);
      setCurrentStep(0);
      setError(
        err instanceof Error
          ? err.message
          : "Could not load steps. Is the backend running on port 8000?"
      );
    } finally {
      setIsLoading(false);
    }
  }, [nodeNames, edgeList, startNode]);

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
            <div className="flex flex-col items-center leading-tight">
              <span className="font-bold" style={{ fontSize: scale >= 1.3 ? 18 : 14 }}>
                {name}
              </span>
              {distCell && (
                <span className="text-[10px] text-gray-200">dist {distCell.value}</span>
              )}
            </div>
          ),
        },
        style: {
          width: size,
          height: size,
          borderRadius: "50%",
          border: `${scale >= 1.3 ? 3 : 2}px solid ${visual.border}`,
          color: "white",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: visual.bg,
        },
      };
    });

    const flowEdges: Edge<CurveData>[] = step.edges.flatMap((edge) => {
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
          type: "curved",
          data: {
            weight: edge.weight,
            color: EDGE_COLORS[edge.status],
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
          reactFlowInstance.current?.fitView({ padding: 0.2 })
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
    }));
  }, [steps, currentStep]);

  const message =
    steps[currentStep]?.message ??
    (isLoading ? "Computing steps on the server..." : "");

  return (
    <div className="flex h-screen w-full">
      <div className="w-1/4 p-4 overflow-y-auto">
        <h2 className="text-xl font-bold mb-4 text-center text-white">
          Dijkstra Visualizer
        </h2>

        <div className="border border-gray-600 rounded-lg p-3 mb-3">
          <p className="font-semibold text-white mb-2">Nodes</p>
          <div className="flex flex-wrap gap-2 mb-2">
            {nodeNames.map((name) => (
              <span
                key={name}
                className="flex items-center gap-1 bg-gray-700 text-white text-sm px-2 py-1 rounded-full"
              >
                {name}
                <button
                  onClick={() => removeNode(name)}
                  className="text-red-400 font-bold leading-none"
                  aria-label={`Remove node ${name}`}
                >
                  ×
                </button>
              </span>
            ))}
            {nodeNames.length === 0 && (
              <span className="text-gray-400 text-sm">No nodes yet.</span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              value={newNodeInput}
              onChange={(e) => setNewNodeInput(e.target.value)}
              className="flex-1 min-w-0 p-1 border-2 rounded-lg text-white bg-gray-800 border-white text-sm"
              placeholder="Node name"
            />
            <button
              onClick={addNode}
              className="bg-blue-600 text-white font-semibold px-2 py-1 rounded text-sm"
            >
              Add Node
            </button>
          </div>
        </div>

        <div className="border border-gray-600 rounded-lg p-3 mb-3">
          <p className="font-semibold text-white mb-2">Edges</p>
          {edgeList.length > 0 ? (
            <ul className="mb-2 text-sm max-h-32 overflow-y-auto">
              {edgeList.map((edge, index) => (
                <li
                  key={`${edge.source}-${edge.target}-${index}`}
                  className="flex items-center justify-between text-gray-200 py-0.5"
                >
                  <span>
                    {edge.source} — {edge.target} (weight {edge.weight})
                  </span>
                  <button
                    onClick={() => removeEdge(index)}
                    className="text-red-400 font-bold"
                    aria-label={`Remove edge ${edge.source} to ${edge.target}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-400 text-sm mb-2">No edges yet.</p>
          )}
          <div className="flex gap-1 mb-1">
            <select
              value={edgeFrom}
              onChange={(e) => setEdgeFrom(e.target.value)}
              className="flex-1 min-w-0 p-1 rounded bg-gray-800 text-white border border-white text-sm"
            >
              {nodeNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <span className="text-white self-center">—</span>
            <select
              value={edgeTo}
              onChange={(e) => setEdgeTo(e.target.value)}
              className="flex-1 min-w-0 p-1 rounded bg-gray-800 text-white border border-white text-sm"
            >
              {nodeNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-1">
            <input
              type="number"
              min={0}
              value={edgeWeight}
              onChange={(e) => setEdgeWeight(e.target.value)}
              className="w-16 p-1 rounded bg-gray-800 text-white border border-white text-sm"
              placeholder="Weight"
            />
            <button
              onClick={addEdge}
              className="flex-1 bg-blue-600 text-white font-semibold px-2 py-1 rounded text-sm"
            >
              Add Edge
            </button>
          </div>
        </div>

        <div className="border border-gray-600 rounded-lg p-3 mb-3">
          <div className="flex items-center gap-2 mb-2">
            <label className="text-sm text-gray-300">Start node</label>
            <select
              value={startNode}
              onChange={(e) => setStartNode(e.target.value)}
              className="flex-1 p-1 rounded bg-gray-800 text-white border border-white text-sm"
            >
              {nodeNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => void loadSteps()}
              className="flex-1 bg-green-600 text-white font-semibold p-2 rounded hover:bg-green-700"
              disabled={isLoading || isAutoMode}
            >
              Start
            </button>
            <button
              onClick={loadSample}
              className="flex-1 bg-purple-800 text-white font-semibold p-2 rounded hover:bg-purple-900"
              disabled={isLoading || isAutoMode}
            >
              Load Sample
            </button>
          </div>
          {inputError && (
            <p className="mt-2 text-red-400 text-xs">{inputError}</p>
          )}
        </div>

        <div className="flex gap-2 mb-3">
          <button
            onClick={() => setCurrentStep((s) => Math.max(s - 1, 0))}
            className="flex-1 bg-blue-600 font-semibold text-white p-2 rounded"
            disabled={isAutoMode || isLoading || currentStep === 0}
          >
            Previous
          </button>
          <button
            onClick={() => setCurrentStep((s) => Math.min(s + 1, steps.length - 1))}
            className="flex-1 bg-green-500 font-semibold text-white p-2 rounded"
            disabled={
              isAutoMode ||
              isLoading ||
              steps.length === 0 ||
              currentStep === steps.length - 1
            }
          >
            Next
          </button>
          <button
            onClick={() => setIsAutoMode((prev) => !prev)}
            className={`flex-1 text-white font-semibold p-2 rounded ${
              isAutoMode ? "bg-red-600" : "bg-yellow-600"
            }`}
            disabled={steps.length <= 1 || isLoading}
          >
            {isAutoMode ? "Pause" : "Auto"}
          </button>
        </div>

        <div className="mt-2">
          <p className="text-xl underline font-bold">Operation Steps:</p>
          {error && (
            <p className="text-red-400 mt-2">
              {error}
              <br />
              Start the backend with <code>cargo run</code> in the{" "}
              <code>backend</code> folder.
            </p>
          )}
          {!error && (
            <p>
              {steps.length > 0 && (
                <>
                  Step {currentStep + 1} of {steps.length}:{" "}
                </>
              )}
              {message}
            </p>
          )}
        </div>

        {currentDistances.length > 0 && (
          <div className="mt-4">
            <p className="text-lg underline font-bold">Distances:</p>
            <ul className="mt-1 text-sm">
              {currentDistances.map((item) => (
                <li key={item.name}>
                  {item.name}: {item.dist ?? "?"}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="w-3/4 border-2 border-white dijkstra-flow">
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
          <Background />
          <Controls showInteractive={false}></Controls>
        </ReactFlow>
      </div>
    </div>
  );
};

export default Dijkstra;
