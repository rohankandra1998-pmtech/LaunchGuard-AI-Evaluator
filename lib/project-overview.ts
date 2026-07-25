export type ProjectOverviewAction =
  | "prompt-versions"
  | "evaluation-criteria"
  | "add-test-cases"
  | "run-outputs"
  | "continue-review"
  | "error-analysis";

type PromptSummary = {
  is_active: boolean;
  version_number: number;
};

type TestCaseSummary = {
  generated_ai_output: string | null;
  id: string;
};

type ReviewSummary = {
  test_case_id: string;
};

export type ProjectOverviewInput = {
  criteriaCount: number;
  promptVersions: PromptSummary[];
  reviews: ReviewSummary[];
  testCases: TestCaseSummary[];
};

export type ProjectOverviewState = {
  activePrompt: PromptSummary | null;
  completionPercentage: number;
  outputCount: number;
  progress: {
    action: ProjectOverviewAction;
    actionLabel: string;
    detail: string;
    title: string;
  };
  readyToReviewCount: number;
  recommendation: {
    action: ProjectOverviewAction;
    actionLabel: string;
    description: string;
    title: string;
  };
  remainingCount: number;
  reviewedCount: number;
  totalTestCases: number;
};

function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatRuntimeVariable(variable: string) {
  const trimmed = variable.trim();
  const doubleBraced = trimmed.match(/^\{\{\s*(.*?)\s*\}\}$/);
  const singleBraced = trimmed.match(/^\{\s*(.*?)\s*\}$/);
  const key = doubleBraced?.[1] ?? singleBraced?.[1] ?? trimmed;
  return `{{${key}}}`;
}

export function deriveProjectOverviewState({
  criteriaCount,
  promptVersions,
  reviews,
  testCases
}: ProjectOverviewInput): ProjectOverviewState {
  const activePrompt = promptVersions.find((prompt) => prompt.is_active) ?? null;
  const testCaseIds = new Set(testCases.map((testCase) => testCase.id));
  const reviewedIds = new Set(
    reviews
      .map((review) => review.test_case_id)
      .filter((testCaseId) => testCaseIds.has(testCaseId))
  );
  const outputIds = new Set(
    testCases
      .filter((testCase) => Boolean(testCase.generated_ai_output?.trim()))
      .map((testCase) => testCase.id)
  );
  const totalTestCases = testCases.length;
  const reviewedCount = Math.min(reviewedIds.size, totalTestCases);
  const remainingCount = Math.max(totalTestCases - reviewedCount, 0);
  const readyToReviewCount = [...outputIds].filter((testCaseId) => !reviewedIds.has(testCaseId)).length;
  const completionPercentage = totalTestCases
    ? Math.min(100, Math.max(0, Math.round((reviewedCount / totalTestCases) * 100)))
    : 0;

  let progress: ProjectOverviewState["progress"];
  if (!totalTestCases) {
    progress = {
      action: "add-test-cases",
      actionLabel: "Add test cases",
      detail: "Create a golden dataset before running and reviewing AI outputs.",
      title: "Build your golden dataset"
    };
  } else if (!activePrompt) {
    progress = {
      action: "prompt-versions",
      actionLabel: "Choose prompt version",
      detail: `${countLabel(totalTestCases, "test case")} waiting for an active prompt.`,
      title: "Activate a prompt to continue"
    };
  } else if (!outputIds.size) {
    progress = {
      action: "run-outputs",
      actionLabel: "Run AI Outputs",
      detail: `${countLabel(totalTestCases, "test case")} ready for an AI response.`,
      title: "Ready to generate AI outputs"
    };
  } else if (!criteriaCount && readyToReviewCount) {
    progress = {
      action: "evaluation-criteria",
      actionLabel: "Add criteria",
      detail: `Define a rubric before reviewing ${countLabel(readyToReviewCount, "output")}.`,
      title: "Define review criteria"
    };
  } else if (reviewedCount === totalTestCases) {
    progress = {
      action: "error-analysis",
      actionLabel: "Open Error Analysis",
      detail: `All ${countLabel(totalTestCases, "test case")} reviewed and ready for deeper analysis.`,
      title: "Review complete"
    };
  } else if (readyToReviewCount) {
    progress = {
      action: "continue-review",
      actionLabel: "Continue Review",
      detail: `${countLabel(reviewedCount, "test case")} reviewed; ${countLabel(remainingCount, "case")} remaining.`,
      title: reviewedCount ? "Almost ready for error analysis" : "AI outputs are ready for review"
    };
  } else {
    progress = {
      action: "run-outputs",
      actionLabel: "Run remaining outputs",
      detail: `${countLabel(remainingCount, "test case")} still need a fresh AI output.`,
      title: "Run the remaining test cases"
    };
  }

  let recommendation: ProjectOverviewState["recommendation"];
  if (!criteriaCount) {
    recommendation = {
      action: "evaluation-criteria",
      actionLabel: "Add Evaluation Criteria",
      description: "Define the standards reviewers will use to score AI responses consistently.",
      title: "Build your evaluation rubric"
    };
  } else if (!totalTestCases) {
    recommendation = {
      action: "add-test-cases",
      actionLabel: "Add test cases",
      description: "Create representative inputs so you can generate outputs and start evaluating behavior.",
      title: "Create your golden dataset"
    };
  } else if (!activePrompt) {
    recommendation = {
      action: "prompt-versions",
      actionLabel: "Choose prompt version",
      description: "Activate a prompt version before generating new AI outputs for this project.",
      title: "Activate a prompt"
    };
  } else if (!outputIds.size) {
    recommendation = {
      action: "run-outputs",
      actionLabel: "Run new outputs",
      description: "Generate AI responses for the current dataset so reviewers can evaluate them.",
      title: "Run your first evaluation"
    };
  } else if (readyToReviewCount) {
    recommendation = {
      action: "continue-review",
      actionLabel: "Continue Review",
      description: reviewedCount
        ? `Review ${countLabel(remainingCount, "remaining case")} to unlock complete error analysis.`
        : `Review ${countLabel(readyToReviewCount, "ready output")} to start building evaluation evidence.`,
      title: "Complete human review"
    };
  } else if (reviewedCount === totalTestCases) {
    recommendation = {
      action: "error-analysis",
      actionLabel: "Open Error Analysis",
      description: "Analyze reviewed failures, identify patterns, and plan the next prompt improvement.",
      title: "Turn review evidence into insights"
    };
  } else {
    recommendation = {
      action: "run-outputs",
      actionLabel: "Run new outputs",
      description: "Generate fresh responses for the remaining test cases before continuing review.",
      title: "Finish generating outputs"
    };
  }

  return {
    activePrompt,
    completionPercentage,
    outputCount: outputIds.size,
    progress,
    readyToReviewCount,
    recommendation,
    remainingCount,
    reviewedCount,
    totalTestCases
  };
}
