import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactFlow, {
  Edge,
  Node,
  Background,
  Controls,
  MarkerType,
  ReactFlowInstance,
  useNodesState,
  useEdgesState,
} from "reactflow";
import "reactflow/dist/style.css";
import Popup from "./popup";
import { ApiStep, NodeStatus, fetchSteps } from "../api/steps";
import StepMessage from "./StepMessage";

const MAX_VALUES = 12;
const STEP_DELAY_MS = 1000;

type BstOperation =
  | { type: "insert"; value: number }
  | { type: "search"; value: number }
  | { type: "delete"; value: number };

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

const OPERATION_LABELS: Record<BstOperation["type"], string> = {
  insert: "Insert",
  search: "Search",
  delete: "Delete",
};

function generateRandomValues(): number[] {
  return Array.from({ length: MAX_VALUES }, () => Math.floor(Math.random() * 100));
}

const BST: React.FC = () => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [inputValue, setInputValue] = useState("");
  const [inputError, setInputError] = useState("");
  const [values, setValues] = useState<number[]>([]);
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [activeOp, setActiveOp] = useState<{
    type: BstOperation["type"];
    value: number;
  } | null>(null);

  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);
  const fittedSteps = useRef<ApiStep[] | null>(null);

  // Ask the backend for the steps. The backend does all tree work.
  // Returns true when the steps loaded.
  const loadSteps = useCallback(
    async (inputValues: number[], operation: BstOperation | null) => {
      setIsLoading(true);
      setError("");
      setIsAutoMode(false);
      try {
        const newSteps = await fetchSteps("bst", {
          values: inputValues,
          operation,
        });
        setSteps(newSteps);
        setCurrentStep(0);
        return true;
      } catch (err) {
        setSteps([]);
        setCurrentStep(0);
        setError(
          err instanceof Error
            ? err.message
            : "Could not load steps. Check your connection and try again."
        );
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const handleNewTree = useCallback(async () => {
    const newValues = generateRandomValues();
    setValues(newValues);
    setInputValue("");
    setInputError("");
    setActiveOp(null);
    await loadSteps(newValues, null);
  }, [loadSteps]);

  useEffect(() => {
    void handleNewTree();
  }, [handleNewTree]);

  // Paint the current step. The UI only draws what the backend sent.
  useEffect(() => {
    const step = steps[currentStep];
    if (!step) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const flowNodes: Node[] = step.nodes.map((node) => {
      const visual = NODE_VISUALS[node.status];
      const value = node.cells[0]?.value;
      return {
        id: node.id,
        position: { x: node.x, y: node.y },
        className: `bst-node bst-${node.status}`,
        data: { label: value ?? "" },
        style: {
          width: 42,
          height: 42,
          borderRadius: "50%",
          border: `2px solid ${visual.border}`,
          color: "#f2f2f2",
          fontFamily: '"JetBrains Mono", monospace',
          fontWeight: 600,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: "13px",
          backgroundColor: visual.bg,
        },
      };
    });

    const flowEdges: Edge[] = step.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLORS[edge.status] },
      style: {
        strokeWidth: edge.status === "normal" ? 2 : 3,
        stroke: EDGE_COLORS[edge.status],
        transition: "stroke 0.25s ease, stroke-width 0.25s ease",
      },
      animated: edge.status !== "normal",
    }));

    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [steps, currentStep, setNodes, setEdges]);

  // Fit the view once per new operation, not on every node move.
  useEffect(() => {
    if (fittedSteps.current === steps) return;
    fittedSteps.current = steps;
    if (steps.length > 0) {
      requestAnimationFrame(() =>
        reactFlowInstance.current?.fitView({ padding: 0.2 })
      );
    }
  }, [steps]);

  useEffect(() => {
    if (!isAutoMode) return;
    if (currentStep >= steps.length - 1) {
      setIsAutoMode(false);
      return;
    }
    const timer = setTimeout(() => setCurrentStep((s) => s + 1), STEP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isAutoMode, currentStep, steps.length]);

  const onNext = () => {
    setCurrentStep((step) => Math.min(step + 1, steps.length - 1));
  };

  const onPrevious = () => {
    setCurrentStep((step) => Math.max(step - 1, 0));
  };

  const onAuto = () => {
    setIsAutoMode((prev) => !prev);
  };

  const onInit = useCallback((rfi: ReactFlowInstance) => {
    reactFlowInstance.current = rfi;
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value === "" ? "" : e.target.value);
    setInputError("");
  };

  const applyOperation = async (operation: BstOperation) => {
    setInputError("");
    const value = parseInt(inputValue);
    if (isNaN(value)) {
      setInputError("Please enter a valid number");
      return;
    }
    const typedOperation = { ...operation, value };
    setInputValue("");
    const loaded = await loadSteps(values, typedOperation);
    if (!loaded) return;
    setActiveOp({ type: operation.type, value });

    // Keep the client's value list in sync for the next request.
    if (operation.type === "insert" && !values.includes(value)) {
      setValues([...values, value]);
    } else if (operation.type === "delete") {
      setValues(values.filter((v) => v !== value));
    }
  };

  const message =
    steps[currentStep]?.message ??
    (isLoading ? "Building the steps..." : "");

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Data Structure · Tree</span>
          <h1 className="vz-title">Binary search tree</h1>
          <p className="vz-sub">
            Left children are smaller. Right children are larger. Insert,
            search and delete keys.
          </p>
        </div>

        <div className="control-group">
          <span className="side-label">Tree</span>
          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={() => void handleNewTree()}
            disabled={isAutoMode || isLoading}
          >
            Generate new tree
          </button>
          <p className="side-hint">
            Starts a new tree with {MAX_VALUES} random keys.
          </p>
        </div>

        <hr className="side-divider" />

        <div className="control-group">
          <span className="side-label">Key operation</span>
          <div className="field">
            <label className="side-label" htmlFor="bst-input">
              Key
            </label>
            <input
              id="bst-input"
              type="number"
              value={inputValue}
              onChange={handleInputChange}
              className={`input ${inputError ? "invalid" : ""}`}
              placeholder="Enter a key"
              onKeyDown={(e) =>
                e.key === "Enter" &&
                void applyOperation({ type: "insert", value: 0 })
              }
            />
            {inputError && <p className="field-error">{inputError}</p>}
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void applyOperation({ type: "insert", value: 0 })}
              disabled={isAutoMode || isLoading}
            >
              Insert
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void applyOperation({ type: "search", value: 0 })}
              disabled={isAutoMode || isLoading}
            >
              Search
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void applyOperation({ type: "delete", value: 0 })}
              disabled={isAutoMode || isLoading}
            >
              Delete
            </button>
          </div>
          <p className="side-hint">
            Type a key, then choose Insert, Search, or Delete. Press Enter to
            insert the key.
          </p>
        </div>

        <hr className="side-divider" />

        <div className="control-group">
          <span className="side-label">Playback</span>
          <button
            type="button"
            className={`btn btn-block ${isAutoMode ? "btn-auto-on" : "btn-primary"}`}
            onClick={onAuto}
            disabled={steps.length <= 1 || isLoading}
          >
            {isAutoMode ? "Pause" : "Auto play"}
          </button>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={onPrevious}
              disabled={isAutoMode || isLoading || currentStep === 0}
            >
              Previous step
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onNext}
              disabled={
                isAutoMode ||
                isLoading ||
                steps.length === 0 ||
                currentStep === steps.length - 1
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
          <div
            className="alert"
            style={{
              borderColor: "#3d3a39",
              background: "rgba(26,26,26,0.7)",
              color: "var(--body)",
            }}
          >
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
        <div className="stage-flow bst-flow">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onInit={onInit}
            defaultEdgeOptions={{
              style: { strokeWidth: 2 },
              markerEnd: { type: MarkerType.ArrowClosed },
            }}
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
              <span className="step-panel-title">Tree steps</span>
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
                <span className="legend-dot dot-active" /> Checking
              </span>
              <span className="legend-item">
                <span className="legend-dot dot-sorted" /> Found / inserted
              </span>
              <span className="legend-item">
                <span className="legend-dot dot-danger" /> Deleting
              </span>
            </div>
            <div className="chip-row">
              <span className="chip">
                Keys <b>{values.length}</b>
              </span>
              {activeOp && (
                <span className="chip">
                  {OPERATION_LABELS[activeOp.type]} <b>{activeOp.value}</b>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/BST/BST.py"}
          explanationFileName={"utils/BST/BST.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
};

export default BST;
