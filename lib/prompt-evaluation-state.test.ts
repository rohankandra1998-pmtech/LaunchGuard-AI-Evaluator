import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGeneratedOutputMap,
  buildReviewByGeneratedOutputMap,
  derivePromptEvaluationStatus
} from "./prompt-evaluation-state.ts";
import type { GeneratedOutput, HumanReview } from "./types.ts";

function output(testCaseId: string, promptVersionId: string | null, modelUsed = "gpt-4.1"): GeneratedOutput {
  return {
    id: `output-${testCaseId}-${promptVersionId}`,
    project_id: "project",
    eval_run_id: null,
    test_case_id: testCaseId,
    prompt_version_id: promptVersionId,
    model_used: modelUsed,
    output_text: "Generated response",
    variable_usage: {},
    created_at: "2026-07-25T00:00:00.000Z"
  };
}

function review(generatedOutputId: string): HumanReview {
  return {
    id: `review-${generatedOutputId}`,
    project_id: "project",
    test_case_id: "case",
    generated_output_id: generatedOutputId,
    failure_category: null,
    severity: null,
    human_notes: null,
    reviewed_at: "2026-07-25T00:01:00.000Z"
  };
}

function status(outputs: GeneratedOutput[], reviews: HumanReview[], selectedPromptVersionId: string) {
  return derivePromptEvaluationStatus({
    testCase: { id: "case" },
    selectedPromptVersionId,
    generatedOutputsByKey: buildGeneratedOutputMap(outputs),
    reviewsByGeneratedOutputId: buildReviewByGeneratedOutputMap(reviews),
    hasAnyOutput: outputs.some((output) => Boolean(output.prompt_version_id))
  });
}

test("derives Draft when a test case has no output under any Prompt Version", () => {
  assert.equal(status([], [], "prompt-v2"), "draft");
});

test("ignores legacy outputs without a Prompt Version", () => {
  assert.equal(status([output("case", null)], [], "prompt-v2"), "draft");
});

test("derives Needs Run when only another Prompt Version has a result", () => {
  assert.equal(status([output("case", "prompt-v2")], [], "prompt-v3"), "needs_run");
});

test("derives Ready to Review from the selected Prompt Version result", () => {
  assert.equal(status([output("case", "prompt-v2")], [], "prompt-v2"), "generated");
});

test("derives Reviewed only from a review attached to the selected output", () => {
  const selectedOutput = output("case", "prompt-v2");
  assert.equal(status([selectedOutput], [review(selectedOutput.id)], "prompt-v2"), "reviewed");
});

test("does not treat model choice as part of evaluation identity", () => {
  assert.equal(status([output("case", "prompt-v2", "gpt-5")], [], "prompt-v2"), "generated");
});
