export type WorkMode = "remote" | "hybrid" | "onsite";
export type InternshipLevel = "beginner" | "stretch" | "advanced";
export type ApplicationStatus = "saved" | "applied" | "interview" | "offer" | "completed";
export type WorkspaceView = "discover" | "applications" | "profile";

export interface InternshipListing {
  id: string;
  title: string;
  company: string;
  description: string;
  stipend: number | null;
  currency: string;
  durationWeeks: number;
  workMode: WorkMode;
  city: string | null;
  skills: string[];
  level: InternshipLevel;
  minYear: number | null;
  experienceRequired: boolean;
  portfolioRequired: boolean;
  hasMentorship: boolean;
  beginnerScore: number;
  relevanceScore?: number;
  sourceUrl: string | null;
  deadline: string | null;
  isSample: boolean;
  trustScore: number | null;
}

export interface StudentProfile {
  fullName: string;
  college: string;
  course: string;
  yearOfStudy: number | null;
  skills: string[];
  city: string;
  homeArea: string;
}

export interface ApplicationRecord {
  id: string;
  listingId: string;
  status: ApplicationStatus;
  updatedAt: string;
  source: "local" | "supabase";
}
