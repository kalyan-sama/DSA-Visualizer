import React, { useCallback, useEffect, useRef, useState } from "react";
import Popup from "./popup";
import { ApiStep, fetchSteps } from "../api/steps";
import StepMessage from "./StepMessage";

type QueueOperation =
  | { type: "enqueue"; value: string }
  | { type: "dequeue" }
  | { type: "clear" };

type QueueAnim = {
  kind: "enqueue" | "dequeue" | "clear";
  value: string;
  prev: string[];
  message: string;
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
  const [anim, setAnim] = useState<QueueAnim | null>(null);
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
  // The backend draws the queue from front to rear (x increases).
  const queue = step
    ? [...step.nodes]
        .sort((a, b) => a.x - b.x)
        .map(nodeText)
    : [];

  // One entry per item, from front to rear. During an operation the previous
  // items are shown with an animation class for the cell that moves.
  const view: { key: string; value: string; cls: string; delay?: number }[] = anim
    ? anim.kind === "enqueue"
      ? [
          ...anim.prev.map((value, i) => ({
            key: `anim-enqueue-${i}-${value}`,
            value,
            cls: "st-normal",
          })),
          { key: "anim-new", value: anim.value, cls: "st-sorted queue-enter" },
        ]
      : anim.kind === "clear"
      ? anim.prev.map((value, i) => ({
          key: `anim-clear-${i}-${value}`,
          value,
          cls: "st-danger queue-clear",
          delay: i * 70,
        }))
      : anim.prev.map((value, i) => ({
          key: `anim-dequeue-${i}-${value}`,
          value,
          cls: i === 0 ? "st-danger queue-exit" : "st-normal",
        }))
    : step
    ? [...step.nodes]
        .sort((a, b) => a.x - b.x)
        .map((node) => ({ key: node.id, value: nodeText(node), cls: "st-normal" }))
    : [];

  const displayItems = view.map((item) => item.value);

  const startAnim = (next: QueueAnim) => {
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
      operation: QueueOperation | null
    ): Promise<ApiStep[] | null> => {
      setError("");
      try {
        const newSteps = await fetchSteps("queue", {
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

  const enqueue = async (element: string) => {
    if (!element) {
      setInputError("Enter element to enqueue");
      return;
    }
    const prev = queue;
    const newSteps = await loadSteps(prev, { type: "enqueue", value: element });
    if (newSteps) {
      setInputValue("");
      setInputError("");
      startAnim({
        kind: "enqueue",
        value: element,
        prev,
        message:
          newSteps[newSteps.length - 2]?.message ??
          `Enqueuing ${element} at the rear`,
      });
    }
  };

  const dequeue = async () => {
    if (queue.length === 0) {
      setError("Queue is empty!!");
      return;
    }
    const prev = queue;
    const frontItem = prev[0];
    const newSteps = await loadSteps(prev, { type: "dequeue" });
    if (newSteps) {
      startAnim({
        kind: "dequeue",
        value: frontItem,
        prev,
        message:
          newSteps[newSteps.length - 2]?.message ??
          `Dequeuing ${frontItem} from the front`,
      });
    }
  };

  const clearQueue = async () => {
    const prev = queue;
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
          `Clearing all ${prev.length} items from the queue.`,
      });
    }
  };

  const front = displayItems[0];
  const rear = displayItems[displayItems.length - 1];

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Data Structure</span>
          <h1 className="vz-title">Queue</h1>
          <p className="vz-sub">
            First in, first out. Enqueue adds at the rear. Dequeue removes at
            the front.
          </p>
        </div>

        <div className="control-group">
          <label className="side-label" htmlFor="queue-input">
            Enqueue value
          </label>
          <input
            id="queue-input"
            type="text"
            className={`input ${inputError ? "invalid" : ""}`}
            placeholder="Enter a value to enqueue..."
            maxLength={5}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void enqueue(inputValue)}
          />
          {inputError && <p className="field-error">{inputError}</p>}
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void enqueue(inputValue)}
          >
            Enqueue
          </button>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void dequeue()}
            >
              Dequeue
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void clearQueue()}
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

        <div className="metric-row cols-3">
          <div className="metric">
            <div className="metric-label">Front</div>
            <div className={`metric-value ${front ? "" : "empty"}`}>
              {front ?? "Empty"}
            </div>
          </div>
          <div className="metric">
            <div className="metric-label">Rear</div>
            <div className={`metric-value ${rear ? "" : "empty"}`}>
              {rear ?? "Empty"}
            </div>
          </div>
          <div className="metric">
            <div className="metric-label">Length</div>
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
              <div className="queue-view">
                <span className="queue-hint">ENQUEUE →</span>
                <div className="queue-track">
                  {view.map((item, i, all) => (
                    <div className="queue-item" key={item.key}>
                      <div
                        className={`cell queue-cell ${item.cls}`}
                        style={
                          item.delay
                            ? { animationDelay: `${item.delay}ms` }
                            : undefined
                        }
                      >
                        {item.value}
                      </div>
                      <div className="queue-tag">
                        {i === 0 && all.length === 1
                          ? "Front / Rear"
                          : i === 0
                          ? "Front"
                          : i === all.length - 1
                          ? "Rear"
                          : ""}
                      </div>
                    </div>
                  ))}
                </div>
                <span className="queue-hint">→ DEQUEUE</span>
              </div>
            ) : (
              <div className="empty-state">
                Queue is empty. Enqueue a value to begin.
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
                      : "No step yet. Enqueue a value to start."
                  }
                />
              </p>
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/queue/queue.py"}
          explanationFileName={"utils/queue/queue.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
};

export default QueueVisualizer;
