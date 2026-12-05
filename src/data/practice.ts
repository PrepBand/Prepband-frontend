import { BookOpen, Headphones, Mic2, PenLine, type LucideIcon } from "lucide-react";

export type SkillKey = "listening" | "reading" | "writing" | "speaking";
export type Track = "academic" | "general";

// Shared labels and icons for the four modules (the Practice page that
// first used them was retired on 2026-11-26).

export const SKILL_META: Record<SkillKey, { label: string; icon: LucideIcon; tone: "mint" | "blue" | "peach" | "lilac" }> = {
  listening: { label: "Listening", icon: Headphones, tone: "mint" },
  reading: { label: "Reading", icon: BookOpen, tone: "blue" },
  writing: { label: "Writing", icon: PenLine, tone: "peach" },
  speaking: { label: "Speaking", icon: Mic2, tone: "lilac" },
};

export const SKILL_ORDER: SkillKey[] = ["listening", "reading", "writing", "speaking"];
