// Short capability tags surfaced as chips on each model card. The picker maps
// these to bilingual labels (ai/app/ModelPicker.tsx) so the registry stays
// language-neutral.
export type ModelTag = "bg-native" | "routes" | "fast" | "multimodal" | "cloud";

export type ModelOption = {
  id: string; // the OpenRouter model id
  label: { bg: string; en: string };
  // The full size/availability note. For downloadable models it's a one-time
  // download size; for unavailable ones it's the reason ("requires MLC build").
  sizeNote: { bg: string; en: string };
  // The bare download size ("~1.1 GB") shown on the Download button + card. Only
  // set for models that can actually load today; omit for unavailable ones.
  size?: { bg: string; en: string };
  // Approximate WebGPU memory the loaded model needs — shown so a user on a
  // weaker machine knows what they're committing to before downloading.
  vramNote?: { bg: string; en: string };
  // One-line "what it's good at", shown under the title on the card.
  advantage: { bg: string; en: string };
  tags?: ModelTag[];
  // Flags the on-brand default once it's loadable — gets a "Recommended" ribbon.
  recommended?: boolean;
  ready: boolean; // false => requires the M0 compile before it can load
  // The only engine is "cloud": a hosted model reached via the Firebase Function
  // proxy (the question is sent to a server). The in-browser WebLLM runtime was
  // removed 2026-11-30; its eval captures stay in fcEval.captures for /evals.
  runtime?: "cloud";
  // May this model SELECT tools (fill routing gaps the rules decline)?
  routes?: boolean;
};

// The public chat exposes one hosted assistant. Historical browser models and
// evaluation captures remain available to development tools, not the picker.
export const MODELS: ModelOption[] = [
  {
    id: "google/gemini-3.5-flash-lite",
    label: { bg: "Gemini 3.5 Flash-Lite", en: "Gemini 3.5 Flash-Lite" },
    sizeNote: { bg: "В облака", en: "Cloud" },
    advantage: {
      bg: "Въпроси и обяснения по данните",
      en: "Questions and explanations grounded in the data",
    },
    ready: true,
    runtime: "cloud",
    routes: true,
  },
];

export const DEFAULT_MODEL_ID = MODELS[0].id;

export const modelById = (id: string): ModelOption | undefined =>
  MODELS.find((m) => m.id === id);
