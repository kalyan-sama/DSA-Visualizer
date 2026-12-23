import React, { useEffect, useState } from "react";
import "./App.css";
import QueueVisualizer from "./components/QueueVisualizer";
import StackVisualizer from "./components/stackVisualizer";
import LinkedListVisualizer from "./components/LinkedListVisualizer";
import MergeSortVisualizer from "./components/mergeSortVisualizer";
import QuickSortVisualizer from "./components/quickSortVisualizer";
import InsertionSortVisualizer from "./components/insertionSortVisualizer";
import BinarySearchVisualizer from "./components/binarySearchVisualizer";
import BST from "./components/BST";
import LinearSearchVisualizer from "./components/LinearSearchVisualizer";
import Dijkstra from "./components/Dijkstra";

interface VisualizerMeta {
  name: string;
  short: string;
  category: "Data Structures" | "Algorithms";
  description: string;
  meta: string;
  component: React.ComponentType;
}

const VISUALIZERS = {
  stack: {
    name: "Stack",
    short: "LIFO, push and pop",
    category: "Data Structures",
    description:
      "Push and pop values. Watch the top of the stack change after every operation.",
    meta: "LIFO · O(1) push and pop",
    component: StackVisualizer,
  },
  queue: {
    name: "Queue",
    short: "FIFO, front and rear",
    category: "Data Structures",
    description:
      "Enqueue and dequeue values. Follow the front and rear pointers as they move.",
    meta: "FIFO · O(1) enqueue and dequeue",
    component: QueueVisualizer,
  },
  linkedList: {
    name: "Linked List",
    short: "Nodes joined by pointers",
    category: "Data Structures",
    description:
      "Insert and delete nodes at the head, tail or an index. See each pointer change.",
    meta: "Pointer nodes · index based edits",
    component: LinkedListVisualizer,
  },
  mergeSort: {
    name: "Merge Sort",
    short: "Divide and conquer sorting",
    category: "Algorithms",
    description:
      "Split, merge and sort an array one step at a time on a visual tree of subarrays.",
    meta: "O(n log n) · divide and conquer",
    component: MergeSortVisualizer,
  },
  quickSort: {
    name: "Quick Sort",
    short: "Pivot, partition, repeat",
    category: "Algorithms",
    description:
      "Pick a pivot, move smaller values to its left, and sort each side one step at a time.",
    meta: "O(n log n) average · in-place",
    component: QuickSortVisualizer,
  },
  insertionSort: {
    name: "Insertion Sort",
    short: "Lift, shift, and insert",
    category: "Algorithms",
    description:
      "Build a sorted section on the left by lifting each value, shifting larger ones right, and inserting it in place.",
    meta: "O(n²) worst · O(n) best · stable",
    component: InsertionSortVisualizer,
  },
  linearSearch: {
    name: "Linear Search",
    short: "Scan from left to right",
    category: "Algorithms",
    description:
      "Check each element in order until the key is found or the array ends.",
    meta: "O(n) · works on any array",
    component: LinearSearchVisualizer,
  },
  binarySearch: {
    name: "Binary Search",
    short: "Halve a sorted range",
    category: "Algorithms",
    description:
      "Watch the low, mid and high pointers narrow a sorted array to the key.",
    meta: "O(log n) · sorted arrays",
    component: BinarySearchVisualizer,
  },
  bst: {
    name: "Binary Search Tree",
    short: "Ordered binary tree",
    category: "Algorithms",
    description:
      "Insert, search and delete keys. See the tree grow and reshape at each step.",
    meta: "O(log n) average · ordered tree",
    component: BST,
  },
  dijkstra: {
    name: "Dijkstra's Algorithm",
    short: "Shortest path on a graph",
    category: "Algorithms",
    description:
      "Build a weighted graph and find shortest paths from a start node with animated flow.",
    meta: "O((V + E) log V) · weighted graph",
    component: Dijkstra,
  },
} satisfies Record<string, VisualizerMeta>;

type VisualizerKey = keyof typeof VISUALIZERS;

const GROUPS: { label: string; description: string; items: VisualizerKey[] }[] =
  [
    {
      label: "Data Structures",
      description: "Linear structures you can add to and remove from.",
      items: ["stack", "queue", "linkedList"],
    },
    {
      label: "Algorithms",
      description: "Sorting, searching and graph algorithms in motion.",
      items: ["mergeSort", "quickSort", "insertionSort", "linearSearch", "binarySearch", "bst", "dijkstra"],
    },
  ];

const ArrowIcon: React.FC = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const BoltIcon: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />
  </svg>
);

const CloseIcon: React.FC = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

const App: React.FC = () => {
  const [current, setCurrent] = useState<VisualizerKey | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const openVisualizer = (key: VisualizerKey | null) => {
    setCurrent(key);
    setMenuOpen(false);
  };

  const ActiveVisualizer = current ? VISUALIZERS[current].component : null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className={`burger ${menuOpen ? "open" : ""}`}
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close visualizer menu" : "Open visualizer menu"}
            aria-expanded={menuOpen}
            aria-controls="visualizer-drawer"
          >
            <span />
            <span />
            <span />
          </button>

          <button
            type="button"
            className="brand"
            onClick={() => openVisualizer(null)}
          >
            <span className="brand-mark">
              <BoltIcon />
            </span>
            <span className="brand-name">
              DSA<em>viz</em>
            </span>
          </button>

          <div className="topbar-spacer" />

          {current && (
            <span className="topbar-context">
              ~/visualizers/<b>{current}</b>
            </span>
          )}
          <span className="topbar-badge">
            <i />
            Live step engine
          </span>
        </div>
      </header>

      <div
        className={`drawer-backdrop ${menuOpen ? "open" : ""}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />

      <aside
        id="visualizer-drawer"
        className={`drawer ${menuOpen ? "open" : ""}`}
        aria-label="Visualizers"
        aria-hidden={!menuOpen}
      >
        <div className="drawer-head">
          <span className="eyebrow">Visualizers</span>
          <button
            type="button"
            className="drawer-close"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="drawer-scroll">
          <div>
            <div className="drawer-section-label">
              <span>Start</span>
              <span className="count">00</span>
            </div>
            <div className="drawer-list">
              <button
                type="button"
                className={`drawer-item ${current === null ? "active" : ""}`}
                onClick={() => openVisualizer(null)}
              >
                <span className="drawer-item-index">00</span>
                <span className="drawer-item-text">
                  <span className="drawer-item-name">Overview</span>
                  <span className="drawer-item-sub">All visualizers</span>
                </span>
                <span className="drawer-item-arrow">
                  <ArrowIcon />
                </span>
              </button>
            </div>
          </div>

          {GROUPS.map((group) => (
            <div key={group.label}>
              <div className="drawer-section-label">
                <span>{group.label}</span>
                <span className="count">
                  {String(group.items.length).padStart(2, "0")}
                </span>
              </div>
              <div className="drawer-list">
                {group.items.map((key, index) => {
                  const item = VISUALIZERS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`drawer-item ${
                        current === key ? "active" : ""
                      }`}
                      onClick={() => openVisualizer(key)}
                    >
                      <span className="drawer-item-index">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="drawer-item-text">
                        <span className="drawer-item-name">{item.name}</span>
                        <span className="drawer-item-sub">{item.short}</span>
                      </span>
                      <span className="drawer-item-arrow">
                        <ArrowIcon />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="drawer-foot">
          <span>
            <b>{Object.keys(VISUALIZERS).length}</b> visualizers
          </span>
          <span>Inter + JetBrains Mono</span>
        </div>
      </aside>

      <main className="main">
        {ActiveVisualizer && current ? (
          <ActiveVisualizer />
        ) : (
          <Home onOpen={openVisualizer} />
        )}
      </main>
    </div>
  );
};

const Home: React.FC<{ onOpen: (key: VisualizerKey) => void }> = ({
  onOpen,
}) => (
  <div className="home">
    <div className="container">
      <section className="hero">
        <span className="eyebrow">Interactive DSA Lab</span>
        <h1 className="hero-title">
          Watch data structures and algorithms{" "}
          <span className="accent">step by step.</span>
        </h1>
        <p className="hero-sub">
          Pick a visualizer, change the data, and move through every step.
          Watch each frame show exactly how every structure and algorithm
          works on the inside.
        </p>
        <div className="hero-tags">
          <span className="hero-tag">
            <span className="dot" />
            {Object.keys(VISUALIZERS).length} visualizers
          </span>
          <span className="hero-tag">
            <span className="dot muted" />
            Step-by-step playback
          </span>
          <span className="hero-tag">
            <span className="dot muted" />
            Clear status colors
          </span>
        </div>
      </section>

      {GROUPS.map((group) => (
        <section className="section" key={group.label}>
          <div className="section-head">
            <div>
              <span className="eyebrow">
                {group.label === "Data Structures" ? "01" : "02"} — {group.label}
              </span>
              <h2 className="section-title">{group.label}</h2>
            </div>
            <p className="section-desc">{group.description}</p>
          </div>
          <div className="card-grid">
            {group.items.map((key, index) => {
              const item = VISUALIZERS[key];
              return (
                <button
                  key={key}
                  type="button"
                  className="viz-card"
                  onClick={() => onOpen(key)}
                >
                  <span className="viz-card-top">
                    <span className="viz-card-index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="viz-card-badge">
                      {item.category === "Data Structures"
                        ? "Data Structure"
                        : "Algorithm"}
                    </span>
                  </span>
                  <h3 className="viz-card-title">{item.name}</h3>
                  <p className="viz-card-desc">{item.description}</p>
                  <span className="viz-card-foot">
                    <span className="viz-card-meta">{item.meta}</span>
                    <span className="viz-card-cta">
                      Open <ArrowIcon />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <footer className="home-foot">
        <span>
          Open the menu <b>☰</b> at any time to switch visualizers.
        </span>
        <span>Press Esc to close the menu</span>
      </footer>
    </div>
  </div>
);

export default App;
