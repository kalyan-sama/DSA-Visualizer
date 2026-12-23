import { useCallback, useEffect, useRef, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  Edge,
  Handle,
  Node,
  Position,
  ReactFlowInstance,
  useEdgesState,
  useNodesState,
} from "reactflow";
import "reactflow/dist/style.css";
import Popup from "./popup";
import { apiBaseUrl } from "../api/steps";
import StepMessage from "./StepMessage";

const MAX_ARRAY_SIZE = 10;
const STEP_DELAY_MS = 750;

// ---- Types that match the JSON from the step API ----

interface Cell {
  value: number;
  highlight: boolean;
  selected?: boolean;
  consumed?: boolean;
}

type NodeStatus = "normal" | "sorted" | "active" | "danger";

interface ApiNode {
  id: string;
  x: number;
  y: number;
  cells: (Cell | null)[];
  status: NodeStatus;
}

interface ApiEdge {
  id: string;
  source: string;
  target: string;
  status: NodeStatus;
}

interface ApiStep {
  nodes: ApiNode[];
  edges: ApiEdge[];
  message: string;
}

interface ApiStepList {
  algorithm: string;
  input: number[];
  steps: ApiStep[];
}

// ---- ReactFlow node ----

interface CustomNodeData {
  cells: (Cell | null)[];
  status: NodeStatus;
}

type CustomNode = Node<CustomNodeData>;

const nodeTypes = {
  renderArray: ({ data }: { data: CustomNodeData }) => {
    const sorted = data.status === "sorted";

    return (
      <div className="merge-node">
        <Handle type="source" position={Position.Bottom} id="sourceHandle" />
        {data.cells.map((cell, index) => {
          const cls = cell?.selected
            ? "st-picked"
            : cell?.highlight
            ? "st-active"
            : cell?.consumed
            ? "st-consumed"
            : sorted
            ? "st-sorted"
            : "st-normal";
          return (
            <div
              key={`${index}-${cell ? cell.value : "empty"}`}
              className={`cell merge-cell ${cls}`}
            >
              {cell ? cell.value : ""}
            </div>
          );
        })}
        <Handle type="target" position={Position.Top} id="targetHandle" />
      </div>
    );
  },
};

function MergeSortVisualizer() {
  const [array, setArray] = useState<number[]>(() => generateRandomArray(MAX_ARRAY_SIZE));
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  const [nodes, setNodes, onNodesChange] = useNodesState<CustomNodeData>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);

  function generateRandomArray(size: number): number[] {
    return Array.from({ length: size }, () => Math.floor(Math.random() * 100));
  }

  // Ask the backend for the steps. The backend does all the sorting work.
  const loadSteps = useCallback(async (input: number[]) => {
    setIsLoading(true);
    setError("");
    setIsAutoMode(false);
    try {
      const response = await fetch(`${apiBaseUrl}/api/merge-sort`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ array: input }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? `Request failed with status ${response.status}`);
      }
      const data: ApiStepList = await response.json();
      setSteps(data.steps);
      setCurrentStep(0);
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
  }, []);

  // Load a new step list each time the array changes.
  useEffect(() => {
    void loadSteps(array);
  }, [array, loadSteps]);

  // Paint the current step. The UI only draws what the backend sent.
  useEffect(() => {
    const step = steps[currentStep];
    if (!step) {
      setNodes([]);
      setEdges([]);
      return;
    }
    const flowNodes: CustomNode[] = step.nodes.map((node) => ({
      id: node.id,
      type: "renderArray",
      position: { x: node.x, y: node.y },
      data: { cells: node.cells, status: node.status },
    }));
    const flowEdges: Edge[] = step.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "step",
      className: `merge-edge edge-${edge.status}`,
    }));
    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [steps, currentStep, setNodes, setEdges]);

  useEffect(() => {
    if (reactFlowInstance.current) {
      reactFlowInstance.current.fitView();
    }
  }, [nodes, edges]);

  useEffect(() => {
    if (!isAutoMode) return;
    if (currentStep >= steps.length - 1) {
      setIsAutoMode(false);
      return;
    }
    const timer = setTimeout(() => setCurrentStep((s) => s + 1), STEP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isAutoMode, currentStep, steps.length]);

  const onNextStep = () => {
    setCurrentStep((step) => Math.min(step + 1, steps.length - 1));
  };

  const onPreviousStep = () => {
    setCurrentStep((step) => Math.max(step - 1, 0));
  };

  const onInit = useCallback((rfi: ReactFlowInstance) => {
    reactFlowInstance.current = rfi;
  }, []);

  const message = steps[currentStep]?.message ?? "";

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Algorithm · Sorting</span>
          <h1 className="vz-title">Merge sort</h1>
          <p className="vz-sub">
            Split the array in half, sort each half, then merge them back in
            order.
          </p>
        </div>

        <div className="control-group">
          <span className="side-label">Array</span>
          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={() => setArray(generateRandomArray(MAX_ARRAY_SIZE))}
            disabled={isLoading || isAutoMode}
          >
            New random array
          </button>
        </div>

        <hr className="side-divider" />

        <div className="control-group">
          <span className="side-label">Playback</span>
          <button
            type="button"
            className={`btn btn-block ${isAutoMode ? "btn-auto-on" : "btn-primary"}`}
            onClick={() => setIsAutoMode((prev) => !prev)}
            disabled={steps.length <= 1 || isLoading}
          >
            {isAutoMode ? "Pause" : "Auto play"}
          </button>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={onPreviousStep}
              disabled={currentStep === 0 || isAutoMode || isLoading}
            >
              Previous step
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onNextStep}
              disabled={
                steps.length === 0 ||
                currentStep === steps.length - 1 ||
                isAutoMode ||
                isLoading
              }
            >
              Next step
            </button>
          </div>
          <p className="side-hint">
            Auto play runs every step for you. Or move one step at a time with
            Previous step and Next step.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-block"
          onClick={() => setIsPopupOpen(true)}
        >
          Explanation &amp; code
        </button>

        {isLoading && (
          <div className="alert" style={{ borderColor: "#3d3a39", background: "rgba(26,26,26,0.7)", color: "var(--body)" }}>
            Building the steps...
          </div>
        )}

        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
      </aside>

      <section className="vz-stage no-scroll">
        <div className="stage-flow">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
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

        <div className="stage-footer">
          <div className="step-panel">
            <div className="step-panel-head">
              <span className="step-panel-title">Sorting steps</span>
              <span className="step-count">
                Step {steps.length > 0 ? currentStep + 1 : 0} of {steps.length}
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
                <span className="legend-dot dot-active" /> Comparing
              </span>
              <span className="legend-item">
                <span className="legend-dot dot-picked" /> Taking value
              </span>
              <span className="legend-item">
                <span className="legend-dot dot-sorted" /> Sorted
              </span>
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/merge sort/merge_sort.py"}
          explanationFileName={"utils/merge sort/merge_sort.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
}

export default MergeSortVisualizer;
