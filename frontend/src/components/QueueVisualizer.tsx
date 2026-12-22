import React, { useCallback, useEffect, useState } from "react";
import Popup from "./popup";
import { ApiStep, NodeStatus, fetchSteps } from "../api/steps";

type QueueOperation =
  | { type: "enqueue"; value: string }
  | { type: "dequeue" }
  | { type: "clear" };

const STATUS_CLASSES: Record<NodeStatus, string> = {
  normal: "border-white",
  active: "border-yellow-400 bg-yellow-900",
  sorted: "border-green-500 bg-green-900",
  danger: "border-red-500 bg-red-900",
};

function nodeText(node: ApiStep["nodes"][number]): string {
  const cell = node.cells[0];
  if (!cell) return "";
  return cell.label ?? String(cell.value);
}

const QueueVisualizer: React.FC = () => {
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [inputValue, setInputValue] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [inputError, setInputError] = useState<string>("");
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (inputError) {
      const timer = setTimeout(() => setInputError(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [inputError]);

  const step = steps[steps.length - 1];
  // The backend draws the queue from front to rear (x increases).
  const queue = step
    ? [...step.nodes]
        .sort((a, b) => a.x - b.x)
        .map(nodeText)
    : [];

  const loadSteps = useCallback(
    async (currentItems: string[], operation: QueueOperation | null) => {
      setError("");
      try {
        const newSteps = await fetchSteps("queue", {
          items: currentItems,
          operation,
        });
        setSteps(newSteps);
        return true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load steps. Is the backend running on port 8000?"
        );
        return false;
      }
    },
    []
  );

  useEffect(() => {
    void loadSteps([], null);
  }, [loadSteps]);

  const enqueue = async (element: string) => {
    if (!element) {
      setInputError("Enter element to enqueue");
      return;
    }
    const ok = await loadSteps(queue, { type: "enqueue", value: element });
    if (ok) {
      setInputValue("");
      setInputError("");
    }
  };

  const dequeue = async () => {
    if (queue.length === 0) {
      setError("Queue is empty!!");
      return;
    }
    await loadSteps(queue, { type: "dequeue" });
  };

  const clearQueue = async () => {
    await loadSteps(queue, { type: "clear" });
  };

  const front = () => queue[0] || "Queue is empty";
  const rear = () => queue[queue.length - 1] || "Queue is empty";

  return (
    <div className="w-full p-8 mx-auto bg-gray-800 rounded-lg shadow-lg">
      <h1 className="text-2xl text-white font-bold mb-6 text-center">
        Queue Visualizer
      </h1>
      <div className="max-w-md mx-auto">
        <input
          type="text"
          className={`w-full mb-2 p-2 border-2 rounded mb-1 text-black bg-gray-100 ${
            inputError ? "border-red-500" : ""
          }`}
          placeholder="Enter a value to enqueue..."
          maxLength={5}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void enqueue(inputValue)}
        />
        {inputError && (
          <p className="text-red-500 text-sm mb-2">{inputError}</p>
        )}
        <div className="flex flex-col mb-6">
          <div className="flex flex-row space-x-2 mb-2">
            <button
              className="flex-1 bg-purple-600 text-white font-semibold p-2 rounded hover:bg-purple-700"
              onClick={() => void enqueue(inputValue)}
            >
              Enqueue
            </button>
            <button
              className="flex-1 bg-red-600 text-white font-semibold p-2 rounded hover:bg-red-700"
              onClick={() => void dequeue()}
            >
              Dequeue
            </button>
            <button
              className="flex-1 bg-yellow-600 text-white font-semibold p-2 rounded hover:bg-yellow-700"
              onClick={() => void clearQueue()}
            >
              Clear Queue
            </button>
          </div>
          <button
            onClick={() => setIsPopupOpen(true)}
            className="flex-1 max-w-md py-2 bg-blue-600 text-white font-semibold rounded "
          >
            Open Explanation & Code
          </button>
          {isPopupOpen && (
            <Popup
              codeFileName={"utils/queue/queue.py"}
              explanationFileName={"utils/queue/queue.html"}
              onClose={() => setIsPopupOpen(false)}
            />
          )}
        </div>

        {error && (
          <div
            className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4"
            role="alert"
          >
            <span className="block sm:inline">{error}</span>
          </div>
        )}
      </div>

      <div className="bg-gray-700 p-4 rounded-lg">
        <p className="mb-4 text-lg font-semibold text-white">
          Front Element: <span className="text-yellow-400 mr-6">{front()}</span>
          Rear Element: <span className="text-yellow-400 mr-6">{rear()}</span>
          Queue Length:{" "}
          <span className="text-yellow-400 mr-6">
            {queue.length || "Queue is empty"}
          </span>
        </p>
        <div className="flex justify-between items-center mb-2"></div>

        <div className="flex flex-row items-center">
          {queue.length != 0 && (
            <div className="mr-1 text-green-400">Enqueue ➔</div>
          )}
          {step &&
            [...step.nodes]
              .sort((a, b) => a.x - b.x)
              .map((node, i, nodes) => (
                <div key={node.id} className="flex flex-col items-center mr-1">
                  <div
                    className={`border-2 text-center rounded p-3 text-white ${
                      STATUS_CLASSES[node.status]
                    }`}
                  >
                    {nodeText(node)}
                  </div>
                  <div className="h-4 mt-1 text-xs font-bold text-cyan-400 whitespace-nowrap">
                    {i === 0 && nodes.length === 1
                      ? "Front / Rear"
                      : i === 0
                      ? "Front"
                      : i === nodes.length - 1
                      ? "Rear"
                      : ""}
                  </div>
                </div>
              ))}
          {queue.length != 0 && (
            <div className="ml-1 text-red-400">➔ Dequeue</div>
          )}
        </div>
        {step && <p className="mt-3 text-sm text-gray-300">{step.message}</p>}
      </div>
    </div>
  );
};

export default QueueVisualizer;
