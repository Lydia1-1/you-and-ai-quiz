// Types for the AI-relationship quiz model.
// Pure data types — no runtime code here.

/** The six independent dimensions. Every score is 0–100 after normalization. */
export type DimId = 'usage' | 'dependence' | 'control' | 'emotion' | 'stance' | 'process';

/** Raw weight per dimension. Scale: -2 … +2. Missing key = the item says nothing about that dimension. */
export type Weights = Partial<Record<DimId, number>>;

export interface Dimension {
  id: DimId;
  name: string;            // e.g. "Usage"
  low: string;             // label for the 0 end, e.g. "Occasional"
  high: string;            // label for the 100 end, e.g. "Everywhere"
  desc: string;            // one-sentence explanation
  levels: { low: string; mid: string; high: string }; // one-line reading for each band
}

export interface Option {
  id: string;              // 'a', 'b', …
  text: string;
  weights: Weights;
}

export interface FixedQuestion {
  id: string;              // 'q1' … 'q10'
  text: string;
  multi: boolean;          // true = select all that apply
  options: Option[];
  optional?: boolean;      // none in the current content (all 10 scene questions are standard)
  /** Short internal label for the scene, e.g. "the short film". Not shown to users. */
  topic: string;
  /** One emoji that illustrates the scene (optional, for the UI). */
  emoji?: string;
}

export interface Family {
  id: string;
  name: string;
  desc: string;
}

export interface RelationType {
  id: string;              // 'commander', …
  name: string;            // "The Commander"
  word: string;            // representative word for the big result badge, e.g. "Helm"
  emoji: string;
  family: string;          // Family.id
  tagline: string;
  description: string;     // the relationship state
  strengths: string[];
  blindSpots: string[];
  reflections: string[];   // reflection points (critical)
  questions: string[];     // open thinking questions
  experiment: string;      // a small thing to try this week
  /** Target position on every dimension (0–100). */
  profile: Record<DimId, number>;
  /** How much each dimension matters when matching this type (default 1). */
  profileWeights: Partial<Record<DimId, number>>;
  /**
   * Categorical cue (mainly how the user answered Q2 "what is AI"). When it matches,
   * the distance to this type is multiplied by SIGNATURE_FACTOR (i.e. pulled closer).
   */
  signature?: Condition;
}

/** Condition used by insights and probe triggers. All listed parts must hold (AND). */
export interface Condition {
  /** Normalized dimension ranges, inclusive. */
  dims?: Partial<Record<DimId, { min?: number; max?: number }>>;
  /** Fixed-question answers: matches if the user picked ANY of the listed options of ANY listed question. */
  anyAnswer?: Record<string, string[]>;
  /** Matches only if this fixed question was NOT answered (e.g. optional q8 switched off). */
  unanswered?: string[];
}

export type InsightKind = 'quadrant' | 'tension' | 'care' | 'note';

export interface InsightRule {
  id: string;
  kind: InsightKind;
  priority: number;        // higher shows first
  when: Condition;
  title: string;
  text: string;
  question?: string;
}

export interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  text: string;
  question?: string;
}

export type FollowupFormat = 'choice' | 'open';

/** A follow-up topic. The AI personalizes the wording; `fallback` is used when the AI is unavailable. */
export interface Probe {
  id: string;
  title: string;           // internal topic name (English)
  intent: string;          // what we want to learn — goes into the AI prompt
  seed: string;            // canonical question, also the fallback question text
  format: FollowupFormat;
  targets: DimId[];
  priority: number;        // higher = asked earlier
  fromBrief: boolean;      // true = one of the branches the project owner specified
  trigger: Condition[];    // fires if ANY condition holds; [] = always eligible
  /** Shown to the user when the trigger is not a specific answer. */
  defaultWhy: string;
  fallbackOptions?: Option[];   // for format 'choice'
  voiceHint: string;
  /** One emoji that illustrates the scene (optional, for the UI). */
  emoji?: string;
}

/** A follow-up question as shown to the user. */
export interface FollowupQuestion {
  id: string;              // 'fu1', 'fu2', … unique within a session
  probeId: string;
  round: number;           // 1-based
  format: FollowupFormat;
  text: string;
  why: string;             // ≤ 40 chars ideally, e.g. 'Because in Q2 you chose "A neutral tool"'
  options?: Option[];      // present when format === 'choice'
  voiceHint: string;
  targets: DimId[];
  source: 'ai' | 'fallback';
  /** One emoji that illustrates the scene (optional, for the UI). */
  emoji?: string;
}

/** AI judgement of a free-text / voice answer. */
export interface TextScore {
  /** -2 … +2, or null when the answer says nothing about the dimension. */
  scores: Partial<Record<DimId, number | null>>;
  confidence: number;      // 0 … 1
  quote?: string;          // short verbatim quote from the user
  summary?: string;        // one-line summary of the stance
  wellbeingFlag?: boolean; // true if the answer suggests serious distress
}

export interface FixedAnswer {
  kind: 'fixed';
  questionId: string;
  optionIds: string[];
}

export interface FollowupAnswer {
  kind: 'followup';
  question: FollowupQuestion;
  optionIds?: string[];    // when the user tapped option(s)
  text?: string;           // voice transcript or typed text
  textScore?: TextScore;   // filled in after AI scoring
  mode?: 'choice' | 'voice' | 'text';
  /** Skipped: counts as no information, and the topic is not asked again. */
  skipped?: boolean;
}

export type Answer = FixedAnswer | FollowupAnswer;

export type Level = 'low' | 'mid' | 'high';

export interface DimScore {
  id: DimId;
  name: string;
  low: string;
  high: string;
  desc: string;
  score: number;           // 0 … 100, integer
  level: Level;
  levelText: string;
  /** 0 … 1 — how much evidence the score rests on. */
  confidence: number;
}

export interface Profile {
  scores: Record<DimId, number>;
  dims: DimScore[];
}

export interface TypeMatch {
  type: RelationType;
  distance: number;        // 0 … 100, lower = closer
  match: number;           // 0 … 100, higher = closer (100 − 1.5 × distance, rounded)
}

export interface QuizResult {
  primary: TypeMatch;
  secondary: TypeMatch;
  ranking: TypeMatch[];
  family: Family;
  dimensions: DimScore[];
  insights: Insight[];
  /** Short verbatim quotes from the user's voice/text answers (for display or the insight prompt). */
  quotes: string[];
  /** True if any scored text answer raised the wellbeing flag — show support resources gently. */
  wellbeingFlag: boolean;
  answeredFollowups: number;
}

export interface FollowupStep {
  probe: Probe;
  /** Ready-to-show question that needs no AI. Use it if the AI call fails or times out. */
  fallback: FollowupQuestion;
  /** Prompt for the AI: personalize this question AND score pending open answers in one call. */
  prompt: string;
  /** Ids of follow-up answers whose text the prompt asks the AI to score. */
  scoringIds: string[];
}

export interface FollowupParse {
  question: FollowupQuestion;
  /** Scores for earlier text answers, keyed by FollowupQuestion.id. */
  scores: Record<string, TextScore>;
  ok: boolean;             // false = AI output unusable, `question` is the fallback
}

export interface PersonalInsight {
  paragraph: string;
  questions: string[];
}

