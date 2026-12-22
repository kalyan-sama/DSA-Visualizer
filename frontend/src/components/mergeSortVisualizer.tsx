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

const MAX_ARRAY_SIZE = 10;
const STEP_DELAY_MS = 1000;

// ---- Types that match the JSON from the Rust backend (backend/src/model.rs) ----

interface Cell {
  value: number;
  highlight: boolean;
}

type NodeStatus = "normal" | "sorted";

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
    const cellClass = sorted
      ? "border-green-500 bg-green-900"
      : "border-white";

    return (
      <div className="flex rounded">
        <Handle type="source" position={Position.Bottom} id="sourceHandle" />
        {data.cells.map((cell, index) => (
          <div
            key={index}
            className={`text-white text-center rounded border-2 p-3 ${
              cell?.highlight ? "border-yellow-500 bg-yellow-900" : cellClass
            }`}
          >
            {cell ? cell.value : ""}
          </div>
        ))}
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
          : "Could not load steps. Is the backend running on port 8000?"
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
    <div className="flex w-full h-screen">
      <div className="w-1/4 p-4">
        <h1 className="text-xl font-bold mb-8 text-center text-white">
          Merge Sort Visualizer
        </h1>
        <div className="controls flex flex-col">
          <button
            className="flex-1 bg-purple-800 text-white font-semibold p-2 rounded hover:bg-purple-900 mb-3 mt-3"
            onClick={() => setArray(generateRandomArray(MAX_ARRAY_SIZE))}
            disabled={isLoading}
          >
            Generate New Array
          </button>
          <div className="flex flex-row gap-2">
            <button
              className="flex-1 bg-blue-600 text-white font-semibold p-2 rounded hover:bg-blue-700 mb-3 "
              onClick={onPreviousStep}
              disabled={currentStep === 0 || isAutoMode || isLoading}
            >
              Previous Step
            </button>
            <button
              className="flex-1 bg-green-600 text-white font-semibold p-2 rounded hover:bg-green-700 mb-3 "
              onClick={onNextStep}
              disabled={
                steps.length === 0 ||
                currentStep === steps.length - 1 ||
                isAutoMode ||
                isLoading
              }
            >
              Next Step
            </button>
          </div>
          <button
            className={`flex-1 text-white font-semibold p-2 rounded mb-2 ${
              isAutoMode ? "bg-red-600" : "bg-yellow-600"
            }`}
            onClick={() => setIsAutoMode((prev) => !prev)}
            disabled={steps.length <= 1 || isLoading}
          >
            {isAutoMode ? "Pause" : "Auto"}
          </button>

          <button
            onClick={() => setIsPopupOpen(true)}
            className="flex-1 max-w-md mt-2 py-2 bg-blue-600 text-white font-semibold rounded mb-4"
          >
            Open Explanation & Code
          </button>
          {isPopupOpen && (
            <Popup
              codeFileName={"utils/merge sort/merge_sort.py"}
              explanationFileName={"utils/merge sort/merge_sort.html"}
              onClose={() => setIsPopupOpen(false)}
            />
          )}
        </div>
        <div className="mt-4">
          <h3 className="text-xl underline font-bold">Sorting Steps:</h3>
          {isLoading && <p>Computing steps on the server...</p>}
          {error && (
            <p className="text-red-400 mt-2">
              {error}
              <br />
              Start the backend with <code>cargo run</code> in the{" "}
              <code>backend</code> folder.
            </p>
          )}
          {!isLoading && !error && (
            <p>
              Step {steps.length > 0 ? currentStep + 1 : 0} of {steps.length}:{" "}
              {message}
            </p>
          )}
        </div>
      </div>
      <div className="w-3/4 h-full border-2">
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
          <Background />
          <Controls showInteractive={false}></Controls>
        </ReactFlow>
      </div>
    </div>
  );
}

export default MergeSortVisualizer;
