import React, { useCallback, useEffect, useState } from "react";
import Popup from "./popup";
import { ApiStep, NodeStatus, fetchSteps } from "../api/steps";

type StackOperation =
  | { type: "push"; value: string }
  | { type: "pop" }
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

const StackVisualizer: React.FC = () => {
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
  // The backend draws the stack from bottom to top (y decreases upward).
  const items = step
    ? [...step.nodes]
        .sort((a, b) => b.y - a.y)
        .map(nodeText)
    : [];

  const loadSteps = useCallback(
    async (currentItems: string[], operation: StackOperation | null) => {
      setError("");
      try {
        const newSteps = await fetchSteps("stack", {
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

  const pushToStack = async (element: string) => {
    if (!element) {
      setInputError("Enter element to push");
      return;
    }
    const ok = await loadSteps(items, { type: "push", value: element });
    if (ok) {
      setInputValue("");
      setInputError("");
    }
  };

  const popFromStack = async () => {
    if (items.length === 0) {
      setError("Cannot pop from an empty stack");
      return;
    }
    await loadSteps(items, { type: "pop" });
  };

  const clearStack = async () => {
    await loadSteps(items, { type: "clear" });
  };

  const getTopElement = () => items[items.length - 1] || "Stack is empty";

  return (
    <div className="max-w-md w-full p-8 mx-auto bg-gray-800 rounded-lg shadow-lg">
      <h1 className="text-2xl text-white font-bold mb-6 text-center">
        Stack Visualizer
      </h1>
      <div className="mb-2">
        <input
          type="text"
          className={`w-full p-2 border-2 rounded mb-2 text-black bg-gray-100 ${
            inputError ? "border-red-500" : ""
          }`}
          placeholder="Enter a value to push..."
          maxLength={10}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void pushToStack(inputValue)}
        />
        {inputError && (
          <p className="text-red-500 text-sm mb-2">{inputError}</p>
        )}
        <div className="flex flex-col">
          <div className="flex flex-row space-x-2">
            <button
              className="flex-1 bg-purple-600 text-white font-semibold p-2 rounded hover:bg-purple-700"
              onClick={() => void pushToStack(inputValue)}
            >
              Push
            </button>
            <button
              className="flex-1 bg-red-600 text-white font-semibold p-2 rounded hover:bg-red-700"
              onClick={() => void popFromStack()}
            >
              Pop
            </button>
            <button
              className="flex-1 bg-yellow-600 text-white font-semibold p-2 rounded hover:bg-yellow-700"
              onClick={() => void clearStack()}
            >
              Clear
            </button>
          </div>
          <button
            onClick={() => setIsPopupOpen(true)}
            className="flex-1 max-w-md mt-2 py-2 bg-blue-600 text-white rounded mb-4"
          >
            Open Explanation & Code
          </button>
          {isPopupOpen && (
            <Popup
              codeFileName={"utils/stack/stack.py"}
              explanationFileName={"utils/stack/stack.html"}
              onClose={() => setIsPopupOpen(false)}
            />
          )}
        </div>
      </div>
      {error && (
        <div
          className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4"
          role="alert"
        >
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      <div className="bg-gray-700 p-4 rounded-lg">
        <p className="mb-4 text-lg font-semibold text-white">
          Top Element:{" "}
          <span className="text-yellow-400">{getTopElement()}</span>
          <br />
          Stack Size:{" "}
          <span className="text-yellow-400">
            {items.length || "Stack is empty"}
          </span>
        </p>
        <div className="space-y-2">
          {step &&
            [...step.nodes]
              .sort((a, b) => a.y - b.y)
              .map((node) => (
                <div
                  key={node.id}
                  className={`border-2 text-center rounded p-1 text-white ${
                    STATUS_CLASSES[node.status]
                  }`}
                >
                  {nodeText(node)}
                </div>
              ))}
        </div>
        {step && (
          <p className="mt-3 text-sm text-gray-300">{step.message}</p>
        )}
      </div>
    </div>
  );
};

export default StackVisualizer;
