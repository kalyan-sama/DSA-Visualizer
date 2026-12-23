import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Popup from "./popup";
import { ApiStep, fetchSteps } from "../api/steps";
import { statusClass } from "../status";
import StepMessage from "./StepMessage";

const MAX_ARRAY_SIZE = 15;

const BinarySearchVisualizer: React.FC = () => {
  const [array, setArray] = useState<number[]>([]);
  const [keyInput, setKeyInput] = useState<string>("");
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [message, setMessage] = useState<string>("");
  const [keyError, setKeyError] = useState<string>("");
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  useEffect(() => {
    generateRandomSortedArray(MAX_ARRAY_SIZE);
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

  const generateRandomSortedArray = (size: number) => {
    const randomArray = Array.from({ length: size }, () =>
      Math.floor(Math.random() * 100)
    ).sort((a, b) => a - b);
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
      setKeyError("Please enter a key");
      return;
    }
    const key = parseInt(keyInput);
    if (Number.isNaN(key)) {
      setKeyError("Please enter a valid number");
      return;
    }
    resetSearch();
    try {
      const newSteps = await fetchSteps("binary-search", { array, key });
      setSteps(newSteps);
      setCurrentStep(0);
    } catch (err) {
      setKeyError(
        err instanceof Error
          ? err.message
          : "Could not load steps. Check your connection and try again."
      );
    }
  };

  const handleNextStep = () => {
    setCurrentStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const stepNode = (index: number) => steps[currentStep]?.nodes[index];

  const pointers = steps[currentStep]?.pointers ?? [];
  const pointerIndex = (label: string) =>
    pointers.find((p) => p.label === label)?.index;
  const low = pointerIndex("L");
  const high = pointerIndex("H");
  const mid = pointerIndex("M");

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Algorithm · Searching</span>
          <h1 className="vz-title">Binary search</h1>
          <p className="vz-sub">
            Halve a sorted range at each step. Watch low, mid and high point at
            the key.
          </p>
        </div>

        <div className="control-group">
          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={() => generateRandomSortedArray(MAX_ARRAY_SIZE)}
          >
            New array
          </button>

          <div className="field">
            <label className="side-label" htmlFor="binary-key">
              Search key
            </label>
            <input
              id="binary-key"
              type="number"
              value={keyInput}
              onChange={handleKeyChange}
              className={`input ${keyError ? "invalid" : ""}`}
              placeholder="Key"
            />
            {keyError && <p className="field-error">{keyError}</p>}
          </div>

          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void handleStart()}
          >
            {hasSteps ? "Restart search" : "Start search"}
          </button>
        </div>

        <hr className="side-divider" />

        <div className="control-group">
          <span className="side-label">Playback</span>
          <button
            type="button"
            className={`btn btn-block ${isAutoPlaying ? "btn-auto-on" : "btn-outline"}`}
            onClick={() => setIsAutoPlaying(!isAutoPlaying)}
            disabled={!hasSteps || isFinished}
          >
            {isAutoPlaying ? "Pause" : "Auto play"}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={handleNextStep}
            disabled={!hasSteps || isFinished}
          >
            Next step
          </button>
          <p className="side-hint">
            Start search builds the steps. Then use Auto play, or click Next
            step to move one step at a time.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-block"
          onClick={() => setIsPopupOpen(true)}
        >
          Explanation &amp; code
        </button>
      </aside>

      <section className="vz-stage plain">
        <div className="stage-wrap">
          <div className="stage-center">
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 18,
                width: "100%",
              }}
            >
              <div className="array-view">
                {array.map((value, index) => {
                  const status = stepNode(index)?.status ?? "normal";
                  const outsideRange =
                    low !== undefined &&
                    high !== undefined &&
                    (index < low || index > high);
                  return (
                    <div key={index} className="array-item">
                      <div
                        className={`cell array-cell ${statusClass[status]}`}
                        style={{ opacity: outsideRange ? 0.35 : 1 }}
                      >
                        {value}
                      </div>
                      <div className="array-index">{index}</div>
                      <div className="array-pointers">
                        {index === low && (
                          <motion.span
                            className="pointer pointer-l"
                            initial={{ x: -30, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                          >
                            L
                          </motion.span>
                        )}
                        {index === mid && (
                          <motion.span
                            className="pointer pointer-m"
                            initial={{ y: -12, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                          >
                            M
                          </motion.span>
                        )}
                        {index === high && (
                          <motion.span
                            className="pointer pointer-h"
                            initial={{ x: 30, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                          >
                            H
                          </motion.span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="legend">
                <span className="legend-item">
                  <span className="legend-dot dot-normal" /> Normal
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-active" /> Checking
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-sorted" /> Found
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-danger" /> Not found
                </span>
              </div>
            </div>
          </div>

          <div className="stage-footer">
            <div className="step-panel">
              <div className="step-panel-head">
                <span className="step-panel-title">Search steps</span>
                <span className="step-count">
                  {hasSteps
                    ? `Step ${currentStep + 1} of ${steps.length}`
                    : "Not started"}
                </span>
              </div>
              <p className="step-msg">
                <StepMessage
                  text={
                    hasSteps ? message : "Enter a key and press Start search."
                  }
                />
              </p>
              <div className="chip-row">
                <span className="chip">
                  Key <b>{keyInput !== "" ? keyInput : "not set"}</b>
                </span>
                <span className="chip">
                  Low <b>{low ?? "—"}</b>
                </span>
                <span className="chip">
                  Mid <b>{mid ?? "—"}</b>
                </span>
                <span className="chip">
                  High <b>{high ?? "—"}</b>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/binary search/binary_search.py"}
          explanationFileName={"utils/binary search/binary_search.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
};

export default BinarySearchVisualizer;
