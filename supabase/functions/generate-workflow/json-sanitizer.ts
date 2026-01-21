/**
 * JSON Sanitization and Validation Utility
 * 
 * This module provides robust JSON extraction, sanitization, and validation
 * to handle unreliable LLM outputs that may contain:
 * - Markdown code fences (```json ... ```)
 * - Duplicate keys
 * - Multiple JSON objects
 * - Invalid JSON primitives
 * - Explanatory text
 * - Partial objects
 */

export interface JSONExtractionResult {
  json: any;
  raw: string;
  cleaned: string;
  warnings: string[];
}

export interface WorkflowSchema {
  name: string;
  nodes: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    config?: Record<string, any>;
    data?: any;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    sourceHandle?: string;
  }>;
}

/**
 * Removes markdown code fences from text
 */
function stripMarkdownFences(text: string): string {
  let cleaned = text.trim();
  
  // Remove ```json ... ```
  cleaned = cleaned.replace(/```json\s*/gi, '');
  cleaned = cleaned.replace(/```\s*/g, '');
  
  // Remove any remaining backticks
  cleaned = cleaned.replace(/`/g, '');
  
  return cleaned.trim();
}

/**
 * Removes explanatory text before/after JSON
 */
function removeExplanatoryText(text: string): string {
  // Remove common prefixes
  const prefixes = [
    /^here'?s?\s*(?:the|a)?\s*(?:workflow|json|response):?\s*/i,
    /^the\s*(?:workflow|json|response)\s*(?:is|should be|will be):?\s*/i,
    /^workflow:?\s*/i,
    /^json:?\s*/i,
    /^response:?\s*/i,
  ];
  
  let cleaned = text;
  for (const prefix of prefixes) {
    cleaned = cleaned.replace(prefix, '');
  }
  
  // Remove common suffixes
  const suffixes = [
    /\s*this\s*(?:is|should be|will be)\s*(?:the|a)?\s*(?:workflow|json|response)\.?$/i,
    /\s*end\s*(?:of|workflow|json|response)\.?$/i,
  ];
  
  for (const suffix of suffixes) {
    cleaned = cleaned.replace(suffix, '');
  }
  
  return cleaned.trim();
}

/**
 * Extracts the first complete JSON object from text
 * Uses balanced brace counting to find complete objects
 */
function extractFirstCompleteJSON(text: string): string | null {
  const firstBrace = text.indexOf('{');
  if (firstBrace === -1) {
    return null;
  }
  
  let braceCount = 0;
  let inString = false;
  let escapeNext = false;
  let endIndex = -1;
  
  for (let i = firstBrace; i < text.length; i++) {
    const char = text[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }
    
    if (!inString) {
      if (char === '{') {
        braceCount++;
      } else if (char === '}') {
        braceCount--;
        if (braceCount === 0) {
          endIndex = i + 1;
          break;
        }
      }
    }
  }
  
  if (endIndex === -1 || braceCount !== 0) {
    return null;
  }
  
  return text.substring(firstBrace, endIndex);
}

/**
 * Removes duplicate keys from JSON string
 * Keeps the last occurrence of each key
 */
function removeDuplicateKeys(jsonString: string): string {
  // This is a simplified approach - for complex nested objects,
  // we rely on JSON.parse which automatically handles duplicates
  // by keeping the last occurrence. However, we need to ensure
  // the JSON is valid first.
  
  // Try to parse and stringify to remove duplicates
  try {
    const parsed = JSON.parse(jsonString);
    return JSON.stringify(parsed);
  } catch {
    // If parsing fails, try manual duplicate removal at top level
    // This is a fallback for malformed JSON
    const lines = jsonString.split('\n');
    const seenKeys = new Set<string>();
    const cleanedLines: string[] = [];
    
    for (const line of lines) {
      const keyMatch = line.match(/^\s*"([^"]+)":/);
      if (keyMatch) {
        const key = keyMatch[1];
        if (seenKeys.has(key)) {
          continue; // Skip duplicate
        }
        seenKeys.add(key);
      }
      cleanedLines.push(line);
    }
    
    return cleanedLines.join('\n');
  }
}

/**
 * Validates JSON structure against workflow schema
 */
function validateWorkflowSchema(obj: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: ['Root must be an object'] };
  }
  
  // Check for name
  if (typeof obj.name !== 'string' || obj.name.trim().length === 0) {
    errors.push('Missing or invalid "name" field (must be non-empty string)');
  }
  
  // Check for nodes
  if (!Array.isArray(obj.nodes)) {
    errors.push('Missing or invalid "nodes" field (must be an array)');
  } else if (obj.nodes.length === 0) {
    errors.push('"nodes" array cannot be empty');
  } else {
    // Validate each node
    obj.nodes.forEach((node: any, index: number) => {
      if (!node || typeof node !== 'object') {
        errors.push(`Node ${index} is not an object`);
        return;
      }
      if (typeof node.id !== 'string' || node.id.trim().length === 0) {
        errors.push(`Node ${index} missing or invalid "id" field`);
      }
      if (typeof node.type !== 'string' || node.type.trim().length === 0) {
        errors.push(`Node ${index} missing or invalid "type" field`);
      }
      if (!node.position || typeof node.position !== 'object') {
        errors.push(`Node ${index} missing or invalid "position" field`);
      } else {
        if (typeof node.position.x !== 'number') {
          errors.push(`Node ${index} position.x must be a number`);
        }
        if (typeof node.position.y !== 'number') {
          errors.push(`Node ${index} position.y must be a number`);
        }
      }
    });
  }
  
  // Check for edges (optional but recommended)
  if (!Array.isArray(obj.edges)) {
    errors.push('Missing or invalid "edges" field (must be an array)');
  } else {
    // Validate each edge
    obj.edges.forEach((edge: any, index: number) => {
      if (!edge || typeof edge !== 'object') {
        errors.push(`Edge ${index} is not an object`);
        return;
      }
      if (typeof edge.id !== 'string' || edge.id.trim().length === 0) {
        errors.push(`Edge ${index} missing or invalid "id" field`);
      }
      if (typeof edge.source !== 'string' || edge.source.trim().length === 0) {
        errors.push(`Edge ${index} missing or invalid "source" field`);
      }
      if (typeof edge.target !== 'string' || edge.target.trim().length === 0) {
        errors.push(`Edge ${index} missing or invalid "target" field`);
      }
    });
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Main function: Extracts and sanitizes JSON from LLM response
 * 
 * This function:
 * 1. Strips markdown fences
 * 2. Removes explanatory text
 * 3. Extracts first complete JSON object
 * 4. Removes duplicate keys
 * 5. Validates JSON syntax
 * 6. Validates against workflow schema
 * 
 * @param rawResponse - Raw text response from LLM
 * @param strictValidation - If true, validates against workflow schema
 * @returns Extracted and validated JSON object
 * @throws Error if no valid JSON can be extracted
 */
export function extractAndSanitizeJSON(
  rawResponse: string,
  strictValidation: boolean = true
): JSONExtractionResult {
  const warnings: string[] = [];
  
  if (!rawResponse || typeof rawResponse !== 'string') {
    throw new Error('Invalid input: rawResponse must be a non-empty string');
  }
  
  // Step 1: Strip markdown fences
  let cleaned = stripMarkdownFences(rawResponse);
  if (cleaned !== rawResponse.trim()) {
    warnings.push('Removed markdown code fences');
  }
  
  // Step 2: Remove explanatory text
  const beforeExplanatory = cleaned;
  cleaned = removeExplanatoryText(cleaned);
  if (cleaned !== beforeExplanatory) {
    warnings.push('Removed explanatory text');
  }
  
  // Step 3: Extract first complete JSON object
  const extracted = extractFirstCompleteJSON(cleaned);
  if (!extracted) {
    throw new Error(
      'No complete JSON object found in response. ' +
      `Response preview: ${rawResponse.substring(0, 200)}`
    );
  }
  
  // Step 4: Remove duplicate keys (JSON.parse handles this, but we validate first)
  let jsonString = extracted;
  try {
    // Try parsing to validate syntax and remove duplicates
    const parsed = JSON.parse(jsonString);
    jsonString = JSON.stringify(parsed);
  } catch (parseError) {
    // If initial parse fails, try removing duplicates manually
    jsonString = removeDuplicateKeys(jsonString);
    
    // Try parsing again
    try {
      const parsed = JSON.parse(jsonString);
      jsonString = JSON.stringify(parsed);
      warnings.push('Removed duplicate keys and fixed JSON syntax');
    } catch (secondParseError) {
      throw new Error(
        `Invalid JSON syntax: ${parseError instanceof Error ? parseError.message : String(parseError)}. ` +
        `Extracted text: ${jsonString.substring(0, 300)}`
      );
    }
  }
  
  // Step 5: Parse final JSON
  let parsed: any;
  try {
    parsed = JSON.parse(jsonString);
  } catch (error) {
    throw new Error(
      `Failed to parse cleaned JSON: ${error instanceof Error ? error.message : String(error)}. ` +
      `Cleaned text: ${jsonString.substring(0, 300)}`
    );
  }
  
  // Step 6: Validate against schema if requested
  if (strictValidation) {
    const validation = validateWorkflowSchema(parsed);
    if (!validation.valid) {
      throw new Error(
        `Schema validation failed: ${validation.errors.join('; ')}. ` +
        `Received keys: ${Object.keys(parsed).join(', ')}`
      );
    }
  }
  
  return {
    json: parsed,
    raw: rawResponse,
    cleaned: jsonString,
    warnings,
  };
}

/**
 * Creates a strict system prompt that enforces JSON-only output
 */
export function createStrictJSONSystemPrompt(): string {
  return `You are a workflow construction agent. Your response MUST be valid JSON ONLY.

CRITICAL RULES:
1. Output ONLY valid JSON - no markdown, no code fences, no backticks
2. Do NOT include explanations, comments, or any text outside the JSON
3. Do NOT use markdown formatting (no \`\`\`json blocks)
4. Do NOT include duplicate keys in your JSON
5. Start your response with { and end with }
6. Ensure all strings are properly quoted
7. Ensure all brackets and braces are balanced
8. If you cannot generate valid JSON, you must regenerate internally

Your output will be parsed directly by JSON.parse() - any invalid JSON will cause an error.

Return ONLY the JSON object, nothing else.`;
}

/**
 * Creates a strict user prompt that emphasizes JSON format
 */
export function enhancePromptWithJSONEnforcement(userPrompt: string): string {
  return `${userPrompt}

🚨 CRITICAL OUTPUT FORMAT 🚨
You MUST return ONLY valid JSON in this exact format:
{
  "name": "Workflow name",
  "nodes": [...],
  "edges": [...]
}

DO NOT:
- ❌ Use markdown code fences (\`\`\`json)
- ❌ Include explanations or comments
- ❌ Include duplicate keys
- ❌ Include multiple JSON objects
- ❌ Include partial or truncated JSON

DO:
- ✅ Return ONLY the JSON object
- ✅ Start with { and end with }
- ✅ Ensure all brackets are balanced
- ✅ Ensure all strings are properly quoted
- ✅ Validate your JSON before responding

Your response will be parsed directly by JSON.parse() - invalid JSON will cause an error.`;
}
