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

  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);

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
            : "Could not load steps. Is the backend running on port 8000?"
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
        data: { label: value ?? "" },
        style: {
          width: 40,
          height: 40,
          borderRadius: "50%",
          border: `2px solid ${visual.border}`,
          color: "white",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: "14px",
          backgroundColor: visual.bg,
        },
      };
    });

    const flowEdges: Edge[] = step.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLORS[edge.status] },
      style: { strokeWidth: 2, stroke: EDGE_COLORS[edge.status] },
      animated: edge.status !== "normal",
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

  const onNext = () => {
    setCurrentStep((step) => Math.min(step + 1, steps.length - 1));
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

    // Keep the client's value list in sync for the next request.
    if (operation.type === "insert" && !values.includes(value)) {
      setValues([...values, value]);
    } else if (operation.type === "delete") {
      setValues(values.filter((v) => v !== value));
    }
  };

  const message =
    steps[currentStep]?.message ??
    (isLoading ? "Computing steps on the server..." : "");

  return (
    <div className="flex h-screen w-full">
      <div className="w-1/4 p-4">
        <h2 className="text-xl font-bold mb-8 text-center text-white">
          BST Visualizer
        </h2>
        <div className="flex flex-col">
          <button
            onClick={() => void handleNewTree()}
            className="bg-purple-800 text-white font-semibold p-2 rounded hover:bg-purple-900 mb-3 mt-3"
            disabled={isAutoMode || isLoading}
          >
            Generate New Tree
          </button>
          <div className="mb-3">
            <input
              type="number"
              value={inputValue}
              onChange={handleInputChange}
              className={`w-full p-2 border-2 rounded-lg text-white bg-gray-800 ${
                inputError ? "border-red-500" : "border-white"
              }`}
              placeholder="Enter an input value..."
            />
            {inputError && (
              <div className="mt-1 text-red-500 text-xs">{inputError}</div>
            )}
            <div className="flex mt-3">
              <button
                onClick={() => void applyOperation({ type: "insert", value: 0 })}
                className="flex-1 bg-blue-500 font-semibold text-white py-2 rounded mr-2"
                disabled={isAutoMode || isLoading}
              >
                Insert
              </button>
              <button
                onClick={() => void applyOperation({ type: "search", value: 0 })}
                className="flex-1 bg-purple-500 font-semibold text-white py-2 rounded mr-2"
                disabled={isAutoMode || isLoading}
              >
                Search
              </button>
              <button
                onClick={() => void applyOperation({ type: "delete", value: 0 })}
                className="flex-1 bg-red-500 font-semibold text-white py-2 rounded"
                disabled={isAutoMode || isLoading}
              >
                Delete
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setCurrentStep((s) => Math.max(s - 1, 0))}
              className="flex-1 bg-blue-600 font-semibold text-white p-2 rounded"
              disabled={isAutoMode || isLoading || currentStep === 0}
            >
              Previous
            </button>
            <button
              onClick={onNext}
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
              onClick={onAuto}
              className={`flex-1 text-white font-semibold p-2 rounded ${
                isAutoMode ? "bg-red-600" : "bg-yellow-600"
              }`}
              disabled={steps.length <= 1 || isLoading}
            >
              {isAutoMode ? "Pause" : "Auto"}
            </button>
          </div>
          <button
            onClick={() => setIsPopupOpen(true)}
            className="flex-1 max-w-md mt-3 py-2 bg-blue-600 text-white font-semibold rounded mb-4"
          >
            Open Explanation & Code
          </button>
          {isPopupOpen && (
            <Popup
              codeFileName={"utils/BST/BST.py"}
              explanationFileName={"utils/BST/BST.html"}
              onClose={() => setIsPopupOpen(false)}
            />
          )}

          <div className="mt-4">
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
        </div>
      </div>
      <div className="w-3/4 border-2 border-white">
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
          <Background />
          <Controls showInteractive={false}></Controls>
        </ReactFlow>
      </div>
    </div>
  );
};

export default BST;
