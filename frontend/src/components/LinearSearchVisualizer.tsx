import React, { useEffect, useState } from "react";
import Popup from "./popup";
import { ApiStep, NodeStatus, fetchSteps } from "../api/steps";

const MAX_ARRAY_SIZE = 15;

const NODE_CLASSES: Record<NodeStatus, string> = {
  normal: "border-white",
  active: "border-yellow-500 bg-yellow-900 text-yellow-100",
  sorted: "border-green-500 bg-green-900 text-green-100",
  danger: "border-red-500 bg-red-900 text-red-100",
};

const LinearSearchVisualizer: React.FC = () => {
  const [array, setArray] = useState<number[]>([]);
  const [keyInput, setKeyInput] = useState<string>("");
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [message, setMessage] = useState<string>("");
  const [keyError, setKeyError] = useState<string>("");
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  useEffect(() => {
    generateRandomArray(MAX_ARRAY_SIZE);
  }, []);

  const hasSteps = steps.length > 0;
  const isFinished = hasSteps && currentStep >= steps.length - 1;

  useEffect(() => {
    if (!isAutoPlaying || !hasSteps || isFinished) return;
    const timer = setTimeout(() => {
      setCurrentStep((s) => Math.min(s + 1, steps.length - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [isAutoPlaying, hasSteps, isFinished, currentStep, steps.length]);

  useEffect(() => {
    if (isFinished) setIsAutoPlaying(false);
  }, [isFinished]);

  useEffect(() => {
    setMessage(steps[currentStep]?.message ?? "");
  }, [steps, currentStep]);

  const generateRandomArray = (size: number) => {
    const randomArray = Array.from({ length: size }, () =>
      Math.floor(Math.random() * 100)
    );
    setArray(randomArray);
    resetSearch();
  };

  const handleKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setKeyInput(e.target.value);
    setKeyError("");
    resetSearch();
  };

  const resetSearch = () => {
    setSteps([]);
    setCurrentStep(0);
    setMessage("");
    setIsAutoPlaying(false);
  };

  const handleStart = async () => {
    if (keyInput === "") {
      setKeyError("Please enter a Key");
      return;
    }
    const key = parseInt(keyInput);
    if (Number.isNaN(key)) {
      setKeyError("Please enter a valid number");
      return;
    }
    resetSearch();
    try {
      const newSteps = await fetchSteps("linear-search", { array, key });
      setSteps(newSteps);
      setCurrentStep(0);
    } catch (err) {
      setKeyError(
        err instanceof Error
          ? err.message
          : "Could not load steps. Is the backend running on port 8000?"
      );
    }
  };

  const handleNextStep = () => {
    setCurrentStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const stepNode = (index: number) => steps[currentStep]?.nodes[index];

  return (
    <div className="h-full bg-gray-900 text-gray-100 p-4">
      <div className="container mx-auto max-w-5xl">
        <h1 className="text-xl font-bold mb-8 text-center text-white">
          Linear Search Visualizer
        </h1>

        <div className="flex flex-wrap justify-center gap-2 mb-4">
          <button
            className="bg-purple-800 text-white font-semibold p-2 rounded hover:bg-purple-900 mb-3 mr-2"
            onClick={() => generateRandomArray(MAX_ARRAY_SIZE)}
          >
            New Array
          </button>

          <div className="relative">
            <input
              type="number"
              value={keyInput}
              onChange={handleKeyChange}
              className={`p-2 border-2 rounded-lg text-white w-24 bg-gray-800 ${
                keyError ? "border-red-500" : "border-white"
              }`}
              placeholder="Key"
            />
            {keyError && (
              <div className="absolute left-0 top-full mt-1 text-red-500 text-xs">
                {keyError}
              </div>
            )}
          </div>

          <button
            className="bg-green-600 text-white font-semibold px-3 p-2 rounded hover:bg-green-700 mb-3 mr-2"
            onClick={() => void handleStart()}
            disabled={hasSteps && !isFinished}
          >
            Start
          </button>

          <button
            className="bg-purple-800 text-white font-semibold p-2 rounded hover:bg-purple-900 mb-3 mr-2"
            onClick={handleNextStep}
            disabled={!hasSteps || isFinished}
          >
            Next Step
          </button>

          <button
            className={`text-white font-semibold px-3 p-2 rounded mb-3 mr-2 ${
              isAutoPlaying ? "bg-red-600" : "bg-yellow-600"
            }`}
            onClick={() => setIsAutoPlaying(!isAutoPlaying)}
            disabled={!hasSteps || isFinished}
          >
            {isAutoPlaying ? "Pause" : "Auto"}
          </button>

          <button
            onClick={() => setIsPopupOpen(true)}
            className="py-2 bg-blue-600 px-2 text-white font-semibold rounded mb-3"
          >
            Open Explanation & Code
          </button>
          {isPopupOpen && (
            <Popup
              codeFileName={"utils/linear search/linear_search.py"}
              explanationFileName={"utils/linear search/linear_search.html"}
              onClose={() => setIsPopupOpen(false)}
            />
          )}
        </div>

        <div className="mb-2 bg-gray-800 p-6 rounded-lg">
          <div className="flex justify-center space-x-2 mb-8">
            {array.map((value, index) => {
              const status = stepNode(index)?.status ?? "normal";
              return (
                <div
                  key={index}
                  className="relative w-12 flex flex-col items-center"
                >
                  <div
                    className={`w-12 h-12 border-2 flex items-center justify-center text-lg font-semibold rounded-lg ${NODE_CLASSES[status]}`}
                  >
                    {value}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">{index}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-gray-800 p-3 rounded-lg">
          <h2 className="text-xl font-semibold mb-2 underline">
            Search Steps:
          </h2>
          <div>
            <p>
              <strong>Key:</strong>{" "}
              {keyInput !== "" ? keyInput : "Not set"}
            </p>
          </div>
          <div className={`mb-2 text-lg ${!hasSteps ? "hidden" : ""}`}>
            <strong>Step-{currentStep + 1}:</strong> {message}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LinearSearchVisualizer;
