import React, { useCallback, useEffect, useRef, useState } from "react";
import Popup from "./popup";
import { ApiStep, fetchSteps } from "../api/steps";
import StepMessage from "./StepMessage";

type StackOperation =
  | { type: "push"; value: string }
  | { type: "pop" }
  | { type: "clear" };

type StackAnim = {
  kind: "push" | "pop" | "clear";
  value: string;
  prev: string[];
  message: string;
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
  const [anim, setAnim] = useState<StackAnim | null>(null);
  const animTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (animTimer.current !== null) window.clearTimeout(animTimer.current);
    };
  }, []);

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

  // One row per item, from top to bottom. During an operation the previous
  // items are shown with an animation class for the block that moves.
  const view: { key: string; value: string; cls: string; delay?: number }[] = anim
    ? (() => {
        const prevTopFirst = [...anim.prev].reverse();
        if (anim.kind === "push") {
          return [
            { key: "anim-new", value: anim.value, cls: "st-sorted stack-enter" },
            ...prevTopFirst.map((value, i) => ({
              key: `anim-push-${i}-${value}`,
              value,
              cls: "st-normal",
            })),
          ];
        }
        if (anim.kind === "clear") {
          return prevTopFirst.map((value, i) => ({
            key: `anim-clear-${i}-${value}`,
            value,
            cls: "st-danger stack-clear",
            delay: i * 70,
          }));
        }
        return prevTopFirst.map((value, i) => ({
          key: `anim-pop-${i}-${value}`,
          value,
          cls: i === 0 ? "st-danger stack-exit" : "st-normal",
        }));
      })()
    : step
    ? [...step.nodes]
        .sort((a, b) => a.y - b.y)
        .map((node) => ({ key: node.id, value: nodeText(node), cls: "st-normal" }))
    : [];

  const displayItems = view.map((item) => item.value);

  const startAnim = (next: StackAnim) => {
    if (animTimer.current !== null) window.clearTimeout(animTimer.current);
    setAnim(next);
    const duration =
      next.kind === "clear" ? 750 + Math.min(next.prev.length, 8) * 70 : 900;
    animTimer.current = window.setTimeout(() => {
      setAnim(null);
      animTimer.current = null;
    }, duration);
  };

  const stopAnim = () => {
    if (animTimer.current !== null) {
      window.clearTimeout(animTimer.current);
      animTimer.current = null;
    }
    setAnim(null);
  };

  const loadSteps = useCallback(
    async (
      currentItems: string[],
      operation: StackOperation | null
    ): Promise<ApiStep[] | null> => {
      setError("");
      try {
        const newSteps = await fetchSteps("stack", {
          items: currentItems,
          operation,
        });
        setSteps(newSteps);
        return newSteps;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load steps. Check your connection and try again."
        );
        return null;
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
    const prev = items;
    const newSteps = await loadSteps(prev, { type: "push", value: element });
    if (newSteps) {
      setInputValue("");
      setInputError("");
      startAnim({
        kind: "push",
        value: element,
        prev,
        message:
          newSteps[newSteps.length - 2]?.message ??
          `Pushing ${element} to the top`,
      });
    }
  };

  const popFromStack = async () => {
    if (items.length === 0) {
      setError("Cannot pop from an empty stack");
      return;
    }
    const prev = items;
    const top = prev[prev.length - 1];
    const newSteps = await loadSteps(prev, { type: "pop" });
    if (newSteps) {
      startAnim({
        kind: "pop",
        value: top,
        prev,
        message:
          newSteps[newSteps.length - 2]?.message ??
          `Popping ${top} from the top`,
      });
    }
  };

  const clearStack = async () => {
    const prev = items;
    if (prev.length === 0) {
      stopAnim();
      await loadSteps(prev, { type: "clear" });
      return;
    }
    stopAnim();
    const newSteps = await loadSteps(prev, { type: "clear" });
    if (newSteps) {
      startAnim({
        kind: "clear",
        value: "",
        prev,
        message:
          newSteps[newSteps.length - 2]?.message ??
          `Clearing all ${prev.length} items from the stack.`,
      });
    }
  };

  const topElement = displayItems[0];

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Data Structure</span>
          <h1 className="vz-title">Stack</h1>
          <p className="vz-sub">
            Last in, first out. Push adds to the top. Pop removes the top.
          </p>
        </div>

        <div className="control-group">
          <label className="side-label" htmlFor="stack-input">
            Push value
          </label>
          <input
            id="stack-input"
            type="text"
            className={`input ${inputError ? "invalid" : ""}`}
            placeholder="Enter a value to push..."
            maxLength={10}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void pushToStack(inputValue)}
          />
          {inputError && <p className="field-error">{inputError}</p>}
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void pushToStack(inputValue)}
          >
            Push
          </button>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void popFromStack()}
            >
              Pop
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void clearStack()}
            >
              Clear
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => setIsPopupOpen(true)}
          >
            Explanation &amp; code
          </button>
        </div>

        <hr className="side-divider" />

        <div className="metric-row">
          <div className="metric">
            <div className="metric-label">Top</div>
            <div className={`metric-value ${topElement ? "" : "empty"}`}>
              {topElement ?? "Stack is empty"}
            </div>
          </div>
          <div className="metric">
            <div className="metric-label">Size</div>
            <div className="metric-value">{displayItems.length}</div>
          </div>
        </div>

        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
      </aside>

      <section className="vz-stage plain">
        <div className="stage-wrap">
          <div className="stage-center">
            {view.length > 0 ? (
              <div className="stack-view">
                {view.map((item, index) => (
                  <div className="stack-row" key={item.key}>
                    <div
                      className={`cell stack-item ${item.cls}`}
                      style={
                        item.delay
                          ? { animationDelay: `${item.delay}ms` }
                          : undefined
                      }
                    >
                      {item.value}
                    </div>
                    {index === 0 && (
                      <span className="stack-top-tag">← TOP</span>
                    )}
                  </div>
                ))}
                <div className="stack-base" />
              </div>
            ) : (
              <div className="empty-state">
                Stack is empty. Push a value to begin.
              </div>
            )}
          </div>

          <div className="stage-footer">
            <div className="step-panel">
              <div className="step-panel-head">
                <span className="step-panel-title">Current step</span>
                <span className="step-count">
                  {displayItems.length > 0
                    ? `${displayItems.length} item${displayItems.length === 1 ? "" : "s"}`
                    : "Idle"}
                </span>
              </div>
              <p className="step-msg">
                <StepMessage
                  text={
                    anim
                      ? anim.message
                      : step && displayItems.length > 0
                      ? step.message
                      : "No step yet. Push a value to start."
                  }
                />
              </p>
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/stack/stack.py"}
          explanationFileName={"utils/stack/stack.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
};

export default StackVisualizer;
