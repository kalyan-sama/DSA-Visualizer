import React, { useCallback, useEffect, useState } from "react";
import Popup from "./popup";
import { ApiStep, NodeStatus, fetchSteps } from "../api/steps";

type ListOperation =
  | { type: "insertHead"; value: string }
  | { type: "insertTail"; value: string }
  | { type: "insertAt"; value: string; index: number }
  | { type: "deleteHead" }
  | { type: "deleteTail" }
  | { type: "deleteAt"; index: number };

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

const LinkedListVisualizer: React.FC = () => {
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [inputValue, setInputValue] = useState<string>("");
  const [index, setIndex] = useState<number>(0);
  const [showInsertPopUp, setShowInsertPopUp] = useState(false);
  const [showDeletePopUp, setShowDeletePopUp] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  useEffect(() => {
    if (errorMessage) {
      const timer = setTimeout(() => setErrorMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [errorMessage]);

  const step = steps[steps.length - 1];
  // The backend draws the list from head to tail (x increases).
  const list = step
    ? [...step.nodes]
        .sort((a, b) => a.x - b.x)
        .map(nodeText)
    : [];

  const loadSteps = useCallback(
    async (currentItems: string[], operation: ListOperation | null) => {
      setErrorMessage(null);
      // No operation on an empty list: keep the empty view without an API call.
      if (operation === null && currentItems.length === 0) {
        setSteps([]);
        return true;
      }
      try {
        const newSteps = await fetchSteps("linked-list", {
          items: currentItems,
          operation,
        });
        setSteps(newSteps);
        return true;
      } catch (err) {
        setErrorMessage(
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

  const handleInsert = async () => {
    if (!inputValue) return;
    const ok = await loadSteps(list, { type: "insertTail", value: inputValue });
    if (ok) setInputValue("");
  };

  const handleDeleteHead = async () => {
    if (list.length > 0) await loadSteps(list, { type: "deleteHead" });
  };

  const handleDeleteTail = async () => {
    if (list.length > 0) await loadSteps(list, { type: "deleteTail" });
  };

  const handleInsertAtIndex = async (targetIndex: number) => {
    setShowInsertPopUp(false);
    if (!inputValue) {
      setErrorMessage("Invalid index for insertion");
      return;
    }
    if (!Number.isInteger(targetIndex)) {
      setErrorMessage("Invalid index for insertion");
      return;
    }
    const ok = await loadSteps(list, {
      type: "insertAt",
      value: inputValue,
      index: targetIndex,
    });
    if (ok) {
      setIndex(0);
      setInputValue("");
    }
  };

  const handleDeleteAtIndex = async (targetIndex: number) => {
    setShowDeletePopUp(false);
    if (!Number.isInteger(targetIndex)) {
      setErrorMessage("Invalid index for deletion");
      return;
    }
    await loadSteps(list, { type: "deleteAt", index: targetIndex });
    setIndex(0);
  };

  const PopupComponent: React.FC<{
    title: string;
    onSubmit: () => void;
    onCancel: () => void;
    buttonText: string;
    buttonClass: string;
    children: React.ReactNode;
  }> = ({ title, onSubmit, onCancel, buttonText, buttonClass, children }) => (
    <div className="fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-gray-800 border border-gray-600 p-6 rounded-lg shadow-xl w-full max-w-sm">
        <h2 className="text-xl text-white mb-4">{title}</h2>
        {children}
        <div className="flex justify-end">
          <button className={`${buttonClass} mr-2`} onClick={onSubmit}>
            {buttonText}
          </button>
          <button
            className="bg-gray-600 text-white font-semibold px-4 py-2 rounded hover:bg-gray-700"
            onClick={onCancel}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full p-8 mx-auto bg-gray-800 rounded-lg shadow-lg">
      <h1 className="text-2xl text-white font-bold mb-6 text-center">
        Linked List Visualizer
      </h1>
      <div className="max-w-md mx-auto mb-6">
        <div className="flex gap-2 mb-3">
          <input
            type="text"
            placeholder="Enter a value to insert..."
            className="w-full p-2 border rounded text-black bg-gray-100"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleInsert()}
          />
          <button
            className="bg-purple-600 text-white font-semibold p-2 px-3 rounded hover:bg-purple-700"
            onClick={() => void handleInsert()}
          >
            Insert
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-3">
          <button
            className="bg-blue-600 text-white font-semibold p-2 rounded hover:bg-blue-700"
            onClick={() => setShowInsertPopUp(true)}
          >
            Insert At Index
          </button>
          <button
            className="bg-blue-600 text-white font-semibold p-2 rounded hover:bg-blue-700"
            onClick={() => setShowDeletePopUp(true)}
          >
            Delete At Index
          </button>
          <button
            className="bg-red-600 text-white font-semibold p-2 rounded hover:bg-red-700"
            onClick={() => void handleDeleteHead()}
          >
            Delete Head
          </button>
          <button
            className="bg-red-600 text-white font-semibold p-2 rounded hover:bg-red-700"
            onClick={() => void handleDeleteTail()}
          >
            Delete Tail
          </button>
          <button
            onClick={() => setIsPopupOpen(true)}
            className="col-span-2 py-2 bg-blue-600 text-white font-semibold rounded hover:bg-blue-700"
          >
            Open Explanation & Code
          </button>
        </div>
        {isPopupOpen && (
          <Popup
            codeFileName={"utils/linked list/linked_list.py"}
            explanationFileName={"utils/linked list/linkedList.html"}
            onClose={() => setIsPopupOpen(false)}
          />
        )}

        {errorMessage && (
          <div
            className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4"
            role="alert"
          >
            <span className="block sm:inline">{errorMessage}</span>
          </div>
        )}
      </div>

      {showInsertPopUp && (
        <PopupComponent
          title="Insert at Index"
          onSubmit={() => void handleInsertAtIndex(index)}
          onCancel={() => setShowInsertPopUp(false)}
          buttonText="Insert"
          buttonClass="bg-purple-600 text-white font-semibold px-4 py-2 rounded hover:bg-purple-700"
        >
          <input
            type="number"
            className="w-full p-2 border rounded mb-4 text-black"
            placeholder="Enter an Index to Insert at..."
            value={index || ""}
            onChange={(e) => setIndex(parseInt(e.target.value))}
          />
          <input
            type="text"
            className="w-full p-2 border rounded mb-4 text-black"
            placeholder="Enter a value to Insert ..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
          />
        </PopupComponent>
      )}

      {showDeletePopUp && (
        <PopupComponent
          title="Delete at Index"
          onSubmit={() => void handleDeleteAtIndex(index)}
          onCancel={() => setShowDeletePopUp(false)}
          buttonText="Delete"
          buttonClass="bg-red-600 text-white font-semibold px-4 py-2 rounded hover:bg-red-700"
        >
          <input
            type="number"
            className="w-full p-2 border rounded mb-4 text-black"
            placeholder="Enter an Index to delete at..."
            value={index}
            onChange={(e) => setIndex(parseInt(e.target.value))}
          />
        </PopupComponent>
      )}

      <div className="bg-gray-700 p-4 rounded-lg overflow-x-auto">
        <div className="flex items-start">
          {list.length > 0 && <div className="p-2 font-bold">HEAD → </div>}
          {step &&
            [...step.nodes]
              .sort((a, b) => a.x - b.x)
              .map((node, i) => (
                <React.Fragment key={node.id}>
                  <div className="flex flex-col items-center mr-2">
                    <div
                      className={`flex border-2 rounded ${
                        STATUS_CLASSES[node.status]
                      }`}
                    >
                      <div className="w-16 text-center border-r border-white p-2">
                        {nodeText(node)}
                      </div>
                      <div className="w-16 text-center p-2">Next</div>
                    </div>
                    <div className="text-sm text-gray-400 mt-1">
                      Index: {i}
                    </div>
                  </div>
                  {i < list.length - 1 && (
                    <div className="text-white p-2"> → </div>
                  )}
                </React.Fragment>
              ))}
          {list.length > 0 && <div className="text-white p-2"> → NULL</div>}
        </div>
        {step && <p className="mt-3 text-sm text-gray-300">{step.message}</p>}
      </div>
    </div>
  );
};

export default LinkedListVisualizer;
