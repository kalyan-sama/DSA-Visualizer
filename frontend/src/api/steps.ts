// Shared types and client for the visualizer step API.
// The shapes match backend/src/model.rs.

export interface Cell {
  value: number;
  label?: string;
  highlight: boolean;
  selected?: boolean;
  consumed?: boolean;
}

export type NodeStatus = "normal" | "sorted" | "active" | "danger";

export interface ApiNode {
  id: string;
  x: number;
  y: number;
  cells: (Cell | null)[];
  status: NodeStatus;
  scale?: number;
}

export interface ApiEdgeFlow {
  from: string;
  to: string;
}

export interface ApiEdge {
  id: string;
  source: string;
  target: string;
  status: NodeStatus;
  weight?: number;
  flow?: ApiEdgeFlow;
}

export interface ApiPointer {
  label: string;
  index: number;
}

export interface ApiStep {
  nodes: ApiNode[];
  edges: ApiEdge[];
  pointers?: ApiPointer[];
  message: string;
}

export interface ApiStepList {
  algorithm: string;
  input: unknown;
  steps: ApiStep[];
}

// Base URL of the backend. Empty in development (the Vite proxy forwards /api).
// Set VITE_API_URL at build time for production, for example the Worker URL.
export const apiBaseUrl = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

/** POST the input to /api/{algorithm} and return the step list. */
export async function fetchSteps(
  algorithm: string,
  input: unknown
): Promise<ApiStep[]> {
  const response = await fetch(`${apiBaseUrl}/api/${algorithm}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      body?.error ?? `Request failed with status ${response.status}`
    );
  }
  const data: ApiStepList = await response.json();
  return data.steps;
}
