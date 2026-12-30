export type LearningMode = "exam_focus" | "deep_mastery";
export type LanguagePreference = "th_en" | "auto";
export type Accent = "indigo" | "cyan" | "emerald" | "amber";

export interface StepFlowVisualSpec {
  type: "step_flow";
  title: string;
  subtitle: string;
  nodes: { id: string; label: string; role: string; icon?: string }[];
  steps: {
    stepNumber: number;
    activeNodeId: string;
    targetNodeId?: string;
    packetLabel?: string;
    title: string;
    description: string;
  }[];
}

export interface CompareMatrixVisualSpec {
  type: "compare_matrix";
  title: string;
  subtitle: string;
  leftItem: { name: string; tagline: string; accent: Accent };
  rightItem: { name: string; tagline: string; accent: Accent };
  dimensions: {
    id: string;
    label: string;
    leftValue: string;
    rightValue: string;
    tradeoffNote: string;
    winner?: "left" | "right" | "tie";
  }[];
}

export interface InteractiveDiagramVisualSpec {
  type: "interactive_diagram";
  title: string;
  subtitle: string;
  layerLabels?: {
    top?: string;
    middle?: string;
    bottom?: string;
  };
  nodes: {
    id: string;
    label: string;
    layer: "top" | "middle" | "bottom";
    summary: string;
    detail: string;
    connectsTo: { targetId: string; relationLabel: string }[];
  }[];
}

export interface TextSummaryVisualSpec {
  type: "text_summary";
  title: string;
  subtitle: string;
  summary: string;
  highlights: string[];
}

export type VisualSpec =
  | StepFlowVisualSpec
  | CompareMatrixVisualSpec
  | InteractiveDiagramVisualSpec
  | TextSummaryVisualSpec;

export interface WorkedExample {
  title: string;
  scenario: string;
  steps: string[];
  result: string;
}

export interface CommonPitfall {
  mistake: string;
  explanation: string;
}

export interface LessonModule {
  id: string;
  title: string;
  sourceSlides: number[];
  estimatedMinutes: number;
  coreContent: { summary: string; keyPoints: string[] };
  extraContent: { gapIdentified: string; explanation: string; analogy?: string };
  detailedExplanation?: string[];
  workedExample?: WorkedExample;
  commonPitfalls?: CommonPitfall[];
  sideQuest?: {
    triggerLabel: string;
    title: string;
    explanation: string;
    takeaway: string;
  };
  visual?: VisualSpec;
}

export interface MultipleChoiceQuestion {
  id: string;
  moduleId: string;
  type: "multiple_choice";
  prompt: string;
  options: { id: string; text: string; explanation: string }[];
  correctOptionId: string;
}

export interface SequenceOrderQuestion {
  id: string;
  moduleId: string;
  type: "sequence_order";
  prompt: string;
  items: { id: string; label: string }[];
  correctOrder: string[];
  explanation: string;
}

export type QuizQuestion = MultipleChoiceQuestion | SequenceOrderQuestion;

export interface LessonPlan {
  id: string;
  lessonTitle: string;
  overview: string;
  detectedLanguage: string;
  mode: LearningMode;
  modules: LessonModule[];
  quizzes: QuizQuestion[];
}

/** Per-question answer record. For MCQ `answer` is the option id; for sequence it's the ordered item ids. */
export interface QuizAnswerState {
  answer: string | string[];
  correct: boolean;
}

export interface QuestionQuizStats {
  questionId: string;
  attempts: number;
  wrongCount: number;
  lastWrongAt: number | null;
  consecutiveCorrectSinceWrong?: number;
  mastered?: boolean;
}

export type WorkspaceView = "study" | "quiz";

export interface LessonCompletenessMeta {
  isComplete: boolean;
  expectedSlidesCount: number;
  loadedSlidesCount: number;
  completedBatches: number;
  totalBatches: number;
  pendingRanges?: { pageStart: number; pageEnd: number }[];
}

export interface StoredWorkspaceState {
  lesson: LessonPlan;
  isDemo: boolean;
  view: WorkspaceView;
  activeModuleIndex: number;
  completedModuleIds: string[];
  quizAnswers: Record<string, QuizAnswerState>;
  quizFinished: boolean;
  quizStats?: Record<string, QuestionQuizStats>;
  telemetry?: LessonPipelineTelemetry;
  completeness?: LessonCompletenessMeta;
}

export interface ApiErrorBody {
  error: string;
  code: string;
  hint?: string;
}

export interface BatchPreviousContext {
  lessonTitle: string;
  coveredModuleTitles: string[];
  detectedLanguage?: string;
}

export interface BatchInfo {
  batchIndex: number;
  totalBatches: number;
  pageStart: number;
  pageEnd: number;
  topicFocus?: string;
}

export interface SlideVisionTelemetry {
  visionSlidesCount: number;
  textOnlySlidesCount: number;
}

export interface SlideOutlineInput {
  page: number;
  snippet: string;
  hasVisuals: boolean;
}

export interface PlannedBatchSpec {
  startSlide: number;
  endSlide: number;
  topicFocus: string;
}

export interface BatchExecutionTelemetry {
  usedModel: string;
  latencyMs: number;
  fallbackCount: number;
  retryCount: number;
  healedIssuesCount: number;
  visionSlidesCount: number;
  textOnlySlidesCount: number;
  inputTokens: number;
  outputTokens: number;
  tokensEstimated?: boolean;
  estimatedCostUsd: number;
}

export interface OutlineExecutionTelemetry {
  usedModel: string;
  latencyMs: number;
  fallbackCount: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface LessonPipelineTelemetry {
  totalLatencyMs: number;
  timeToFirstBatchMs: number;
  outlineLatencyMs?: number;
  modelsUsed: Record<string, number>;
  fallbackCount: number;
  retryCount: number;
  healedIssuesCount: number;
  visionSlidesCount: number;
  textOnlySlidesCount: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  estimatedCostThb: number;
  cacheHit: boolean;
  completedBatches?: number;
  totalBatches?: number;
}

export interface SemanticOutlineResponse {
  globalTitle: string;
  courseOutline: string;
  batches: PlannedBatchSpec[];
  usedModel?: string;
  outlineTelemetry?: OutlineExecutionTelemetry;
}

export interface BackgroundBatchStatus {
  totalBatches: number;
  completedBatches: number;
  activeBatchIndex: number;
  remainingPageStart: number;
  remainingPageEnd: number;
  failedBatches?: number;
  error?: string;
}
