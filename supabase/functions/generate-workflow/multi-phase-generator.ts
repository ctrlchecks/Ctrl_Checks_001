/**
 * Multi-Phase Workflow Generator
 * 
 * Split workflow generation into 3 phases:
 * Phase 1: Intent & required nodes (small prompt)
 * Phase 2: Workflow graph generation
 * Phase 3: Node configuration
 * 
 * Each phase has its own token budget and timeout
 */

import { LLMAdapter, LLMMessage } from "./llm-adapter.ts";
import { 
  estimateTokenCount, 
  enforceTokenBudget, 
  getTokenBudgetInfo,
  TOKEN_BUDGET 
} from "./token-budget.ts";
import { getOptimizedNodeReference, extractNodeNamesFromGoal } from "./node-reference-optimized.ts";
import { extractAndSanitizeJSON } from "./json-sanitizer.ts";
import { WorkflowPhase, getPhaseTimeout } from "./phase-types.ts";

export interface Phase1Result {
  intent: string;
  requiredNodes: string[];
  triggerType: string;
  summary: string;
}

export interface Phase2Result {
  nodes: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    sourceHandle?: string;
  }>;
}

export interface Phase3Result {
  nodeConfigs: Record<string, Record<string, any>>;
}

export interface WorkflowGenerationResult {
  workflow: {
    name: string;
    nodes: Array<{
      id: string;
      type: string;
      position: { x: number; y: number };
      config: Record<string, any>;
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
      sourceHandle?: string;
    }>;
  };
  observability: {
    phase1: { tokens: number; timeMs: number };
    phase2: { tokens: number; timeMs: number };
    phase3: { tokens: number; timeMs: number };
    totalTimeMs: number;
  };
}

export class MultiPhaseGenerator {
  private llm: LLMAdapter;
  private model: string;
  private ollamaBaseUrl: string;
  private abortController: AbortController; // Global abort controller for this request

  constructor(
    llm: LLMAdapter,
    model: string,
    ollamaBaseUrl: string,
    abortController?: AbortController // Optional: if not provided, creates new one
  ) {
    this.llm = llm;
    this.model = model;
    this.ollamaBaseUrl = ollamaBaseUrl;
    this.abortController = abortController || new AbortController();
  }
  
  /**
   * Get the abort controller for this generator
   */
  getAbortSignal(): AbortSignal {
    return this.abortController.signal;
  }
  
  /**
   * Abort all future LLM calls (called on first timeout)
   */
  abort(): void {
    this.abortController.abort();
  }

  /**
   * Phase 1: Intent & Required Nodes
   * Small prompt - identifies what nodes are needed
   * Token budget: ~2k tokens
   * Phase: "analyze"
   */
  async phase1_IntentAndNodes(
    userGoal: string,
    userConfig: Record<string, any> = {}
  ): Promise<Phase1Result> {
    const phaseStartTime = Date.now();
    const phase: WorkflowPhase = "analyze";
    const timeoutMs = getPhaseTimeout(phase);
    
    // CHECK ABORT SIGNAL: If already aborted, fail immediately
    if (this.abortController.signal.aborted) {
      const executionTime = Date.now() - phaseStartTime;
      console.error(`[PHASE1] Aborted before start: phase=${phase}, executionTimeMs=${executionTime}, aborted=true`);
      throw new Error(`Request aborted: Previous phase timed out. Phase: ${phase}`);
    }
    
    console.log(`[PHASE1] Analyzing intent and required nodes... phase=${phase}, timeoutMs=${timeoutMs}, aborted=${this.abortController.signal.aborted}`);

    const prompt = `You are a workflow analyst. Analyze the user's goal and identify:
1. The main intent/purpose
2. Required node types (from the node list)
3. Trigger type needed
4. Brief summary

USER GOAL: "${userGoal}"
${Object.keys(userConfig).length > 0 ? `USER CONFIG: ${JSON.stringify(userConfig)}\n` : ''}

AVAILABLE NODES (for reference):
- Triggers: chat_trigger, error_trigger, interval, manual_trigger, schedule, webhook, workflow_trigger, form
- Logic: if_else, switch, loop, wait, error_handler, filter, merge, noop
- Data: javascript, json_parser, text_formatter, set, set_variable, aggregate, sort, limit
- Database: database_read, database_write, supabase, postgresql
- HTTP: http_request, graphql, respond_to_webhook
- Communication: slack_message, slack_webhook, discord_webhook, log_output
- AI: openai_gpt, anthropic_claude, google_gemini, ollama, memory
- Google: google_gmail, google_sheets, google_doc, google_drive, google_calendar

TRIGGER RULES:
- "form" or "collect data" → use "form"
- "webhook" or "HTTP request" → use "webhook"
- "schedule" or "daily" or "every" → use "schedule"
- "chat" or "chatbot" → use "chat_trigger"
- Default → use "manual_trigger"

Return JSON only:
{
  "intent": "Brief description of what the workflow should do",
  "requiredNodes": ["node_type_1", "node_type_2", ...],
  "triggerType": "form|webhook|schedule|chat_trigger|manual_trigger|interval",
  "summary": "30-40 word summary"
}`;

    const messages: LLMMessage[] = [
      { 
        role: 'system', 
        content: 'You are a workflow analyst. Return ONLY valid JSON, no markdown, no explanations.' 
      },
      { role: 'user', content: prompt }
    ];

    // Enforce token budget for Phase 1
    enforceTokenBudget(messages.map(m => m.content).join('\n'), 'phase1');

    try {
      const response = await this.llm.chatOllama(messages, {
        model: this.model,
        temperature: 0.3,
        maxTokens: 512,
        ollamaBaseUrl: this.ollamaBaseUrl,
        phase: phase,
        timeout: timeoutMs,
        abortSignal: this.abortController.signal,
      });
      
      const phase1Time = Date.now() - phaseStartTime;
      const tokens = estimateTokenCount(messages.map(m => m.content).join('\n'));

      console.log(`[PHASE1] Completed in ${phase1Time}ms, ${tokens} tokens, phase=${phase}, aborted=${this.abortController.signal.aborted}`);

      // Parse result
      let result: Phase1Result;
      try {
        const jsonText = extractAndSanitizeJSON(response.content);
        result = JSON.parse(jsonText);
      } catch (error) {
        console.error('[PHASE1] JSON parse error:', error);
        // Fallback: extract nodes from goal
        const extractedNodes = extractNodeNamesFromGoal(userGoal);
        result = {
          intent: userGoal.substring(0, 100),
          requiredNodes: extractedNodes.length > 0 ? extractedNodes : ['manual_trigger', 'log_output'],
          triggerType: userGoal.toLowerCase().includes('form') ? 'form' : 
                      userGoal.toLowerCase().includes('webhook') ? 'webhook' :
                      userGoal.toLowerCase().includes('schedule') ? 'schedule' : 'manual_trigger',
          summary: userGoal.substring(0, 50),
        };
      }

      return result;
    } catch (error: any) {
      // On timeout, abort all future calls and fail fast
      const errorMsg = error instanceof Error ? error.message : String(error);
      if (errorMsg.includes('timeout') || errorMsg.includes('aborted')) {
        this.abortController.abort();
        const executionTime = Date.now() - phaseStartTime;
        console.error(`[PHASE1] Timeout/Abort after ${executionTime}ms: phase=${phase}, timeoutMs=${timeoutMs}, aborted=true`);
        throw new Error(`Phase 1 timeout after ${timeoutMs}ms: ${errorMsg}`);
      }
      throw error;
    }

  }

  /**
   * Phase 2: Workflow Graph Generation
   * Generates the node structure and connections
   * Token budget: ~8k tokens (includes optimized node reference)
   * Phase: "workflow_generation"
   */
  async phase2_GenerateGraph(
    phase1Result: Phase1Result,
    userGoal: string,
    userConfig: Record<string, any> = {}
  ): Promise<Phase2Result> {
    const phaseStartTime = Date.now();
    const phase: WorkflowPhase = "workflow_generation";
    const timeoutMs = getPhaseTimeout(phase);
    
    // CHECK ABORT SIGNAL: If already aborted, fail immediately
    if (this.abortController.signal.aborted) {
      const executionTime = Date.now() - phaseStartTime;
      console.error(`[PHASE2] Aborted before start: phase=${phase}, executionTimeMs=${executionTime}, aborted=true`);
      throw new Error(`Request aborted: Previous phase timed out. Phase: ${phase}`);
    }
    
    console.log(`[PHASE2] Generating workflow graph... phase=${phase}, timeoutMs=${timeoutMs}, aborted=${this.abortController.signal.aborted}`);

    // Get optimized node reference (only for required nodes, 2k token max)
    const nodeReference = getOptimizedNodeReference(phase1Result.requiredNodes);

    const prompt = `You are a workflow graph generator. Create the workflow structure with nodes and edges.

USER GOAL: "${userGoal}"
INTENT: "${phase1Result.intent}"
REQUIRED NODES: ${JSON.stringify(phase1Result.requiredNodes)}
TRIGGER TYPE: ${phase1Result.triggerType}

${nodeReference}

CONSTRUCTION RULES:
1. Start with trigger: ${phase1Result.triggerType}
2. MUST include ALL nodes from REQUIRED NODES list
3. Position nodes: x spacing 300px, y spacing 150px (start x:250, y:100)
4. if_else nodes: MUST have sourceHandle "true" and "false" on edges
5. Create logical flow from trigger to output
6. Use unique IDs: "node_1", "node_2", etc., edges: "e1", "e2", etc.

Return JSON only:
{
  "nodes": [
    {"id": "node_1", "type": "trigger_type", "position": {"x": 250, "y": 100}},
    ...
  ],
  "edges": [
    {"id": "e1", "source": "node_1", "target": "node_2"},
    ...
  ]
}`;

    const messages: LLMMessage[] = [
      { 
        role: 'system', 
        content: 'You are a workflow graph generator. Return ONLY valid JSON starting with {, no markdown, no explanations.' 
      },
      { role: 'user', content: prompt }
    ];

    // Enforce token budget for Phase 2
    enforceTokenBudget(messages.map(m => m.content).join('\n'), 'phase2');

    try {
      const response = await this.llm.chatOllama(messages, {
        model: this.model,
        temperature: 0.3,
        maxTokens: 2048,
        ollamaBaseUrl: this.ollamaBaseUrl,
        phase: phase,
        timeout: timeoutMs,
        abortSignal: this.abortController.signal,
      });

      const phase2Time = Date.now() - phaseStartTime;
      const tokens = estimateTokenCount(messages.map(m => m.content).join('\n'));

      console.log(`[PHASE2] Completed in ${phase2Time}ms, ${tokens} tokens, phase=${phase}, aborted=${this.abortController.signal.aborted}`);

      // Parse result
      let result: Phase2Result;
      try {
        const jsonText = extractAndSanitizeJSON(response.content);
        result = JSON.parse(jsonText);
      } catch (error) {
        console.error('[PHASE2] JSON parse error:', error);
        throw new Error(`Phase 2 failed: ${error instanceof Error ? error.message : String(error)}`);
      }

      // Validate structure
      if (!Array.isArray(result.nodes) || result.nodes.length === 0) {
        throw new Error('Phase 2 returned invalid graph: missing nodes');
      }
      if (!Array.isArray(result.edges)) {
        result.edges = [];
      }

      return result;
    } catch (error: any) {
      // On timeout, abort all future calls and fail fast
      const errorMsg = error instanceof Error ? error.message : String(error);
      if (errorMsg.includes('timeout') || errorMsg.includes('aborted')) {
        this.abortController.abort();
        const executionTime = Date.now() - phaseStartTime;
        console.error(`[PHASE2] Timeout/Abort after ${executionTime}ms: phase=${phase}, timeoutMs=${timeoutMs}, aborted=true`);
        throw new Error(`Phase 2 timeout after ${timeoutMs}ms: ${errorMsg}`);
      }
      throw error;
    }
  }

  /**
   * Phase 3: Node Configuration
   * Configures each node with appropriate settings
   * Token budget: ~6k tokens
   * Phase: "node_configuration"
   */
  async phase3_ConfigureNodes(
    phase1Result: Phase1Result,
    phase2Result: Phase2Result,
    userGoal: string,
    userConfig: Record<string, any> = {}
  ): Promise<Phase3Result> {
    const phaseStartTime = Date.now();
    const phase: WorkflowPhase = "node_configuration";
    const timeoutMs = getPhaseTimeout(phase);
    
    // CHECK ABORT SIGNAL: If already aborted, fail immediately
    if (this.abortController.signal.aborted) {
      const executionTime = Date.now() - phaseStartTime;
      console.error(`[PHASE3] Aborted before start: phase=${phase}, executionTimeMs=${executionTime}, aborted=true`);
      throw new Error(`Request aborted: Previous phase timed out. Phase: ${phase}`);
    }
    
    console.log(`[PHASE3] Configuring nodes... phase=${phase}, timeoutMs=${timeoutMs}, aborted=${this.abortController.signal.aborted}`);

    // Get optimized node reference for configured nodes only
    const configuredNodeTypes = [...new Set(phase2Result.nodes.map(n => n.type))];
    const nodeReference = getOptimizedNodeReference(configuredNodeTypes);

    // Build node list for prompt (keep it small)
    const nodeList = phase2Result.nodes.map(n => ({
      id: n.id,
      type: n.type,
    }));

    const prompt = `You are a node configuration specialist. Configure each node in the workflow.

USER GOAL: "${userGoal}"
USER CONFIG: ${JSON.stringify(userConfig)}

WORKFLOW NODES:
${JSON.stringify(nodeList, null, 2)}

${nodeReference}

CONFIGURATION RULES:
1. Use user config values when provided
2. Set appropriate defaults for each node type
3. For google_gmail: operation="send", include To, Subject, Body from goal/config
4. For google_sheets: include Spreadsheet ID if in config
5. For http_request: include URL, Method, Headers from goal/config
6. For database nodes: include Table Name, Operation from goal
7. For javascript nodes: create code that processes input data appropriately
8. Use template variables: {{input.field}} for data access

Return JSON only:
{
  "nodeConfigs": {
    "node_1": {"config_key": "config_value", ...},
    "node_2": {"config_key": "config_value", ...},
    ...
  }
}`;

    const messages: LLMMessage[] = [
      { 
        role: 'system', 
        content: 'You are a node configuration specialist. Return ONLY valid JSON, no markdown, no explanations.' 
      },
      { role: 'user', content: prompt }
    ];

    // Enforce token budget for Phase 3
    enforceTokenBudget(messages.map(m => m.content).join('\n'), 'phase3');

    try {
      const response = await this.llm.chatOllama(messages, {
        model: this.model,
        temperature: 0.3,
        maxTokens: 2048,
        ollamaBaseUrl: this.ollamaBaseUrl,
        phase: phase,
        timeout: timeoutMs,
        abortSignal: this.abortController.signal,
      });

      const phase3Time = Date.now() - phaseStartTime;
      const tokens = estimateTokenCount(messages.map(m => m.content).join('\n'));

      console.log(`[PHASE3] Completed in ${phase3Time}ms, ${tokens} tokens, phase=${phase}, aborted=${this.abortController.signal.aborted}`);

      // Parse result
      let result: Phase3Result;
      try {
        const jsonText = extractAndSanitizeJSON(response.content);
        result = JSON.parse(jsonText);
      } catch (error) {
        console.error('[PHASE3] JSON parse error:', error);
        // Fallback: empty configs
        result = { nodeConfigs: {} };
      }

      return result;
    } catch (error: any) {
      // On timeout, abort all future calls and fail fast
      const errorMsg = error instanceof Error ? error.message : String(error);
      if (errorMsg.includes('timeout') || errorMsg.includes('aborted')) {
        this.abortController.abort();
        const executionTime = Date.now() - phaseStartTime;
        console.error(`[PHASE3] Timeout/Abort after ${executionTime}ms: phase=${phase}, timeoutMs=${timeoutMs}, aborted=true`);
        throw new Error(`Phase 3 timeout after ${timeoutMs}ms: ${errorMsg}`);
      }
      throw error;
    }
  }

  /**
   * Generate complete workflow using 3-phase approach
   */
  async generate(
    userGoal: string,
    userConfig: Record<string, any> = {},
    workflowName?: string
  ): Promise<WorkflowGenerationResult> {
    const totalStartTime = Date.now();
    console.log(`[MULTI_PHASE] Starting workflow generation for: "${userGoal}"`);

    try {
      // Phase 1: Intent & Nodes
      const phase1Result = await this.phase1_IntentAndNodes(userGoal, userConfig);
      const phase1Time = Date.now() - totalStartTime;

      // Phase 2: Graph Generation
      const phase2Result = await this.phase2_GenerateGraph(phase1Result, userGoal, userConfig);
      const phase2Time = Date.now() - totalStartTime - phase1Time;

      // Phase 3: Node Configuration
      const phase3Result = await this.phase3_ConfigureNodes(phase1Result, phase2Result, userGoal, userConfig);
      const phase3Time = Date.now() - totalStartTime - phase2Time - phase1Time;

      // Combine results
      const nodes = phase2Result.nodes.map(node => ({
        ...node,
        config: phase3Result.nodeConfigs[node.id] || {},
      }));

      const totalTime = Date.now() - totalStartTime;

      // Get token estimates for observability
      const phase1Tokens = 2000; // Estimated
      const phase2Tokens = 8000; // Estimated
      const phase3Tokens = 6000; // Estimated

      console.log(`[MULTI_PHASE] Workflow generated successfully in ${totalTime}ms`);

      return {
        workflow: {
          name: workflowName || phase1Result.summary || `Workflow: ${userGoal.substring(0, 50)}`,
          nodes,
          edges: phase2Result.edges,
        },
        observability: {
          phase1: { tokens: phase1Tokens, timeMs: phase1Time },
          phase2: { tokens: phase2Tokens, timeMs: phase2Time },
          phase3: { tokens: phase3Tokens, timeMs: phase3Time },
          totalTimeMs: totalTime,
        },
      };
    } catch (error) {
      const totalTime = Date.now() - totalStartTime;
      console.error(`[MULTI_PHASE] Generation failed after ${totalTime}ms:`, error);
      throw error;
    }
  }
}
