import React, { useCallback, useEffect, useRef, useState } from "react";
import Popup from "./popup";
import { ApiStep, fetchSteps } from "../api/steps";
import { statusClass } from "../status";
import StepMessage from "./StepMessage";

type ListOperation =
  | { type: "insertHead"; value: string }
  | { type: "insertTail"; value: string }
  | { type: "insertAt"; value: string; index: number }
  | { type: "deleteHead" }
  | { type: "deleteTail" }
  | { type: "deleteAt"; index: number };

type LlAnim = {
  kind: "head" | "tail" | "at" | "deleteHead" | "deleteTail" | "deleteAt";
  value: string;
  prev: string[];
  index: number;
  phase: "break" | "connect" | "mark" | "remove";
  message: string;
};

type LlView = {
  entries: { key: string; value: string; cls: string }[];
  arrows: string[];
};

function nodeText(node: ApiStep["nodes"][number]): string {
  const cell = node.cells[0];
  if (!cell) return "";
  return cell.label ?? String(cell.value);
}

const LinkedListVisualizer: React.FC = () => {
  const [steps, setSteps] = useState<ApiStep[]>([]);
  const [inputValue, setInputValue] = useState<string>("");
  const [indexInput, setIndexInput] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [anim, setAnim] = useState<LlAnim | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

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

  const clearTimers = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };

  const startAnim = (next: LlAnim) => {
    clearTimers();
    setAnim(next);
    timers.current.push(window.setTimeout(() => setAnim(null), 1150));
  };

  const startInsertAtAnim = (
    prev: string[],
    value: string,
    at: number,
    breakMessage: string,
    connectMessage: string
  ) => {
    clearTimers();
    const base = { kind: "at" as const, value, prev, index: at };
    setAnim({ ...base, phase: "break", message: breakMessage });
    timers.current.push(
      window.setTimeout(() => {
        setAnim({ ...base, phase: "connect", message: connectMessage });
      }, 480)
    );
    timers.current.push(window.setTimeout(() => setAnim(null), 1150));
  };

  const startDeleteAnim = (
    prev: string[],
    at: number,
    kind: "deleteHead" | "deleteTail" | "deleteAt",
    markMessage: string,
    removeMessage: string
  ) => {
    clearTimers();
    const base = { kind, value: prev[at] ?? "", prev, index: at };
    setAnim({ ...base, phase: "mark", message: markMessage });
    timers.current.push(
      window.setTimeout(() => {
        setAnim({ ...base, phase: "remove", message: removeMessage });
      }, 360)
    );
    timers.current.push(window.setTimeout(() => setAnim(null), 1150));
  };

  const loadSteps = useCallback(
    async (
      currentItems: string[],
      operation: ListOperation | null
    ): Promise<ApiStep[] | null> => {
      setErrorMessage(null);
      // No operation on an empty list: keep the empty view without an API call.
      if (operation === null && currentItems.length === 0) {
        setSteps([]);
        return [];
      }
      try {
        const newSteps = await fetchSteps("linked-list", {
          items: currentItems,
          operation,
        });
        setSteps(newSteps);
        return newSteps;
      } catch (err) {
        setErrorMessage(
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

  const handleInsert = async () => {
    if (!inputValue) {
      setErrorMessage("Enter a value to add.");
      return;
    }
    const prev = list;
    const value = inputValue;
    const newSteps = await loadSteps(prev, { type: "insertTail", value });
    if (newSteps) {
      setInputValue("");
      startAnim({
        kind: "tail",
        value,
        prev,
        index: prev.length,
        phase: "connect",
        message:
          newSteps[newSteps.length - 2]?.message ??
          `Inserting "${value}" at the end of the list.`,
      });
    }
  };

  const handleInsertHead = async () => {
    if (!inputValue) {
      setErrorMessage("Enter a value to add.");
      return;
    }
    const prev = list;
    const value = inputValue;
    const newSteps = await loadSteps(prev, { type: "insertHead", value });
    if (newSteps) {
      setInputValue("");
      startAnim({
        kind: "head",
        value,
        prev,
        index: 0,
        phase: "connect",
        message:
          newSteps[newSteps.length - 2]?.message ??
          `Inserting "${value}" at the head of the list.`,
      });
    }
  };

  const parseIndex = (): number | null => {
    const raw = indexInput.trim();
    if (raw === "") return null;
    const parsed = Number(raw);
    if (!Number.isInteger(parsed)) return null;
    return parsed;
  };

  const handleInsertAtIndex = async () => {
    if (!inputValue) {
      setErrorMessage("Enter a value to add.");
      return;
    }
    const targetIndex = parseIndex();
    if (
      targetIndex === null ||
      targetIndex < 0 ||
      targetIndex > list.length
    ) {
      setErrorMessage(`Enter an index from 0 to ${list.length}.`);
      return;
    }
    const prev = list;
    const value = inputValue;
    const newSteps = await loadSteps(prev, {
      type: "insertAt",
      value,
      index: targetIndex,
    });
    if (newSteps) {
      setIndexInput("");
      setInputValue("");
      const connectMessage =
        newSteps[newSteps.length - 2]?.message ??
        `Inserting "${value}" at index ${targetIndex}.`;
      if (targetIndex > 0 && targetIndex < prev.length) {
        startInsertAtAnim(
          prev,
          value,
          targetIndex,
          `Breaking the link after index ${targetIndex - 1}.`,
          connectMessage
        );
      } else {
        startAnim({
          kind: targetIndex === 0 ? "head" : "tail",
          value,
          prev,
          index: targetIndex,
          phase: "connect",
          message: connectMessage,
        });
      }
    }
  };

  const runDelete = async (
    operation: ListOperation,
    at: number,
    kind: "deleteHead" | "deleteTail" | "deleteAt"
  ) => {
    const prev = list;
    const newSteps = await loadSteps(prev, operation);
    if (!newSteps) return;
    const markMessage =
      newSteps[newSteps.length - 2]?.message ??
      `Deleting "${prev[at] ?? ""}" from the list.`;
    const removeMessage =
      newSteps[newSteps.length - 1]?.message ?? "Node removed.";
    startDeleteAnim(prev, at, kind, markMessage, removeMessage);
  };

  const handleDeleteHead = async () => {
    if (list.length === 0) {
      setErrorMessage("The list is empty. Add a node first.");
      return;
    }
    await runDelete({ type: "deleteHead" }, 0, "deleteHead");
  };

  const handleDeleteTail = async () => {
    if (list.length === 0) {
      setErrorMessage("The list is empty. Add a node first.");
      return;
    }
    await runDelete({ type: "deleteTail" }, list.length - 1, "deleteTail");
  };

  const handleDeleteAtIndex = async () => {
    if (list.length === 0) {
      setErrorMessage("The list is empty. Add a node first.");
      return;
    }
    const targetIndex = parseIndex();
    if (
      targetIndex === null ||
      targetIndex < 0 ||
      targetIndex >= list.length
    ) {
      setErrorMessage(`Enter an index from 0 to ${list.length - 1}.`);
      return;
    }
    setIndexInput("");
    await runDelete(
      { type: "deleteAt", index: targetIndex },
      targetIndex,
      "deleteAt"
    );
  };

  const normalView = (): LlView => {
    const nodes = step ? [...step.nodes].sort((a, b) => a.x - b.x) : [];
    return {
      entries: nodes.map((node) => ({
        key: node.id,
        value: nodeText(node),
        cls: statusClass[node.status],
      })),
      arrows: nodes.slice(1).map(() => ""),
    };
  };

  const buildView = (): LlView => {
    if (!anim) return normalView();

    const prevEntries = (prefix: string) =>
      anim.prev.map((value, i) => ({
        key: `${prefix}-${i}-${value}`,
        value,
        cls: "st-normal",
      }));
    const newEntry = (cls: string) => ({
      key: "anim-new",
      value: anim.value,
      cls: `st-sorted ${cls}`,
    });

    if (
      anim.kind === "deleteHead" ||
      anim.kind === "deleteTail" ||
      anim.kind === "deleteAt"
    ) {
      const target = anim.index;
      const entries = anim.prev.map((value, i) => ({
        key:
          i === target
            ? `anim-del-${i}-${value}`
            : `prev-${i}-${value}`,
        value,
        cls:
          i === target
            ? `st-danger ${
                anim.phase === "mark" ? "ll-delete-mark" : "ll-delete-out"
              }`
            : "st-normal",
      }));
      const arrows = anim.prev.slice(1).map((_, i) => {
        const touchesTarget = i === target || i === target - 1;
        return anim.phase === "remove" && touchesTarget ? "anim-break" : "";
      });
      return { entries, arrows };
    }

    if (anim.kind === "head") {
      const entries = [newEntry("ll-enter-left"), ...prevEntries("prev")];
      return {
        entries,
        arrows: entries.slice(1).map((_, i) => (i === 0 ? "anim-connect" : "")),
      };
    }

    if (anim.kind === "tail") {
      const entries = [...prevEntries("prev"), newEntry("ll-enter-right")];
      return {
        entries,
        arrows: entries
          .slice(1)
          .map((_, i) => (i === entries.length - 2 ? "anim-connect" : "")),
      };
    }

    // Insert at an index: first break the old link, then connect the new node.
    if (anim.phase === "break") {
      const entries = prevEntries("prev");
      return {
        entries,
        arrows: entries
          .slice(1)
          .map((_, i) => (i === anim.index - 1 ? "anim-break" : "")),
      };
    }

    const prevBefore = prevEntries("prev").slice(0, anim.index);
    const prevAfter = prevEntries("prev").slice(anim.index);
    const entries = [...prevBefore, newEntry("ll-enter"), ...prevAfter];
    return {
      entries,
      arrows: entries.slice(1).map((_, i) => {
        const touchesNew = i === anim.index - 1 || i === anim.index;
        return touchesNew ? "anim-connect" : "";
      }),
    };
  };

  const view = buildView();
  const displayList = view.entries.map((entry) => entry.value);

  return (
    <div className="vz-shell">
      <aside className="vz-side">
        <div className="vz-side-head">
          <span className="eyebrow">Data Structure</span>
          <h1 className="vz-title">Linked list</h1>
          <p className="vz-sub">
            A chain of nodes. Each node holds a value and a pointer to the
            next node.
          </p>
        </div>

        <div className="control-group">
          <label className="side-label" htmlFor="ll-input">
            Value
          </label>
          <input
            id="ll-input"
            type="text"
            className="input"
            placeholder="Enter a value..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleInsert()}
          />
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void handleInsertHead()}
            >
              Add to start
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleInsert()}
            >
              Add to end
            </button>
          </div>
        </div>

        <div className="control-group">
          <label className="side-label" htmlFor="ll-index">
            Index (0 is the head)
          </label>
          <input
            id="ll-index"
            type="number"
            min={0}
            className="input"
            placeholder="Enter an index..."
            value={indexInput}
            onChange={(e) => setIndexInput(e.target.value)}
          />
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void handleInsertAtIndex()}
            >
              Insert at index
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleDeleteAtIndex()}
            >
              Delete at index
            </button>
          </div>
          <p className="side-hint">
            Use the value and index fields above to insert at an index. Delete
            at index uses the index only.
          </p>
        </div>

        <div className="control-group">
          <span className="side-label">Remove ends</span>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleDeleteHead()}
            >
              Delete head
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleDeleteTail()}
            >
              Delete tail
            </button>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-block"
          onClick={() => setIsPopupOpen(true)}
        >
          Explanation &amp; code
        </button>

        {errorMessage && (
          <div className="alert" role="alert">
            {errorMessage}
          </div>
        )}
      </aside>

      <section className="vz-stage plain">
        <div className="stage-wrap">
          <div className="stage-center">
            {view.entries.length > 0 ? (
              <div className="ll-view">
                <span className="ll-chip">HEAD →</span>
                {view.entries.map((entry, i) => (
                  <React.Fragment key={entry.key}>
                    <div className="ll-item">
                      <div className={`ll-node ${entry.cls}`}>
                        <div className="ll-cell">{entry.value}</div>
                        <div className="ll-cell ll-next">next</div>
                      </div>
                      <div className="ll-index">index {i}</div>
                    </div>
                    {i < view.entries.length - 1 && (
                      <span className={`ll-arrow ${view.arrows[i] ?? ""}`}>
                        →
                      </span>
                    )}
                  </React.Fragment>
                ))}
                <span className="ll-chip null">→ NULL</span>
              </div>
            ) : (
              <div className="empty-state">
                The list is empty. Add a value to begin.
              </div>
            )}
          </div>

          <div className="stage-footer">
            <div className="step-panel">
              <div className="step-panel-head">
                <span className="step-panel-title">Current step</span>
                <span className="step-count">
                  {displayList.length > 0
                    ? `${displayList.length} node${displayList.length === 1 ? "" : "s"}`
                    : "Idle"}
                </span>
              </div>
              <p className="step-msg">
                <StepMessage
                  text={
                    anim
                      ? anim.message
                      : step && displayList.length > 0
                      ? step.message
                      : "No step yet. Add a value to start."
                  }
                />
              </p>
            </div>
          </div>
        </div>
      </section>

      {isPopupOpen && (
        <Popup
          codeFileName={"utils/linked list/linked_list.py"}
          explanationFileName={"utils/linked list/linkedList.html"}
          onClose={() => setIsPopupOpen(false)}
        />
      )}
    </div>
  );
};

export default LinkedListVisualizer;
