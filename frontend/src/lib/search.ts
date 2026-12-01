import { SAMPLE_LISTINGS } from "../data/listings";
import type { InternshipListing, StudentProfile, WorkMode } from "../types";
import { beginnerScore } from "./fit";
import { supabase } from "./supabase";

export interface SearchCriteria {
  query: string;
  workMode: WorkMode | "any";
  minStipend: number | null;
}

interface ParsedSearch {
  topic: string;
  workMode: WorkMode | null;
  minStipend: number | null;
  durationWeeks: number | null;
}

function parseNaturalSearch(query: string): ParsedSearch {
  let text = query.trim();
  let minStipend: number | null = null;
  let durationWeeks: number | null = null;
  let workMode: WorkMode | null = null;

  const amount = text.match(/(?:above|over|at\s+least|min(?:imum)?|>=)\s*₹?\s*([\d,]+)\s*(k|thousand)?/i)
    ?? text.match(/₹\s*([\d,]+)\s*(k|thousand)?/i);
  if (amount) {
    const base = Number(amount[1].replaceAll(",", ""));
    minStipend = amount[2] ? base * 1000 : base;
    text = text.replace(amount[0], " ");
  }

  const duration = text.match(/(\d+)\s*(months?|mos?|weeks?|wks?)/i);
  if (duration) {
    const amountValue = Number(duration[1]);
    durationWeeks = /month|mo/i.test(duration[2]) ? amountValue * 4 : amountValue;
    text = text.replace(duration[0], " ");
  }

  if (/\b(remote|work\s+from\s+home)\b/i.test(text)) workMode = "remote";
  else if (/\bhybrid\b/i.test(text)) workMode = "hybrid";
  else if (/\b(on[- ]?site|in[- ]person)\b/i.test(text)) workMode = "onsite";

  text = text
    .replace(/\b(remote|work\s+from\s+home|hybrid|on[- ]?site|in[- ]person)\b/gi, " ")
    .replace(/\b(internships?|roles?|jobs?|stipend|months?|mos?|weeks?|wks?|above|over|at\s+least|minimum|min)\b/gi, " ")
    .replace(/[₹,]/g, " ")
    .replace(/\b\d+(?:\.\d+)?\s*k?\b/gi, " ")
    .replace(/[^a-zA-Z0-9+.#\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return { topic: text, workMode, minStipend, durationWeeks };
}

export function mapListingRow(row: Record<string, unknown>): InternshipListing {
  return {
    id: String(row.id),
    title: String(row.title ?? "Internship"),
    company: String(row.company ?? "Employer not listed"),
    description: String(row.description ?? ""),
    stipend: row.stipend == null ? null : Number(row.stipend),
    currency: String(row.currency ?? "INR"),
    durationWeeks: Number(row.duration_weeks ?? 0),
    workMode: String(row.work_mode ?? "remote") as WorkMode,
    city: row.city == null ? null : String(row.city),
    skills: Array.isArray(row.skills) ? row.skills.map(String) : [],
    level: String(row.level ?? "stretch") as InternshipListing["level"],
    minYear: row.min_year == null ? null : Number(row.min_year),
    experienceRequired: Boolean(row.experience_required),
    portfolioRequired: Boolean(row.portfolio_required),
    hasMentorship: Boolean(row.has_mentorship),
    beginnerScore: row.beginner_score == null
      ? beginnerScore({
          level: String(row.level ?? "stretch") as InternshipListing["level"],
          minYear: row.min_year == null ? null : Number(row.min_year),
          experienceRequired: Boolean(row.experience_required),
          portfolioRequired: Boolean(row.portfolio_required),
          hasMentorship: Boolean(row.has_mentorship),
        })
      : Number(row.beginner_score),
    relevanceScore: row.relevance_score == null ? undefined : Number(row.relevance_score),
    sourceUrl: row.source_url == null ? null : String(row.source_url),
    deadline: row.deadline == null ? null : String(row.deadline),
    isSample: Boolean(row.is_sample),
    trustScore: row.trust_score == null ? null : Number(row.trust_score),
  };
}

export function rankListings(listings: InternshipListing[], criteria: SearchCriteria, profile: StudentProfile) {
  const parsed = parseNaturalSearch(criteria.query);
  const mode = criteria.workMode === "any" ? parsed.workMode : criteria.workMode;
  const minimum = criteria.minStipend ?? parsed.minStipend;
  const topicWords = parsed.topic.toLowerCase().split(/\s+/).filter(Boolean);

  return listings
    .map((listing) => {
      const haystack = [listing.title, listing.company, listing.description, listing.city ?? "", ...listing.skills]
        .join(" ")
        .toLowerCase();
      const matches = topicWords.filter((word) => haystack.includes(word)).length;
      const textScore = topicWords.length ? matches / topicWords.length : 0.45;
      const modeMatch = !mode || listing.workMode === mode;
      const stipendMatch = minimum == null || (listing.stipend ?? 0) >= minimum;
      const durationMatch = parsed.durationWeeks == null || listing.durationWeeks === parsed.durationWeeks;
      const yearMatch = !profile.yearOfStudy || !listing.minYear || profile.yearOfStudy >= listing.minYear;
      return {
        listing,
        score: listing.relevanceScore == null
          ? textScore * 100 + listing.beginnerScore * 0.35 + (yearMatch ? 5 : -25)
          : listing.relevanceScore * 100 + (yearMatch ? 0 : -25),
        include: modeMatch && stipendMatch && durationMatch && yearMatch && (topicWords.length === 0 || matches > 0),
      };
    })
    .filter((item) => item.include)
    .sort((left, right) => right.score - left.score)
    .map((item) => item.listing);
}

export async function fetchListings(criteria: SearchCriteria, profile: StudentProfile) {
  const parsed = parseNaturalSearch(criteria.query);
  const workMode = criteria.workMode === "any" ? parsed.workMode : criteria.workMode;
  const minStipend = criteria.minStipend ?? parsed.minStipend;

  if (!supabase) {
    return { listings: SAMPLE_LISTINGS, source: "demo" as const };
  }

  try {
    const { data, error } = await supabase.rpc("search_internships", {
      search_text: parsed.topic || null,
      work_mode_filter: workMode,
      min_stipend: minStipend,
      min_duration_weeks: parsed.durationWeeks,
      max_duration_weeks: parsed.durationWeeks,
      student_year: profile.yearOfStudy,
      student_city: profile.city || null,
      student_skills: profile.skills,
      result_limit: 60,
    });

    if (error || !data) {
      return { listings: SAMPLE_LISTINGS, source: "fallback" as const };
    }

    const hasFilter = Boolean(parsed.topic || workMode || minStipend != null || parsed.durationWeeks != null || profile.yearOfStudy);
    if (data.length === 0 && !hasFilter) {
      return { listings: SAMPLE_LISTINGS, source: "fallback" as const };
    }

    return {
      listings: (data as unknown as Record<string, unknown>[]).map(mapListingRow),
      source: "supabase" as const,
    };
  } catch {
    return { listings: SAMPLE_LISTINGS, source: "fallback" as const };
  }
}
