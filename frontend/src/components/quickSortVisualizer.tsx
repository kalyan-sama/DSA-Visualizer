import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import Popup from "./popup";
import { ApiStep, fetchSteps } from "../api/steps";
import { statusClass } from "../status";
import StepMessage from "./StepMessage";

const MAX_ARRAY_SIZE = 10;
const STEP_DELAY_MS = 700;
const POINTER_CLASS: Record<string, string> = {
  Pivot: "pointer-qp",
  i: "pointer-qi",
  j: "pointer-qj",
};

function generateRandomArray(size: number): number[] {
  return Array.from({ length: size }, () => 5 + Math.floor(Math.random() * 95));
}

const QuickSortVisualizer: React.FC = () => {
  const [array, setArray] = useState<number[]>(() =>
    generateRandomArray(MAX_ARRAY_SIZE)
  );
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const viewRef = useRef<HTMLDivElement>(null);
  // Space between two bar centers, measured from the rendered layout.
  const [pitch, setPitch] = useState(72);

  // Ask the backend for the steps. The backend does all the sorting work.
  const loadSteps = useCallback(async (input: number[]) => {
    setIsLoading(true);
    setError("");
    setIsAutoMode(false);
    setSteps([]);
    setCurrentStep(0);
    try {
      const newSteps = await fetchSteps("quick-sort", { array: input });
      setSteps(newSteps);
    } catch (err) {
      setSteps([]);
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

  const step = steps[currentStep];
  const hasSteps = steps.length > 0;
  const message = step?.message ?? "";

  // Paint the array from the current step. Before the steps arrive, draw the
  // input array with no marks.
  const values = step ? step.nodes.map((node) => node.cells[0]?.value ?? 0) : array;

  // Measure how far apart the bars are, so the swap slide lands exactly on
  // the other bar.
  useLayoutEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const items = el.querySelectorAll<HTMLElement>(".qs-item");
    if (items.length >= 2) {
      const next =
        items[1].getBoundingClientRect().left -
        items[0].getBoundingClientRect().left;
      if (next > 0) setPitch(next);
    }
  }, [values.length]);

  // A swap step marks the two cells that traded values. Find which other
  // index each swapped bar came from, so it can slide across.
  const prevValues =
    currentStep > 0 && steps[currentStep - 1]
      ? steps[currentStep - 1].nodes.map((node) => node.cells[0]?.value ?? 0)
      : null;
  const selectedIndexes = step
    ? step.nodes.reduce<number[]>((list, node, index) => {
        if (node.cells[0]?.selected) list.push(index);
        return list;
      }, [])
    : [];
  const slideFrom = (index: number): number | null => {
    if (!prevValues || selectedIndexes.length !== 2) return null;
    if (!selectedIndexes.includes(index)) return null;
    const other = selectedIndexes.find((i) => i !== index);
    if (other === undefined) return null;
    // The value at this index came from the other selected index.
    if (prevValues[index] !== values[other]) return null;
    return other - index;
  };
  const maxValue = Math.max(...values, 1);
  const minValue = Math.min(...values, 0);
  const barHeight = (value: number) =>
    46 + ((value - minValue) / Math.max(maxValue - minValue, 1)) * 110;

  const pointers = step?.pointers ?? [];
  const pointerIndex = (label: string) =>
    pointers.find((p) => p.label === label)?.index;

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Algorithm · Sorting</span>
          <h1 className="vz-title">Quick sort</h1>
          <p className="vz-sub">
            Pick a pivot, move smaller values to its left, then sort each side.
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
                !hasSteps ||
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
              <div className="array-view qs-array-view" ref={viewRef}>
                {values.map((value, index) => {
                  const node = step?.nodes[index];
                  const cell = node?.cells[0] ?? null;
                  const cls = cell?.selected
                    ? "st-picked"
                    : cell?.highlight
                    ? "st-active"
                    : cell?.consumed
                    ? "st-consumed"
                    : node
                    ? statusClass[node.status]
                    : "st-normal";
                  const itemPointers = pointers.filter((p) => p.index === index);
                  const from = slideFrom(index);
                  return (
                    <div key={index} className="array-item qs-item">
                      <div className="qs-bar-area">
                        <div
                          key={`${index}-${currentStep}`}
                          className={`cell qs-bar ${cls} ${
                            from !== null ? "qs-swap" : ""
                          }`}
                          style={
                            {
                              height: barHeight(value),
                              "--qs-from": from ?? 0,
                              "--qs-pitch": `${pitch}px`,
                            } as React.CSSProperties
                          }
                        >
                          {value}
                        </div>
                      </div>
                      <div className="array-index">{index}</div>
                      <div className="array-pointers qs-pointers">
                        {itemPointers.map((pointer) => (
                          <motion.span
                            key={pointer.label}
                            className={`pointer ${
                              POINTER_CLASS[pointer.label] ?? "pointer-qi"
                            }`}
                            initial={{ y: -10, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ duration: 0.28, ease: "easeOut" }}
                          >
                            {pointer.label}
                          </motion.span>
                        ))}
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
                  <span className="legend-dot dot-active" /> Pivot / comparing
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-picked" /> Swapped
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-sorted" /> In place
                </span>
              </div>
            </div>
          </div>

          <div className="stage-footer">
            <div className="step-panel">
              <div className="step-panel-head">
                <span className="step-panel-title">Sorting steps</span>
                <span className="step-count">
                  Step {hasSteps ? currentStep + 1 : 0} of {steps.length}
                </span>
              </div>
              <p className="step-msg">
                <StepMessage
                  text={
                    hasSteps
                      ? message
                      : isLoading
                      ? "Building the steps..."
                      : "No step yet."
                  }
                />
              </p>
              <div className="chip-row">
                <span className="chip">
                  Pivot <b>{pointerIndex("Pivot") ?? "—"}</b>
                </span>
                <span className="chip">
                  i <b>{pointerIndex("i") ?? "—"}</b>
                </span>
                <span className="chip">
                  j <b>{pointerIndex("j") ?? "—"}</b>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/quick sort/quick_sort.py"}
          explanationFileName={"utils/quick sort/quick_sort.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
};

export default QuickSortVisualizer;
