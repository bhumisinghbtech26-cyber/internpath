import type { InternshipLevel, InternshipListing, StudentProfile } from "../types";

export function beginnerScore(listing: Pick<InternshipListing, "level" | "minYear" | "experienceRequired" | "portfolioRequired" | "hasMentorship">) {
  let score = 72;
  if (listing.level === "beginner") score += 8;
  if (listing.level === "stretch") score -= 12;
  if (listing.level === "advanced") score -= 30;
  if (listing.experienceRequired) score -= 20;
  if (listing.portfolioRequired) score -= 12;
  if (listing.hasMentorship) score += 8;
  if (listing.minYear && listing.minYear > 1) score -= (listing.minYear - 1) * 6;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function levelLabel(level: InternshipLevel) {
  if (level === "beginner") return "Beginner-friendly";
  if (level === "stretch") return "Stretch";
  return "Advanced";
}

export function compareSkills(listing: InternshipListing, profile: StudentProfile) {
  const known = new Set(profile.skills.map((skill) => skill.trim().toLowerCase()));
  const have = listing.skills.filter((skill) => known.has(skill.toLowerCase()));
  const learn = listing.skills.filter((skill) => !known.has(skill.toLowerCase()));
  return { have, learn };
}

export function fitReasons(listing: InternshipListing) {
  const reasons: string[] = [];
  if (!listing.experienceRequired) reasons.push("Prior experience is not listed");
  if (listing.hasMentorship) reasons.push("Mentorship is listed");
  if (listing.portfolioRequired) reasons.push("A portfolio is requested");
  if (listing.minYear) reasons.push(`Open to students in year ${listing.minYear}+`);
  return reasons.slice(0, 3);
}

export function estimateCommuteNote(listing: InternshipListing, profile: StudentProfile) {
  if (listing.workMode === "remote") return "Remote role · no daily commute listed";
  if (!profile.city || !profile.homeArea) return "Add your city and home area to check travel fit";
  if (listing.city && listing.city.toLowerCase() !== profile.city.toLowerCase()) {
    return `Based in ${listing.city} · outside your selected city`;
  }
  return "Local role · travel time needs verified distance and traffic data";
}
