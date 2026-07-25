import assert from "node:assert/strict";
import test from "node:test";
import { deriveProjectOverviewState, formatRuntimeVariable } from "./project-overview.ts";

const activePrompt = [{ is_active: true, version_number: 2 }];
const criteriaCount = 3;

function testCase(id: string, hasOutput = false) {
  return { id, generated_ai_output: hasOutput ? `Output ${id}` : null };
}

test("handles projects without prompt versions or an active prompt", () => {
  const state = deriveProjectOverviewState({
    criteriaCount,
    promptVersions: [],
    reviews: [],
    testCases: [testCase("one")]
  });

  assert.equal(state.activePrompt, null);
  assert.equal(state.progress.action, "prompt-versions");
  assert.equal(state.recommendation.action, "prompt-versions");
});

test("prioritizes missing evaluation criteria", () => {
  const state = deriveProjectOverviewState({
    criteriaCount: 0,
    promptVersions: activePrompt,
    reviews: [],
    testCases: [testCase("one", true)]
  });

  assert.equal(state.progress.action, "evaluation-criteria");
  assert.equal(state.recommendation.action, "evaluation-criteria");
});

test("guides empty projects to add test cases", () => {
  const state = deriveProjectOverviewState({
    criteriaCount,
    promptVersions: activePrompt,
    reviews: [],
    testCases: []
  });

  assert.equal(state.totalTestCases, 0);
  assert.equal(state.completionPercentage, 0);
  assert.equal(state.progress.action, "add-test-cases");
  assert.equal(state.recommendation.action, "add-test-cases");
});

test("guides projects with no reviewable outputs to run outputs", () => {
  const state = deriveProjectOverviewState({
    criteriaCount,
    promptVersions: activePrompt,
    reviews: [],
    testCases: [testCase("one"), testCase("two")]
  });

  assert.equal(state.outputCount, 0);
  assert.equal(state.progress.action, "run-outputs");
  assert.equal(state.recommendation.action, "run-outputs");
});

test("derives partially reviewed progress from unique review records", () => {
  const state = deriveProjectOverviewState({
    criteriaCount,
    promptVersions: activePrompt,
    reviews: [{ test_case_id: "one" }, { test_case_id: "one" }],
    testCases: [testCase("one", true), testCase("two", true), testCase("three", true)]
  });

  assert.equal(state.reviewedCount, 1);
  assert.equal(state.remainingCount, 2);
  assert.equal(state.completionPercentage, 33);
  assert.equal(state.readyToReviewCount, 2);
  assert.equal(state.progress.action, "continue-review");
});

test("recognizes a fully reviewed dataset", () => {
  const state = deriveProjectOverviewState({
    criteriaCount,
    promptVersions: activePrompt,
    reviews: [{ test_case_id: "one" }, { test_case_id: "two" }],
    testCases: [testCase("one", true), testCase("two", true)]
  });

  assert.equal(state.completionPercentage, 100);
  assert.equal(state.progress.action, "error-analysis");
  assert.equal(state.recommendation.action, "error-analysis");
});

test("ignores review records that do not belong to the loaded dataset", () => {
  const state = deriveProjectOverviewState({
    criteriaCount,
    promptVersions: activePrompt,
    reviews: [{ test_case_id: "removed" }],
    testCases: [testCase("one", true)]
  });

  assert.equal(state.reviewedCount, 0);
  assert.equal(state.completionPercentage, 0);
});

test("formats runtime variables without adding duplicate braces", () => {
  assert.equal(formatRuntimeVariable("product_information"), "{{product_information}}");
  assert.equal(formatRuntimeVariable("{policy_information}"), "{{policy_information}}");
  assert.equal(formatRuntimeVariable("{{customer_name}}"), "{{customer_name}}");
});
