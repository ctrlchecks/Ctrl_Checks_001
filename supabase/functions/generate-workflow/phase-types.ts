/**
 * Strict Phase Enum for Workflow Generation
 * 
 * NEVER allow "unknown" as a phase - all phases must be explicitly defined
 */

export type WorkflowPhase =
  | "analyze"
  | "node_selection"
  | "workflow_generation"
  | "node_configuration";

/**
 * Phase-based timeout configuration
 * Updated: Increased to 120s to handle Cloudflare tunnel latency and long inference
 */
export const PHASE_TIMEOUTS: Record<WorkflowPhase, number> = {
  analyze: 120000,              // 120s for analysis (increased from 45s)
  node_selection: 120000,        // 120s for node selection (increased from 20s)
  workflow_generation: 120000,   // 120s for workflow generation (increased from 90s)
  node_configuration: 120000,   // 120s for node configuration (increased from 20s)
} as const;

/**
 * Validate phase is not "unknown"
 */
export function validatePhase(phase: string | undefined): WorkflowPhase {
  if (!phase || phase === "unknown") {
    throw new Error(`Invalid phase: "${phase}". Phase must be one of: analyze, node_selection, workflow_generation, node_configuration`);
  }

  const validPhases: WorkflowPhase[] = ["analyze", "node_selection", "workflow_generation", "node_configuration"];
  if (!validPhases.includes(phase as WorkflowPhase)) {
    throw new Error(`Invalid phase: "${phase}". Must be one of: ${validPhases.join(", ")}`);
  }

  return phase as WorkflowPhase;
}

/**
 * Get timeout for a phase
 */
export function getPhaseTimeout(phase: WorkflowPhase): number {
  return PHASE_TIMEOUTS[phase];
}

/**
 * Resolve phase from request mode or explicit phase
 * 
 * This is a centralized helper to ensure ALL LLM calls have a valid phase.
 * Phase is an internal workflow concept (not a provider concept), so it's
 * always required regardless of whether we're using Ollama (free, local) or
 * cloud providers (API key required).
 * 
 * @param mode - Request mode from user ("analyze", "create", "edit", etc.)
 * @param explicitPhase - Explicit phase override (optional)
 * @returns Valid WorkflowPhase (never "unknown")
 */
export function resolvePhase(mode?: string, explicitPhase?: WorkflowPhase): WorkflowPhase {
  // If explicit phase provided and valid, use it
  if (explicitPhase) {
    return validatePhase(explicitPhase);
  }

  // Map mode to phase
  switch (mode) {
    case "analyze":
      return "analyze";
    case "node_selection":
      return "node_selection";
    case "workflow_generation":
    case "create":
    case "edit":
    case "update":
      return "workflow_generation";
    case "node_configuration":
      return "node_configuration";
    default:
      // Safe default: workflow_generation covers most cases
      return "workflow_generation";
  }
}