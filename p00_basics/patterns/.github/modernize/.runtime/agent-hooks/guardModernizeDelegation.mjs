import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ALLOWED_ROUTER_TOOLS = new Set(["agent", "ask_user", "askuser", "sql", "task", "todo"]);
const ALLOWED_ROUTER_AGENTS = new Set([
  "assessment-coordinator",
  "planning-coordinator",
  "execution-coordinator",
]);
// BEGIN PLATFORM GUARD EXTENSION CONSTANTS (vscode)
// END PLATFORM GUARD EXTENSION CONSTANTS
const ASSESSMENT_COVERAGE = new Set(["issue-only", "full"]);
const ASSESSMENT_COVERAGE_SOURCES = new Set(["default", "explicit-user"]);
const TOOL_NAME_ALIASES = new Map([
  ["runsubagent", "agent"],
  ["manage_todo_list", "todo"],
  ["managetodolist", "todo"],
  ["askuserquestion", "ask_user"],
  ["vscode_askquestions", "ask_user"],
]);

function parseObject(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value;
  }
  if (typeof value !== "string") {
    return {};
  }
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function decision(permissionDecision, permissionDecisionReason = undefined, updatedInput = undefined) {
  const hookSpecificOutput = {
    hookEventName: "PreToolUse",
    permissionDecision,
  };
  if (permissionDecisionReason) {
    hookSpecificOutput.permissionDecisionReason = permissionDecisionReason;
  }
  if (updatedInput) {
    hookSpecificOutput.updatedInput = updatedInput;
  }
  return { hookSpecificOutput };
}

function nativePreToolUseResult(result) {
  const output = result?.hookSpecificOutput;
  if (!output) return {};
  if (output.permissionDecision === "deny") {
    return {
      permissionDecision: "deny",
      permissionDecisionReason: output.permissionDecisionReason,
    };
  }
  if (output.updatedInput) {
    return {
      permissionDecision: output.permissionDecision,
      modifiedArgs: output.updatedInput,
    };
  }
  return {};
}

function nativePostToolUseResult(result) {
  const additionalContext = result?.hookSpecificOutput?.additionalContext;
  return typeof additionalContext === "string" && additionalContext
    ? { additionalContext }
    : {};
}

// BEGIN PLATFORM GUARD EXTENSION OUTPUT (vscode)
// END PLATFORM GUARD EXTENSION OUTPUT

function normalizedAgentName(toolInput) {
  return String(
    toolInput.agent_type
      ?? toolInput.agentType
      ?? toolInput.subagent_type
      ?? toolInput.subagentType
      ?? toolInput.agent_name
      ?? toolInput.agentName
      ?? toolInput.agent
      ?? "",
  ).toLowerCase();
}

function normalizedToolName(value) {
  const name = String(value ?? "").toLowerCase();
  return TOOL_NAME_ALIASES.get(name) ?? name;
}

// BEGIN PLATFORM GUARD EXTENSION PROBE (vscode)
// END PLATFORM GUARD EXTENSION PROBE

function targets(agentName, suffix) {
  return agentName === suffix || agentName.endsWith(`:${suffix}`);
}

function targetsProductAgent(agentName, suffix) {
  return agentName === `github-copilot-modernization:${suffix}`;
}

// BEGIN PLATFORM GUARD EXTENSION APPROVAL (vscode)
// END PLATFORM GUARD EXTENSION APPROVAL

function transcriptEvents(input) {
  const suppliedPath = input.transcript_path ?? input.transcriptPath;
  const sessionId = String(input.session_id ?? input.sessionId ?? "");
  const transcriptPath = suppliedPath || (/^[a-zA-Z0-9-]+$/.test(sessionId)
    ? path.join(os.homedir(), ".copilot", "session-state", sessionId, "events.jsonl")
    : "");
  if (!transcriptPath) {
    return [];
  }
  try {
    return fs.readFileSync(transcriptPath, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function assessmentPrompt(input) {
  const directPrompt = input.agent_prompt ?? input.agentPrompt ?? input.prompt;
  if (typeof directPrompt === "string" && directPrompt.trim()) {
    return directPrompt;
  }
  return String(
    transcriptEvents(input)
      .find((event) => event?.type === "user.message" && typeof event?.data?.content === "string")
      ?.data?.content ?? "",
  );
}

function assessmentConfig(prompt) {
  const text = String(prompt);
  const declarations = [...text.matchAll(/^(?:assessment-config|config):[^\r\n]*$/gmi)];
  if (declarations.length === 0) return { present: false, valid: true, value: {} };
  if (declarations.length !== 1) return { present: true, valid: false, value: {} };
  const match = declarations[0][0].match(/^(?:assessment-config|config):\s*(\{.*\})\s*$/i);
  if (!match) return { present: true, valid: false, value: {} };
  let value;
  try {
    value = JSON.parse(match[1]);
  } catch {
    return { present: true, valid: false, value: {} };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { present: true, valid: false, value: {} };
  }
  const coverage = value.analysisCoverage;
  return {
    present: true,
    valid: coverage === undefined || ASSESSMENT_COVERAGE.has(coverage),
    value,
  };
}

function commandText(toolInput) {
  for (const field of ["command", "script", "code"]) {
    if (typeof toolInput[field] === "string") {
      return toolInput[field];
    }
  }
  return "";
}

function assessmentCoverageArgument(command) {
  const containsCoverage = /(?:^|\s)--coverage(?:=|\s)/i.test(command);
  if (!containsCoverage) {
    return { valid: true, value: "issue-only" };
  }
  const matches = [...command.matchAll(
    /(?:^|\s)--coverage(?:=|\s+)(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/gi,
  )];
  if (matches.length !== 1) {
    return { valid: false, value: null };
  }
  const value = String(matches[0][1] ?? matches[0][2] ?? matches[0][3]).toLowerCase();
  return { valid: ASSESSMENT_COVERAGE.has(value), value };
}

function assessmentCoverageSourceArgument(command) {
  const matches = [...command.matchAll(
    /(?:^|\s)--coverage-source(?:=|\s+)(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/gi,
  )];
  if (matches.length !== 1) {
    return { valid: false, value: null };
  }
  const value = String(matches[0][1] ?? matches[0][2] ?? matches[0][3]).toLowerCase();
  return { valid: ASSESSMENT_COVERAGE_SOURCES.has(value), value };
}

// BEGIN PLATFORM GUARD EXTENSION FALLBACK (vscode)
// END PLATFORM GUARD EXTENSION FALLBACK

function serializedToolInput(toolInput) {
  try {
    return JSON.stringify(toolInput)
      .replaceAll("\\\\", "\\")
      .replaceAll("/", "\\")
      .toLowerCase();
  } catch {
    return "";
  }
}

function evaluateProductBoundary(toolName, toolInput) {
  if (toolName.includes("appmod-run-assessment-action")
    || toolName.includes("appmod-run-assessment-report")) {
    return decision(
      "deny",
      "Assessment MCP tools are forbidden. Use the native Assessment workflow through the required coordinator.",
    );
  }

  // BEGIN PLATFORM GUARD EXTENSION PRODUCT BOUNDARY (vscode)
// END PLATFORM GUARD EXTENSION PRODUCT BOUNDARY
  return null;
}

// BEGIN PLATFORM GUARD EXTENSION SCOPED GUARDS (vscode)
// END PLATFORM GUARD EXTENSION SCOPED GUARDS

function evaluateAssessmentTool(input, toolName, toolInput) {
  if (toolName !== "agent" && toolName !== "task") {
    const terminalTool = ["powershell", "bash", "execute", "runinterminal"].includes(toolName);
    const command = commandText(toolInput);
    const prompt = assessmentPrompt(input);
    let skipCoverageValidation = false;
    // BEGIN PLATFORM GUARD EXTENSION ASSESSMENT (vscode)
// END PLATFORM GUARD EXTENSION ASSESSMENT
    if (terminalTool
      && /batch-attempt\.mjs(?:['"])?\s+(?:commit|session-[a-z-]+)(?:\s|$)/i.test(command)) {
      return decision(
        "deny",
        "Assessment workers must publish their outcome and cannot commit workflow state or use lease-session commands.",
      );
    }
    if (terminalTool
      && /(?:^|\s)prepare-run(?:\s|$)/i.test(command)
      && !skipCoverageValidation) {
      const config = assessmentConfig(prompt);
      const requested = assessmentCoverageArgument(command);
      const requestedSource = assessmentCoverageSourceArgument(command);
      if (!config.valid) {
        return decision(
          "deny",
          "Assessment config must be one single-line JSON object with analysisCoverage set only to issue-only or full.",
        );
      }
      if (!requested.valid) {
        return decision(
          "deny",
          "prepare-run must use one literal --coverage value: issue-only or full.",
        );
      }
      if (!requestedSource.valid) {
        return decision(
          "deny",
          "Single prepare-run must use one literal --coverage-source value: default or explicit-user.",
        );
      }
      const expected = config.value.analysisCoverage ?? "issue-only";
      const expectedSource = Object.hasOwn(config.value, "analysisCoverage")
        ? "explicit-user"
        : "default";
      if (requested.value !== expected) {
        return decision(
          "deny",
          `Assessment coverage must match the explicit assessment-config handoff; expected ${expected}.`,
        );
      }
      if (requestedSource.value !== expectedSource) {
        return decision(
          "deny",
          `Assessment coverage source must match the explicit assessment-config handoff; expected ${expectedSource}.`,
        );
      }
    }
    return decision("allow");
  }
  return decision(
    "deny",
    "the Assessment phase agent has no subagent capability and must execute catalog skills itself.",
  );
}

export function evaluateModernizeTool(payload, { scope = "inline" } = {}) {
  const input = parseObject(payload);
  const nativeToolCall = Array.isArray(input.toolCalls) && input.toolCalls.length === 1
    ? parseObject(input.toolCalls[0])
    : {};
  const toolName = normalizedToolName(
    input.tool_name ?? input.toolName ?? input.name ?? nativeToolCall.name ?? "",
  );
  if (!toolName) {
    return decision("allow");
  }

  const toolInput = parseObject(
    input.tool_input
      ?? input.toolInput
      ?? input.toolArgs
      ?? input.input
      ?? input.arguments
      ?? input.args
      ?? nativeToolCall.args,
  );
  const productBoundary = evaluateProductBoundary(toolName, toolInput);
  if (productBoundary) {
    return productBoundary;
  }

  // BEGIN PLATFORM GUARD EXTENSION SCOPES (vscode)
// END PLATFORM GUARD EXTENSION SCOPES
  if (scope === "assessment") {
    return evaluateAssessmentTool(input, toolName, toolInput);
  }

  if (scope === "inline" && !ALLOWED_ROUTER_TOOLS.has(toolName)) {
    return decision(
      "deny",
      "modernize is a router and cannot read, write, search, browse, or execute commands directly; delegate to the required coordinator.",
    );
  }

  // BEGIN PLATFORM GUARD EXTENSION QUESTION (vscode)
// END PLATFORM GUARD EXTENSION QUESTION

  if (toolName !== "agent" && toolName !== "task") {
    return decision("allow");
  }

  const agentName = normalizedAgentName(toolInput);
  let prompt = String(toolInput.prompt ?? toolInput.task ?? toolInput.description ?? "");
  let updatedInput;

  if (scope === "inline"
    && ![...ALLOWED_ROUTER_AGENTS].some((allowedAgent) => targets(agentName, allowedAgent))) {
    return decision(
      "deny",
      "modernize can delegate only to phase coordinators; execution workers must be invoked by execution-coordinator.",
    );
  }

  if (scope === "inline" && targets(agentName, "assessment-coordinator")) {
    const config = assessmentConfig(prompt);
    if (!config.valid) {
      return decision(
        "deny",
        "assessment-coordinator requires exactly one single-line JSON config object; analysisCoverage may be only issue-only or full.",
      );
    }
    if (!config.present) {
      prompt = `${prompt.trimEnd()}\nconfig: {}`;
      updatedInput = { ...toolInput, prompt };
    }
  }

  // BEGIN PLATFORM GUARD EXTENSION DELEGATION (vscode)
// END PLATFORM GUARD EXTENSION DELEGATION

  return decision("allow", undefined, updatedInput);
}

export function evaluateCliGlobalTool(payload) {
  const input = parseObject(payload);
  const toolName = normalizedToolName(input.toolName ?? input.tool_name ?? input.name ?? "");
  const toolInput = parseObject(
    input.toolArgs
      ?? input.tool_input
      ?? input.toolInput
      ?? input.input
      ?? input.arguments
      ?? input.args,
  );
  if (toolName !== "agent" && toolName !== "task") {
    return {};
  }

  const agentName = normalizedAgentName(toolInput);
  const prompt = String(toolInput.prompt ?? toolInput.task ?? toolInput.description ?? "");

  // BEGIN PLATFORM GUARD EXTENSION CLI GLOBAL (vscode)
// END PLATFORM GUARD EXTENSION CLI GLOBAL

  if (!targetsProductAgent(agentName, "assessment-coordinator")) {
    return {};
  }

  const config = assessmentConfig(prompt);
  if (!config.valid) {
    return nativePreToolUseResult(decision(
      "deny",
      "assessment-coordinator requires exactly one single-line JSON config object; analysisCoverage may be only issue-only or full.",
    ));
  }
  if (!config.present) {
    return nativePreToolUseResult(decision(
      "allow",
      undefined,
      { ...toolInput, prompt: `${prompt.trimEnd()}\nconfig: {}` },
    ));
  }
  return {};
}

export function evaluateModernizePostTool(payload) {
  // BEGIN PLATFORM GUARD EXTENSION POST TOOL (vscode)
// END PLATFORM GUARD EXTENSION POST TOOL
  return {};
}

export function evaluateCliGlobalPostTool(payload) {
  return nativePostToolUseResult(evaluateModernizePostTool(payload));
}

function run() {
  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(0, "utf8"));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("hook input must be a JSON object");
    }
  } catch (error) {
    process.stderr.write(`Invalid modernization hook input: ${error.message}\n`);
    if (!process.argv.includes("--post")) {
      const denied = decision("deny", "Invalid modernization hook input; tool use cannot be validated.");
      process.stdout.write(`${JSON.stringify({
        ...denied,
        ...nativePreToolUseResult(denied),
      })}\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write("{}\n");
    }
    return;
  }
  const cliGlobal = process.argv.includes("--cli-global");
  if (process.argv.includes("--post")) {
    const result = cliGlobal
      ? evaluateCliGlobalPostTool(payload)
      : evaluateModernizePostTool(payload);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
  if (cliGlobal) {
    process.stdout.write(`${JSON.stringify(evaluateCliGlobalTool(payload))}\n`);
    return;
  }
  let scope = process.argv.includes("--assessment") ? "assessment" : "inline";
  if (process.argv.includes("--executor")) {
    scope = "executor";
  }
  // BEGIN PLATFORM GUARD EXTENSION RUN SCOPE (vscode)
// END PLATFORM GUARD EXTENSION RUN SCOPE
  const result = evaluateModernizeTool(payload, { scope });
  process.stdout.write(`${JSON.stringify({ ...result, ...nativePreToolUseResult(result) })}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
