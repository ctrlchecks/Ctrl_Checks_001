/**
 * Optimized Node Reference Loader
 * Provides lightweight node information (names + short descriptions)
 * Hard limit: 2,000 tokens max
 */

export interface NodeSummary {
  name: string;
  category: string;
  description: string; // 1-2 lines max
  keyProperties?: string[]; // Max 3-4 most important
}

/**
 * Lightweight node summaries - optimized for token budget
 * Each entry is ~30-50 tokens instead of 200+ tokens
 */
const NODE_SUMMARIES: NodeSummary[] = [
  // TRIGGERS
  { name: 'chat_trigger', category: 'trigger', description: 'Trigger from chat/AI/UI interactions' },
  { name: 'error_trigger', category: 'trigger', description: 'Trigger when any node fails' },
  { name: 'interval', category: 'trigger', description: 'Run at fixed intervals (e.g., "30s", "5m", "1h")', keyProperties: ['Interval'] },
  { name: 'manual_trigger', category: 'trigger', description: 'Manual execution for testing' },
  { name: 'schedule', category: 'trigger', description: 'Execute at specific times (daily)', keyProperties: ['Time', 'Timezone'] },
  { name: 'webhook', category: 'trigger', description: 'Trigger from HTTP requests', keyProperties: ['Method'] },
  { name: 'workflow_trigger', category: 'trigger', description: 'Trigger from another workflow', keyProperties: ['Source Workflow ID'] },
  { name: 'form', category: 'trigger', description: 'Trigger from form submissions', keyProperties: ['Allow Multiple', 'Require Auth', 'Enable CAPTCHA'] },
  
  // LOGIC
  { name: 'if_else', category: 'logic', description: 'Conditional branching (true/false paths)', keyProperties: ['Condition'] },
  { name: 'switch', category: 'logic', description: 'Multiple case branching', keyProperties: ['Expression', 'Cases'] },
  { name: 'loop', category: 'logic', description: 'Iterate over array items', keyProperties: ['Array Expression', 'Max Iterations'] },
  { name: 'wait', category: 'logic', description: 'Pause execution for duration', keyProperties: ['Duration (ms)'] },
  { name: 'error_handler', category: 'logic', description: 'Handle errors with retries', keyProperties: ['Max Retries', 'Retry Delay'] },
  { name: 'filter', category: 'logic', description: 'Filter array items by condition', keyProperties: ['Array Expression', 'Filter Condition'] },
  { name: 'merge', category: 'logic', description: 'Merge multiple inputs into one', keyProperties: ['Mode'] },
  { name: 'noop', category: 'logic', description: 'Pass-through node (no operation)' },
  
  // DATA MANIPULATION
  { name: 'javascript', category: 'data', description: 'Run custom JavaScript code', keyProperties: ['JavaScript Code', 'Timeout'] },
  { name: 'json_parser', category: 'data', description: 'Extract data from JSON using JSONPath', keyProperties: ['JSONPath Expression'] },
  { name: 'text_formatter', category: 'data', description: 'Format text with template variables', keyProperties: ['Template'] },
  { name: 'set', category: 'data', description: 'Set/update field values', keyProperties: ['Fields (JSON)'] },
  { name: 'set_variable', category: 'data', description: 'Store value in workflow variable', keyProperties: ['Variable Name', 'Value'] },
  { name: 'aggregate', category: 'data', description: 'Aggregate operations (sum, avg, count, min, max)', keyProperties: ['Operation', 'Field'] },
  { name: 'sort', category: 'data', description: 'Sort array items', keyProperties: ['Field', 'Direction'] },
  { name: 'limit', category: 'data', description: 'Limit array size (keep first N items)', keyProperties: ['Limit'] },
  
  // DATABASE
  { name: 'database_read', category: 'database', description: 'Read from Supabase database', keyProperties: ['Table Name', 'Filters', 'Limit'] },
  { name: 'database_write', category: 'database', description: 'Write to Supabase database', keyProperties: ['Table Name', 'Operation', 'Data Template'] },
  { name: 'supabase', category: 'database', description: 'Query Supabase (optimized)', keyProperties: ['Operation', 'Table Name', 'SQL Query'] },
  { name: 'postgresql', category: 'database', description: 'Advanced PostgreSQL operations', keyProperties: ['Operation', 'Table Name', 'SQL Query'] },
  
  // HTTP & API
  { name: 'http_request', category: 'http', description: 'Make HTTP API calls', keyProperties: ['URL', 'Method', 'Headers', 'Body'] },
  { name: 'graphql', category: 'http', description: 'Execute GraphQL queries', keyProperties: ['Endpoint', 'Query', 'Variables'] },
  { name: 'respond_to_webhook', category: 'http', description: 'Send HTTP response to webhook caller', keyProperties: ['Status Code', 'Response Body'] },
  
  // COMMUNICATION
  { name: 'slack_message', category: 'communication', description: 'Send rich Slack messages', keyProperties: ['Webhook URL', 'Channel', 'Message'] },
  { name: 'slack_webhook', category: 'communication', description: 'Simple Slack webhook', keyProperties: ['Webhook URL', 'Message'] },
  { name: 'discord_webhook', category: 'communication', description: 'Send Discord messages', keyProperties: ['Webhook URL', 'Message'] },
  { name: 'log_output', category: 'communication', description: 'Log data for debugging', keyProperties: ['Log Message', 'Log Level'] },
  
  // AI & ML
  { name: 'openai_gpt', category: 'ai', description: 'OpenAI GPT models (GPT-4o, GPT-4o Mini)', keyProperties: ['API Key', 'Model', 'System Prompt'] },
  { name: 'anthropic_claude', category: 'ai', description: 'Anthropic Claude models', keyProperties: ['API Key', 'Model', 'System Prompt'] },
  { name: 'google_gemini', category: 'ai', description: 'Google Gemini models', keyProperties: ['API Key', 'Model', 'System Prompt'] },
  { name: 'ollama', category: 'ai', description: 'Local LLMs via Ollama', keyProperties: ['Server URL', 'Model Name', 'Prompt'] },
  { name: 'memory', category: 'ai', description: 'Store/retrieve conversation memory', keyProperties: ['Operation', 'Memory Type'] },
  
  // GOOGLE
  { name: 'google_gmail', category: 'google', description: 'Send/search Gmail messages', keyProperties: ['Operation', 'To', 'Subject', 'Body'] },
  { name: 'google_sheets', category: 'google', description: 'Read/write Google Sheets', keyProperties: ['Operation', 'Spreadsheet ID', 'Range'] },
  { name: 'google_doc', category: 'google', description: 'Read/create/update Google Docs', keyProperties: ['Operation', 'Document ID', 'Content'] },
  { name: 'google_drive', category: 'google', description: 'Manage Google Drive files', keyProperties: ['Operation', 'File ID'] },
  { name: 'google_calendar', category: 'google', description: 'Manage calendar events', keyProperties: ['Operation', 'Event Title', 'Start Time', 'End Time'] },
];

/**
 * Get optimized node reference (lightweight, 2k token max)
 */
export function getOptimizedNodeReference(requiredNodes?: string[]): string {
  let nodes = NODE_SUMMARIES;
  
  // Filter to required nodes if specified
  if (requiredNodes && requiredNodes.length > 0) {
    const requiredSet = new Set(requiredNodes.map(n => n.toLowerCase()));
    nodes = NODE_SUMMARIES.filter(n => requiredSet.has(n.name.toLowerCase()));
    
    // If no matches, include all nodes (shouldn't happen, but safety)
    if (nodes.length === 0) {
      nodes = NODE_SUMMARIES;
    }
  }
  
  // Group by category
  const byCategory = new Map<string, NodeSummary[]>();
  for (const node of nodes) {
    const category = node.category;
    if (!byCategory.has(category)) {
      byCategory.set(category, []);
    }
    byCategory.get(category)!.push(node);
  }
  
  // Build lightweight reference
  let reference = 'NODE REFERENCE (Lightweight):\n\n';
  
  for (const [category, categoryNodes] of byCategory.entries()) {
    reference += `## ${category.toUpperCase()} NODES\n\n`;
    
    for (const node of categoryNodes) {
      reference += `### ${node.name}\n`;
      reference += `- ${node.description}\n`;
      
      if (node.keyProperties && node.keyProperties.length > 0) {
        reference += `- Key Properties: ${node.keyProperties.join(', ')}\n`;
      }
      
      reference += '\n';
    }
  }
  
  // Add common rules
  reference += `\n## IMPORTANT RULES:
1. Google Sheets: Use 'javascript' node after 'google_sheets' to parse output
2. Email: Use 'google_gmail' for sending emails
3. Form: Use 'form' trigger for user data collection
4. Logic: Use 'if_else' for conditions, 'loop' for arrays
5. Templates: Use {{input.field}} for data access
`;
  
  return reference;
}

/**
 * Get node summaries for a specific set of nodes
 */
export function getNodeSummaries(nodeNames: string[]): NodeSummary[] {
  const nameSet = new Set(nodeNames.map(n => n.toLowerCase()));
  return NODE_SUMMARIES.filter(n => nameSet.has(n.name.toLowerCase()));
}

/**
 * Extract node names from goal (simple keyword matching)
 */
export function extractNodeNamesFromGoal(goal: string): string[] {
  const goalLower = goal.toLowerCase();
  const matched: string[] = [];
  
  for (const node of NODE_SUMMARIES) {
    const nameLower = node.name.toLowerCase();
    
    // Check if node name or category appears in goal
    if (goalLower.includes(nameLower.replace('_', ' ')) || 
        goalLower.includes(nameLower) ||
        goalLower.includes(node.category)) {
      matched.push(node.name);
    }
  }
  
  return matched;
}
