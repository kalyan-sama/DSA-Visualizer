import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion } from "framer-motion";
import Popup from "./popup";
import { ApiNode, ApiStep, fetchSteps } from "../api/steps";
import { statusClass } from "../status";
import StepMessage from "./StepMessage";

const MAX_ARRAY_SIZE = 10;
const STEP_DELAY_MS = 800;
const POINTER_CLASS: Record<string, string> = {
  Key: "pointer-qp",
  i: "pointer-qi",
  j: "pointer-qj",
};

function generateRandomArray(size: number): number[] {
  return Array.from({ length: size }, () => 5 + Math.floor(Math.random() * 90));
}

function parseCustomArray(raw: string): { values?: number[]; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: "Enter comma-separated numbers, for example 8, 3, 5, 1." };
  }
  const parts = trimmed.split(",").map((part) => part.trim());
  if (parts.some((part) => part === "")) {
    return { error: "Remove extra commas between numbers." };
  }
  if (parts.length > MAX_ARRAY_SIZE) {
    return {
      error: `Use at most ${MAX_ARRAY_SIZE} numbers so the bars stay easy to read.`,
    };
  }
  const values: number[] = [];
  for (const part of parts) {
    if (!/^-?\d+$/.test(part)) {
      return { error: `"${part}" is not a valid whole number.` };
    }
    const num = Number(part);
    if (!Number.isSafeInteger(num)) {
      return { error: `"${part}" is out of range.` };
    }
    values.push(num);
  }
  return { values };
}

function getSlotNodes(step: ApiStep | undefined): ApiNode[] {
  if (!step) return [];
  return step.nodes.filter((node) => node.y === 0);
}

function getKeyNode(step: ApiStep | undefined): ApiNode | null {
  if (!step) return null;
  return step.nodes.find((node) => node.y < 0) ?? null;
}

const InsertionSortVisualizer: React.FC = () => {
  const [array, setArray] = useState<number[]>(() =>
    generateRandomArray(MAX_ARRAY_SIZE)
  );
  const [customInput, setCustomInput] = useState<string>("");
  const [inputError, setInputError] = useState<string>("");
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  const viewRef = useRef<HTMLDivElement>(null);
  const [pitch, setPitch] = useState(72);
  const [keyCenterX, setKeyCenterX] = useState<number | null>(null);

  // Ask the backend for the steps. The backend does all the sorting work.
  const loadSteps = useCallback(async (input: number[]) => {
    setIsLoading(true);
    setError("");
    setIsAutoMode(false);
    setSteps([]);
    setCurrentStep(0);
    try {
      const newSteps = await fetchSteps("insertion-sort", { array: input });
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

  const applyNewArray = (next: number[]) => {
    setInputError("");
    setCustomInput("");
    setArray(next);
  };

  const handleApplyCustom = (event: React.FormEvent) => {
    event.preventDefault();
    const { values, error: parseErr } = parseCustomArray(customInput);
    if (parseErr || !values) {
      setInputError(parseErr ?? "Invalid array.");
      return;
    }
    setInputError("");
    setArray(values);
  };

  const onNextStep = () => {
    setCurrentStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const onPreviousStep = () => {
    setCurrentStep((s) => Math.max(s - 1, 0));
  };

  const step = steps[currentStep];
  const prevStep = currentStep > 0 ? steps[currentStep - 1] : undefined;
  const hasSteps = steps.length > 0;
  const message = step?.message ?? "";

  const slotNodes = getSlotNodes(step);
  const prevSlotNodes = prevStep ? getSlotNodes(prevStep) : null;
  const keyNode = getKeyNode(step);
  const prevKeyNode = prevStep ? getKeyNode(prevStep) : null;
  const keyValue = keyNode?.cells[0]?.value ?? null;
  const isJustLifted = keyNode !== null && prevKeyNode === null;

  const pointers = step?.pointers ?? [];
  const pointerIndex = (label: string) =>
    pointers.find((p) => p.label === label)?.index;
  const passIndex = pointerIndex("i");
  const jIndex = pointerIndex("j");
  const keyIndex = pointerIndex("Key");

  // Compute values across all slots (plus the lifted key) so bar scaling stays consistent.
  const allValues = useMemo(() => {
    if (!step) return array;
    const nums: number[] = [];
    for (const node of getSlotNodes(step)) {
      const val = node.cells[0]?.value;
      if (val !== undefined) nums.push(val);
    }
    const lifted = getKeyNode(step)?.cells[0]?.value;
    if (lifted !== undefined) nums.push(lifted);
    return nums.length > 0 ? nums : array;
  }, [step, array]);

  const maxValue = Math.max(...allValues, 1);
  const minValue = Math.min(...allValues, 0);
  const barHeight = (value: number) =>
    46 + ((value - minValue) / Math.max(maxValue - minValue, 1)) * 108;

  // Measure column spacing and the exact X center of the open slot for the lifted key card.
  const measureLayout = useCallback(() => {
    const el = viewRef.current;
    if (!el) return;
    const items = el.querySelectorAll<HTMLElement>(".is-item");
    if (items.length >= 2) {
      const nextPitch =
        items[1].getBoundingClientRect().left -
        items[0].getBoundingClientRect().left;
      if (nextPitch > 0) setPitch(nextPitch);
    }
    if (keyNode !== null && keyIndex !== undefined && items[keyIndex]) {
      const viewRect = el.getBoundingClientRect();
      const targetRect = items[keyIndex].getBoundingClientRect();
      setKeyCenterX(targetRect.left - viewRect.left + targetRect.width / 2);
    } else if (keyNode === null) {
      setKeyCenterX(null);
    }
  }, [keyNode, keyIndex]);

  useLayoutEffect(() => {
    measureLayout();
  }, [measureLayout, slotNodes.length, array.length, currentStep]);

  useEffect(() => {
    window.addEventListener("resize", measureLayout);
    return () => window.removeEventListener("resize", measureLayout);
  }, [measureLayout]);

  // Live counters computed up to the current step.
  const stats = useMemo(() => {
    let comparisons = 0;
    let shifts = 0;
    for (let idx = 0; idx <= currentStep && idx < steps.length; idx++) {
      const msg = steps[idx].message;
      if (msg.startsWith("Compare ")) comparisons += 1;
      if (msg.startsWith("Yes, ")) shifts += 1;
    }
    return { comparisons, shifts };
  }, [steps, currentStep]);

  const itemCount = step ? slotNodes.length : array.length;

  // Determine how many items belong to the sorted section on the left.
  const sortedBoundaryCount = useMemo(() => {
    if (!step) return 0;
    if (passIndex !== undefined) return passIndex + 1;
    let count = 0;
    for (const node of slotNodes) {
      if (node.status === "sorted") count += 1;
      else break;
    }
    return count;
  }, [step, slotNodes, passIndex]);

  // Detect shift and drop animations by comparing the current step to the previous step.
  const isShiftedCell = (index: number, selected: boolean) => {
    if (!selected || !prevSlotNodes || keyNode === null || index === 0) {
      return false;
    }
    const prevLeft = prevSlotNodes[index - 1]?.cells[0] ?? null;
    const currLeft = slotNodes[index - 1]?.cells[0] ?? null;
    return prevLeft !== null && currLeft === null;
  };

  const isInsertedCell = (selected: boolean) => {
    return selected && prevKeyNode !== null && keyNode === null;
  };

  const keyDisplay =
    keyValue !== null
      ? keyValue
      : keyIndex !== undefined
      ? slotNodes[keyIndex]?.cells[0]?.value ?? "—"
      : "—";

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Algorithm · Sorting</span>
          <h1 className="vz-title">Insertion sort</h1>
          <p className="vz-sub">
            Build a sorted section on the left by lifting each value and sliding
            it into place, like sorting cards in your hand.
          </p>
        </div>

        <div className="control-group">
          <span className="side-label">Array</span>
          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={() => applyNewArray(generateRandomArray(MAX_ARRAY_SIZE))}
            disabled={isLoading || isAutoMode}
          >
            New random array
          </button>
          <form className="field" onSubmit={handleApplyCustom}>
            <label className="side-label" htmlFor="insertion-custom">
              Custom array
            </label>
            <div className="inline-row">
              <input
                id="insertion-custom"
                type="text"
                className={`input ${inputError ? "invalid" : ""}`}
                placeholder="e.g. 8, 3, 5, 1, 4"
                value={customInput}
                onChange={(e) => {
                  setCustomInput(e.target.value);
                  if (inputError) setInputError("");
                }}
                disabled={isLoading || isAutoMode}
              />
              <button
                type="submit"
                className="btn btn-outline btn-sm"
                disabled={isLoading || isAutoMode}
              >
                Apply
              </button>
            </div>
            {inputError && <p className="field-error">{inputError}</p>}
          </form>
        </div>

        <hr className="side-divider" />

        <div className="control-group">
          <span className="side-label">Playback</span>
          <button
            type="button"
            className={`btn btn-block ${
              isAutoMode ? "btn-auto-on" : "btn-primary"
            }`}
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
            <div className="is-stage-inner">
              <div className="is-board" ref={viewRef}>
                {/* Dedicated lane where the lifted Key card hovers above the empty slot */}
                <div className="is-key-lane" aria-live="polite">
                  {keyNode !== null &&
                    keyValue !== null &&
                    keyCenterX !== null && (
                      <div
                        className="is-key-mover"
                        style={{
                          transform: `translateX(${keyCenterX}px) translateX(-50%)`,
                        }}
                      >
                        <div
                          className={`is-key-card ${
                            isJustLifted ? "is-key-lift" : ""
                          }`}
                        >
                          <span className="is-key-label">Key</span>
                          <span className="is-key-value">{keyValue}</span>
                        </div>
                        <span className="is-key-guide" aria-hidden="true" />
                      </div>
                    )}
                </div>

                <div className="array-view is-array-view">
                  {Array.from({ length: itemCount }, (_, index) => {
                    const node = step ? slotNodes[index] : undefined;
                    const cell = step ? node?.cells[0] ?? null : null;
                    const displayValue = step ? cell?.value : array[index];
                    const isHole = step !== undefined && cell === null;
                    const isSelected = Boolean(cell?.selected);
                    const shifted = isShiftedCell(index, isSelected);
                    const inserted = isInsertedCell(isSelected);

                    const cls = isHole
                      ? "is-hole"
                      : cell?.highlight
                      ? "st-active"
                      : inserted
                      ? "st-sorted"
                      : isSelected
                      ? "st-picked"
                      : node
                      ? statusClass[node.status]
                      : "st-normal";

                    const inSortedZone = index < sortedBoundaryCount;
                    const isBoundaryEnd =
                      sortedBoundaryCount > 0 &&
                      sortedBoundaryCount < itemCount &&
                      index === sortedBoundaryCount - 1;

                    const itemPointers = pointers.filter(
                      (p) => p.index === index
                    );

                    return (
                      <div
                        key={index}
                        className={`array-item is-item ${
                          isBoundaryEnd ? "is-boundary-end" : ""
                        }`}
                      >
                        <div className="is-bar-area">
                          {isHole ? (
                            <div
                              className="is-hole-box"
                              aria-label={`Empty slot at index ${index}`}
                            >
                              <span>slot</span>
                            </div>
                          ) : (
                            <div
                              key={`${index}-${currentStep}`}
                              className={`cell is-bar ${cls} ${
                                shifted ? "is-shift" : ""
                              } ${inserted ? "is-drop" : ""}`}
                              style={
                                {
                                  height: barHeight(displayValue ?? 0),
                                  "--is-pitch": `${pitch}px`,
                                } as React.CSSProperties
                              }
                            >
                              {displayValue}
                            </div>
                          )}
                        </div>
                        <div
                          className={`is-zone-bar ${
                            inSortedZone ? "sorted" : "unsorted"
                          }`}
                          aria-hidden="true"
                        />
                        <div className="array-index">{index}</div>
                        <div className="array-pointers is-pointers">
                          {itemPointers.map((pointer) => (
                            <motion.span
                              key={pointer.label}
                              className={`pointer ${
                                POINTER_CLASS[pointer.label] ?? "pointer-qi"
                              }`}
                              initial={{ y: -8, opacity: 0 }}
                              animate={{ y: 0, opacity: 1 }}
                              transition={{ duration: 0.24, ease: "easeOut" }}
                            >
                              {pointer.label}
                            </motion.span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="legend">
                <span className="legend-item">
                  <span className="legend-dot dot-normal" /> Unsorted
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-active" /> Key / comparing
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-picked" /> Shifted
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-sorted" /> Sorted
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-hole" /> Open slot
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
                  Pass <b>{passIndex ?? "—"}</b>
                </span>
                <span className="chip">
                  Key <b>{keyDisplay}</b>
                </span>
                <span className="chip">
                  j <b>{jIndex ?? "—"}</b>
                </span>
                <span className="chip">
                  Sorted{" "}
                  <b>
                    {sortedBoundaryCount}/{itemCount}
                  </b>
                </span>
                <span className="chip">
                  Comparisons <b>{stats.comparisons}</b>
                </span>
                <span className="chip">
                  Shifts <b>{stats.shifts}</b>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/insertion sort/insertion_sort.py"}
          explanationFileName={"utils/insertion sort/insertion_sort.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
};

export default InsertionSortVisualizer;
