import { NodeStatus } from "./api/steps";

// Shared status style classes for every visualizer step cell.
export const statusClass: Record<NodeStatus, string> = {
  normal: "st-normal",
  active: "st-active",
  sorted: "st-sorted",
  danger: "st-danger",
};
