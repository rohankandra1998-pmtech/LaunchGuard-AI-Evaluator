import type {
  GeneratedOutput,
  HumanReview,
  PromptEvaluationStatus,
  TestCase
} from "@/lib/types";

const KEY_SEPARATOR = ":";

export function promptEvaluationKey(testCaseId: string, promptVersionId: string) {
  return `${testCaseId}${KEY_SEPARATOR}${promptVersionId}`;
}

export function buildGeneratedOutputMap(generatedOutputs: GeneratedOutput[]) {
  return new Map(
    generatedOutputs
      .filter((output): output is GeneratedOutput & { prompt_version_id: string } => Boolean(output.prompt_version_id))
      .map((output) => [promptEvaluationKey(output.test_case_id, output.prompt_version_id), output])
  );
}

export function buildReviewByGeneratedOutputMap(reviews: HumanReview[]) {
  return new Map(reviews.map((review) => [review.generated_output_id, review]));
}

export function derivePromptEvaluationStatus({
  testCase,
  selectedPromptVersionId,
  generatedOutputsByKey,
  reviewsByGeneratedOutputId,
  hasAnyOutput
}: {
  testCase: Pick<TestCase, "id">;
  selectedPromptVersionId: string;
  generatedOutputsByKey: Map<string, GeneratedOutput>;
  reviewsByGeneratedOutputId: Map<string, HumanReview>;
  hasAnyOutput?: boolean;
}): PromptEvaluationStatus {
  const selectedOutput = selectedPromptVersionId
    ? generatedOutputsByKey.get(promptEvaluationKey(testCase.id, selectedPromptVersionId))
    : undefined;

  if (selectedOutput) {
    return reviewsByGeneratedOutputId.has(selectedOutput.id) ? "reviewed" : "generated";
  }

  const outputExists = hasAnyOutput ?? [...generatedOutputsByKey.values()]
    .some((output) => output.test_case_id === testCase.id);
  return outputExists ? "needs_run" : "draft";
}
