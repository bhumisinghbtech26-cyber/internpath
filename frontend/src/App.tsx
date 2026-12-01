import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  ArrowDownRight,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Compass,
  Database,
  GraduationCap,
  LogIn,
  LogOut,
  MapPin,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { SAMPLE_LISTINGS } from "./data/listings";
import { fitReasons, levelLabel, compareSkills, estimateCommuteNote } from "./lib/fit";
import { fetchListings, mapListingRow, rankListings } from "./lib/search";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import type {
  ApplicationRecord,
  ApplicationStatus,
  InternshipListing,
  StudentProfile,
  WorkspaceView,
} from "./types";

gsap.registerPlugin(useGSAP);

const EMPTY_PROFILE: StudentProfile = {
  fullName: "",
  college: "",
  course: "",
  yearOfStudy: null,
  skills: [],
  city: "",
  homeArea: "",
};

const STATUS_OPTIONS: { value: ApplicationStatus; label: string }[] = [
  { value: "saved", label: "Saved" },
  { value: "applied", label: "Applied" },
  { value: "interview", label: "Interview" },
  { value: "offer", label: "Offer" },
  { value: "completed", label: "Completed" },
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function profileFromRow(row: Record<string, unknown>): StudentProfile {
  return {
    fullName: String(row.full_name ?? ""),
    college: String(row.college ?? ""),
    course: String(row.course ?? ""),
    yearOfStudy: row.year_of_study == null ? null : Number(row.year_of_study),
    skills: Array.isArray(row.skills) ? row.skills.map(String) : [],
    city: String(row.city ?? ""),
    homeArea: String(row.home_area ?? ""),
  };
}

function applicationFromRow(row: Record<string, unknown>): ApplicationRecord {
  return {
    id: String(row.id),
    listingId: String(row.listing_id),
    status: String(row.status ?? "saved") as ApplicationStatus,
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    source: "supabase",
  };
}

function mergeListings(current: InternshipListing[], incoming: InternshipListing[]) {
  const byId = new Map(current.map((listing) => [listing.id, listing]));
  incoming.forEach((listing) => byId.set(listing.id, listing));
  return [...byId.values()];
}

function formatStipend(amount: number | null, currency = "INR") {
  if (amount == null) return "Not listed";
  const value = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount);
  return currency === "INR" ? `₹${value} / month` : `${currency} ${value} / month`;
}

function formatMode(listing: InternshipListing) {
  if (listing.workMode === "onsite") return "On-site";
  return listing.workMode === "hybrid" ? "Hybrid" : "Remote";
}

function FitRing({ score }: { score: number }) {
  const root = useRef<HTMLDivElement>(null);
  const circumference = 176;
  const offset = circumference - (circumference * score) / 100;

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          "[data-fit-ring]",
          { strokeDashoffset: circumference },
          { strokeDashoffset: offset, duration: 0.9, ease: "power2.out" },
        );
      });
      return () => media.revert();
    },
    { scope: root, dependencies: [offset], revertOnUpdate: true },
  );

  return (
    <div className="fit-ring" ref={root}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle className="fit-ring__track" cx="32" cy="32" r="28" />
        <circle
          className="fit-ring__value"
          cx="32"
          cy="32"
          r="28"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          data-fit-ring
        />
      </svg>
      <span className="fit-ring__number">{score}</span>
      <span className="fit-ring__unit">/100</span>
    </div>
  );
}

function App() {
  const appRoot = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<WorkspaceView>("discover");
  const [profile, setProfile] = useState<StudentProfile>(() => readStorage("internpath-profile", EMPTY_PROFILE));
  const [applications, setApplications] = useState<ApplicationRecord[]>(() => readStorage("internpath-applications", []));
  const [listings, setListings] = useState<InternshipListing[]>([]);
  const [query, setQuery] = useState("");
  const [workMode, setWorkMode] = useState<"any" | "remote" | "hybrid" | "onsite">("any");
  const [minimumStipend, setMinimumStipend] = useState("any");
  const [selectedId, setSelectedId] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [dataSource, setDataSource] = useState<"loading" | "demo" | "supabase" | "fallback">(
    isSupabaseConfigured ? "loading" : "demo",
  );
  const [isSearching, setIsSearching] = useState(false);
  const [resultsMotionRevision, setResultsMotionRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState("");
  const [skillDraft, setSkillDraft] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const intro = gsap.timeline({ defaults: { ease: "power2.out" } });
        intro
          .addLabel("page-arrives")
          .from("[data-enter='eyebrow']", { y: 10, autoAlpha: 0, duration: 0.38 }, "page-arrives")
          .from("[data-enter='title']", { y: 22, autoAlpha: 0, duration: 0.58 }, "<0.04")
          .from("[data-enter='lead']", { y: 14, autoAlpha: 0, duration: 0.46 }, "<0.12")
          .from("[data-enter='sample']", { y: 12, autoAlpha: 0, duration: 0.4 }, "<0.06")
          .from("[data-enter='search']", { y: 16, autoAlpha: 0, duration: 0.48 }, "<0.08")
          .from("[data-enter='results']", { y: 12, autoAlpha: 0, duration: 0.4 }, "<0.08");
      });
      return () => media.revert();
    },
    { scope: appRoot },
  );

  const loadAccount = async (userId: string) => {
    if (!supabase) return;
    const [profileResult, applicationResult] = await Promise.all([
      supabase.from("students").select("*").eq("id", userId).maybeSingle(),
      supabase.from("applications").select("id, listing_id, status, updated_at, created_at, listing:listings(id,title,company,description,stipend,currency,duration_weeks,work_mode,city,skills,level,min_year,experience_required,portfolio_required,has_mentorship,beginner_score,source_url,deadline,is_sample,trust_score)").eq("student_id", userId),
    ]);
    if (profileResult.data) {
      const nextProfile = profileFromRow(profileResult.data as Record<string, unknown>);
      setProfile(nextProfile);
      localStorage.setItem("internpath-profile", JSON.stringify(nextProfile));
    }
    if (applicationResult.data) {
      const remoteRecords = (applicationResult.data as Record<string, unknown>[]).map(applicationFromRow);
      const localRecords = readStorage<ApplicationRecord[]>("internpath-applications", [])
        .filter((record) => record.source === "local" && !remoteRecords.some((remote) => remote.listingId === record.listingId));
      const mergedRecords = [...remoteRecords, ...localRecords];
      const joinedListings = (applicationResult.data as Record<string, unknown>[])
        .map((row) => row.listing)
        .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === "object"))
        .map(mapListingRow);
      setListings((current) => mergeListings(current, joinedListings));
      setApplications(mergedRecords);
      localStorage.setItem("internpath-applications", JSON.stringify(mergedRecords));
    }
  };

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session?.user.id) void loadAccount(data.session.user.id);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      const userId = nextSession?.user.id;
      if (userId) window.setTimeout(() => void loadAccount(userId), 0);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const loadListings = async (criteria = { query, workMode, minStipend: minimumStipend === "any" ? null : Number(minimumStipend) }) => {
    setIsSearching(true);
    setNotice("");
    const result = await fetchListings(criteria, profile);
    setListings((current) => mergeListings(current, result.listings));
    setDataSource(result.source);
    if (result.source === "fallback") {
      setNotice("Supabase listings are unavailable. Showing the clearly marked local demo records instead.");
    }
    const ranked = rankListings(result.listings, criteria, profile);
    setSelectedId((current) => ranked.some((listing) => listing.id === current) ? current : ranked[0]?.id ?? "");
    setResultsMotionRevision((current) => current + 1);
    setIsSearching(false);
  };

  useEffect(() => {
    void loadListings({ query: "", workMode: "any", minStipend: null });
    // Initial load intentionally uses the default search once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem("internpath-applications", JSON.stringify(applications));
  }, [applications]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const criteria = useMemo(() => ({
    query,
    workMode,
    minStipend: minimumStipend === "any" ? null : Number(minimumStipend),
  }), [minimumStipend, query, workMode]);
  const results = useMemo(() => rankListings(listings, criteria, profile), [criteria, listings, profile]);
  const selected = results.find((listing) => listing.id === selectedId) ?? results[0] ?? null;
  const selectedMotionKey = view === "discover" ? selected?.id ?? "" : "";

  useGSAP(
    () => {
      if (view !== "discover") return;
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const cards = gsap.utils.toArray<HTMLElement>("[data-result-card]");
        if (!cards.length) return;
        gsap.fromTo(
          cards,
          { y: 16, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.4,
            stagger: 0.045,
            ease: "power2.out",
            clearProps: "transform,opacity,visibility",
          },
        );
      });
      return () => media.revert();
    },
    { scope: appRoot, dependencies: [resultsMotionRevision, view], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (!selectedMotionKey) return;
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const details = gsap.utils.toArray<HTMLElement>("[data-detail-enter]");
        if (!details.length) return;
        gsap.fromTo(
          details,
          { y: 10, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.34,
            stagger: 0.035,
            ease: "power2.out",
            clearProps: "transform,opacity,visibility",
          },
        );
      });
      return () => media.revert();
    },
    { scope: appRoot, dependencies: [selectedMotionKey], revertOnUpdate: true },
  );
  const savedListingIds = useMemo(() => new Set(applications.map((application) => application.listingId)), [applications]);
  const trackedListings = useMemo(() => {
    const byId = new Map(listings.map((listing) => [listing.id, listing]));
    return applications
      .map((application) => ({ application, listing: byId.get(application.listingId) }))
      .filter((item): item is { application: ApplicationRecord; listing: InternshipListing } => Boolean(item.listing));
  }, [applications, listings]);
  const sampleCount = SAMPLE_LISTINGS.length;

  function tell(message: string) {
    setToast(message);
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadListings(criteria);
  }

  async function saveApplication(listing: InternshipListing) {
    const existing = applications.find((item) => item.listingId === listing.id);
    if (existing) {
      setView("applications");
      return;
    }

    let record: ApplicationRecord = {
      id: `local-${crypto.randomUUID()}`,
      listingId: listing.id,
      status: "saved",
      updatedAt: new Date().toISOString(),
      source: "local",
    };

    if (supabase && session?.user.id) {
      const { data, error } = await supabase
        .from("applications")
        .upsert({ student_id: session.user.id, listing_id: listing.id, status: "saved" }, { onConflict: "student_id,listing_id" })
        .select("id, listing_id, status, updated_at, created_at")
        .single();
      if (!error && data) record = applicationFromRow(data as Record<string, unknown>);
      else setNotice("The listing was saved on this device. Supabase did not accept the tracker update.");
    }

    setApplications((current) => [record, ...current]);
    tell(record.source === "supabase" ? "Saved to your Supabase tracker" : "Saved on this device");
  }

  async function changeStatus(record: ApplicationRecord, status: ApplicationStatus) {
    if (record.source === "supabase" && supabase) {
      const { error } = await supabase.from("applications").update({ status }).eq("id", record.id);
      if (error) {
        tell("Status could not sync. Your tracker was left unchanged.");
        return;
      }
    }
    setApplications((current) => current.map((item) => item.id === record.id
      ? { ...item, status, updatedAt: new Date().toISOString() }
      : item));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    localStorage.setItem("internpath-profile", JSON.stringify(profile));
    if (supabase && session?.user.id) {
      const { error } = await supabase.from("students").upsert({
        id: session.user.id,
        full_name: profile.fullName.trim() || null,
        college: profile.college.trim() || null,
        course: profile.course.trim() || null,
        year_of_study: profile.yearOfStudy,
        skills: profile.skills,
        city: profile.city.trim() || null,
        home_area: profile.homeArea.trim() || null,
      });
      if (error) {
        tell("Profile saved on this device. Supabase could not sync it.");
        return;
      }
      tell("Profile saved to Supabase");
      return;
    }
    tell("Profile saved on this device");
  }

  function addSkill(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" && event.key !== ",") return;
    event.preventDefault();
    const next = skillDraft.trim().replace(/,$/, "");
    if (!next || profile.skills.some((skill) => skill.toLowerCase() === next.toLowerCase())) return;
    setProfile((current) => ({ ...current, skills: [...current.skills, next] }));
    setSkillDraft("");
  }

  async function sendSignInLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOtp({
      email: authEmail.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setAuthMessage(error ? "The sign-in link could not be sent. Check the Supabase Auth settings." : "Sign-in link sent. Open it in this browser to connect your tracker.");
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setAuthMessage("Signed out of Supabase.");
  }

  const viewTitle = view === "discover" ? "Discover" : view === "applications" ? "Applications" : "Your profile";

  return (
    <div className="app-shell" ref={appRoot}>
      <aside className="sidebar" aria-label="Workspace navigation">
        <a className="brand" href="#main" onClick={() => setView("discover")}>
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>InternPath</span>
        </a>
        <div className="sidebar__label">Workspace</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={`side-nav__item ${view === "discover" ? "is-active" : ""}`} onClick={() => setView("discover")}>
            <Compass size={18} strokeWidth={1.8} /><span>Discover</span><ArrowRight className="side-nav__arrow" size={15} />
          </button>
          <button className={`side-nav__item ${view === "applications" ? "is-active" : ""}`} onClick={() => setView("applications")}>
            <Briefcase size={18} strokeWidth={1.8} /><span>Applications</span>
            {applications.length > 0 && <span className="nav-count">{applications.length}</span>}
          </button>
          <button className={`side-nav__item ${view === "profile" ? "is-active" : ""}`} onClick={() => setView("profile")}>
            <UserRound size={18} strokeWidth={1.8} /><span>Profile</span>
          </button>
        </nav>
        <div className="sidebar__bottom">
          <div className={`connection-card ${dataSource === "supabase" ? "is-connected" : ""}`}>
            <span className="connection-card__icon"><Database size={17} /></span>
            <div>
              <strong>{dataSource === "supabase" ? "Supabase connected" : "Local workspace"}</strong>
              <span>{dataSource === "supabase" ? "Search is reading your database" : "Your changes stay in this browser"}</span>
            </div>
            <span className="connection-dot" aria-hidden="true" />
          </div>
          <p className="sidebar__footnote">Student workspace · any college</p>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar__left">
            <a className="skip-link" href="#main">Skip to content</a>
            <span className="breadcrumbs">Workspace <span>/</span> {viewTitle}</span>
          </div>
          <div className="topbar__right">
            <span className={`status-pill ${dataSource === "supabase" ? "status-pill--live" : ""}`}>
              <i aria-hidden="true" />
              {dataSource === "loading" ? "Connecting" : dataSource === "supabase" ? "Supabase live" : dataSource === "fallback" ? "Demo data" : "Demo data"}
            </span>
            {session ? (
              <button className="account-chip" onClick={() => setView("profile")}>
                <span className="account-chip__avatar"><UserRound size={15} /></span>
                <span>{profile.fullName || session.user.email || "Student"}</span>
                <ChevronDown size={15} />
              </button>
            ) : (
              <button className="topbar__sign-in" onClick={() => setView("profile")}>
                <LogIn size={15} /> Sign in
              </button>
            )}
          </div>
        </header>

        <main id="main" className="main-content">
          {view === "discover" && (
            <>
              <section className="page-intro" aria-labelledby="page-title">
                <div className="page-intro__copy">
                  <p className="eyebrow" data-enter="eyebrow"><span className="eyebrow__dot" /> INTERNSHIP SEARCH FOR COLLEGE STUDENTS</p>
                  <h1 id="page-title" data-enter="title">Internships for college beginners</h1>
                  <p className="page-intro__lead" data-enter="lead">Search by beginner fit, the skills you can build, and the commute you can manage.</p>
                </div>
                <div className="sample-note" data-enter="sample">
                  <Sparkles size={16} />
                  <span><strong>{sampleCount} demo listings</strong><small>Every sample is marked</small></span>
                </div>
              </section>

              <form className="search-panel" data-enter="search" onSubmit={handleSearch}>
                <div className="search-panel__field">
                  <Search size={20} aria-hidden="true" />
                  <label className="sr-only" htmlFor="internship-query">Search internship listings</label>
                  <input
                    id="internship-query"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Try “remote AI internship, 2 months, above ₹10k”"
                  />
                  {query && <button className="clear-query" type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={16} /></button>}
                </div>
                <button className="button button--primary search-panel__submit" type="submit" disabled={isSearching}>
                  {isSearching ? "Searching" : "Search listings"}<ArrowRight size={16} />
                </button>
                <div className="search-panel__filters">
                  <span className="filter-label"><SlidersHorizontal size={14} /> Filters</span>
                  <label className="select-wrap">
                    <span className="sr-only">Work mode</span>
                    <select value={workMode} onChange={(event) => { setWorkMode(event.target.value as typeof workMode); setResultsMotionRevision((current) => current + 1); }}>
                      <option value="any">Any work mode</option>
                      <option value="remote">Remote</option>
                      <option value="hybrid">Hybrid</option>
                      <option value="onsite">On-site</option>
                    </select><ChevronDown size={14} />
                  </label>
                  <label className="select-wrap">
                    <span className="sr-only">Minimum monthly stipend</span>
                    <select value={minimumStipend} onChange={(event) => { setMinimumStipend(event.target.value); setResultsMotionRevision((current) => current + 1); }}>
                      <option value="any">Any stipend</option>
                      <option value="10000">₹10,000+ / month</option>
                      <option value="15000">₹15,000+ / month</option>
                      <option value="20000">₹20,000+ / month</option>
                    </select><ChevronDown size={14} />
                  </label>
                  <span className="search-panel__hint">Natural language filters work too</span>
                </div>
              </form>

              {notice && <div className="inline-notice" role="status"><CircleHelp size={16} />{notice}</div>}

              <div className="results-heading" data-enter="results">
                <div>
                  <h2>Matching internships <span>{results.length}</span></h2>
                  <p>Ranked by search relevance and beginner fit</p>
                </div>
                <div className="results-heading__right">
                  <span className="sample-legend"><i /> Sample listing</span>
                  <button className="text-action" type="button" onClick={() => { setQuery(""); setWorkMode("any"); setMinimumStipend("any"); void loadListings({ query: "", workMode: "any", minStipend: null }); }}>
                    Clear filters
                  </button>
                </div>
              </div>

              {results.length > 0 ? (
                <section className="discovery-grid" aria-label="Internship search results">
                  <div className="results-list" role="list">
                    {results.map((listing) => (
                      <ListingCard
                        key={listing.id}
                        listing={listing}
                        selected={selected?.id === listing.id}
                        saved={savedListingIds.has(listing.id)}
                        onSelect={() => setSelectedId(listing.id)}
                        onSave={() => void saveApplication(listing)}
                      />
                    ))}
                  </div>
                  {selected && <ListingDetails listing={selected} profile={profile} saved={savedListingIds.has(selected.id)} onSave={() => void saveApplication(selected)} onProfile={() => setView("profile")} />}
                </section>
              ) : (
                <div className="empty-state">
                  <span className="empty-state__icon"><Search size={22} /></span>
                  <h2>No internships match those filters</h2>
                  <p>Try a wider stipend range or remove a work-mode filter.</p>
                  <button className="button button--secondary" onClick={() => { setQuery(""); setWorkMode("any"); setMinimumStipend("any"); void loadListings({ query: "", workMode: "any", minStipend: null }); }}>Show all listings</button>
                </div>
              )}
            </>
          )}

          {view === "applications" && (
            <section className="tracker-view" aria-labelledby="tracker-title">
              <div className="page-intro page-intro--compact">
                <div className="page-intro__copy">
                  <p className="eyebrow"><span className="eyebrow__dot" /> APPLICATION TRACKER</p>
                  <h1 id="tracker-title">Applications, in one place</h1>
                  <p className="page-intro__lead">Move a listing through each stage as you apply and hear back.</p>
                </div>
                <div className="tracker-total"><strong>{applications.length.toString().padStart(2, "0")}</strong><span>tracked roles</span></div>
              </div>
              {notice && <div className="inline-notice" role="status"><CircleHelp size={16} />{notice}</div>}
              {trackedListings.length ? (
                <div className="tracker-board">
                  {STATUS_OPTIONS.map((status) => {
                    const column = trackedListings.filter((item) => item.application.status === status.value);
                    return (
                      <section className="tracker-column" key={status.value} aria-label={`${status.label} internships`}>
                        <header className="tracker-column__head"><h2>{status.label}</h2><span>{column.length.toString().padStart(2, "0")}</span></header>
                        {column.length ? column.map(({ application, listing }) => (
                          <TrackerCard key={application.id} application={application} listing={listing} onStatus={(next) => void changeStatus(application, next)} onOpen={() => { setView("discover"); setSelectedId(listing.id); }} />
                        )) : <p className="tracker-column__empty">No roles here yet</p>}
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state empty-state--wide">
                  <span className="empty-state__icon"><Briefcase size={22} /></span>
                  <h2>Your tracker is ready</h2>
                  <p>Save a listing to keep its status here. Saved items stay in this browser until you connect an account.</p>
                  <button className="button button--primary" onClick={() => setView("discover")}>Find internships <ArrowRight size={16} /></button>
                </div>
              )}
            </section>
          )}

          {view === "profile" && (
            <section className="profile-view" aria-labelledby="profile-title">
              <div className="page-intro page-intro--compact">
                <div className="page-intro__copy">
                  <p className="eyebrow"><span className="eyebrow__dot" /> STUDENT PROFILE</p>
                  <h1 id="profile-title">Set your starting point</h1>
                  <p className="page-intro__lead">Your details help explain skill gaps and year-of-study requirements.</p>
                </div>
                <div className="profile-privacy"><ShieldCheck size={17} /><span>Only your account can read your profile</span></div>
              </div>
              {notice && <div className="inline-notice" role="status"><CircleHelp size={16} />{notice}</div>}
              <div className="profile-layout">
                <form className="profile-form" onSubmit={(event) => void saveProfile(event)}>
                  <div className="form-section-head"><span className="form-section-head__icon"><GraduationCap size={18} /></span><div><h2>Study details</h2><p>College rules remain optional and student-entered.</p></div></div>
                  <div className="field-grid">
                    <label className="field"><span>Name</span><input value={profile.fullName} onChange={(event) => setProfile({ ...profile, fullName: event.target.value })} autoComplete="name" /></label>
                    <label className="field"><span>College</span><input value={profile.college} onChange={(event) => setProfile({ ...profile, college: event.target.value })} autoComplete="organization" /></label>
                    <label className="field"><span>Course</span><input value={profile.course} onChange={(event) => setProfile({ ...profile, course: event.target.value })} placeholder="For example, B.Tech Computer Science" /></label>
                    <label className="field"><span>Year of study</span><span className="select-wrap select-wrap--field"><select value={profile.yearOfStudy ?? ""} onChange={(event) => setProfile({ ...profile, yearOfStudy: event.target.value ? Number(event.target.value) : null })}><option value="">Choose year</option><option value="1">Year 1</option><option value="2">Year 2</option><option value="3">Year 3</option><option value="4">Year 4</option><option value="5">Year 5+</option></select><ChevronDown size={15} /></span></label>
                  </div>
                  <div className="form-divider" />
                  <div className="form-section-head"><span className="form-section-head__icon"><Sparkles size={17} /></span><div><h2>Skills and location</h2><p>Use the skills you can already explain or show.</p></div></div>
                  <label className="field"><span>Your skills</span><input value={skillDraft} onChange={(event) => setSkillDraft(event.target.value)} onKeyDown={addSkill} placeholder="Type a skill, then press Enter" /></label>
                  <div className="editable-skills" aria-label="Skills in profile">
                    {profile.skills.length ? profile.skills.map((skill) => <button type="button" className="editable-skill" key={skill} onClick={() => setProfile({ ...profile, skills: profile.skills.filter((item) => item !== skill) })}>{skill}<X size={13} aria-label={`Remove ${skill}`} /></button>) : <span className="field-hint">Add skills such as Python, SQL, React, or Figma.</span>}
                  </div>
                  <div className="field-grid">
                    <label className="field"><span>City</span><input value={profile.city} onChange={(event) => setProfile({ ...profile, city: event.target.value })} autoComplete="address-level2" /></label>
                    <label className="field"><span>Home area for commute checks</span><input value={profile.homeArea} onChange={(event) => setProfile({ ...profile, homeArea: event.target.value })} placeholder="Optional area or neighborhood" /></label>
                  </div>
                  <div className="form-actions"><button className="button button--primary" type="submit">Save profile <Check size={16} /></button><span>Saved locally unless you sign in to Supabase.</span></div>
                </form>

                <aside className="account-panel">
                  <div className="account-panel__top"><span className="account-panel__icon"><Database size={18} /></span><span className="account-panel__state">{isSupabaseConfigured ? "Database configured" : "Database setup"}</span></div>
                  <h2>{session ? "Your account is connected" : "Keep your profile and tracker"}</h2>
                  <p>{session ? `Signed in as ${session.user.email ?? "your email"}. Your profile and applications can sync to Supabase.` : "Add your Supabase project keys to sync this profile and application tracker across devices."}</p>
                  {!isSupabaseConfigured ? (
                    <div className="setup-steps"><span><i>1</i> Add project URL and publishable key to <code>.env.local</code></span><span><i>2</i> Apply the migration in <code>database/migrations</code></span><span><i>3</i> Run the labeled sample seed</span></div>
                  ) : session ? (
                    <button className="button button--secondary button--full" type="button" onClick={() => void signOut()}><LogOut size={16} /> Sign out</button>
                  ) : (
                    <form className="auth-form" onSubmit={(event) => void sendSignInLink(event)}>
                      <label className="field"><span>Email for sign-in link</span><input type="email" autoComplete="email" required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" /></label>
                      <button className="button button--secondary button--full" type="submit"><Send size={15} /> Send sign-in link</button>
                      {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
                    </form>
                  )}
                  <div className="account-panel__foot"><ShieldCheck size={15} /> Never put a service-role key in the browser.</div>
                </aside>
              </div>
            </section>
          )}
        </main>

        <footer className="app-footer"><span>InternPath · Student workspace</span><span>Listings with a sample badge are fictional demo records.</span></footer>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className={view === "discover" ? "is-active" : ""} onClick={() => setView("discover")}><Compass size={19} /><span>Discover</span></button>
        <button className={view === "applications" ? "is-active" : ""} onClick={() => setView("applications")}><Briefcase size={19} /><span>Tracker</span></button>
        <button className={view === "profile" ? "is-active" : ""} onClick={() => setView("profile")}><UserRound size={19} /><span>Profile</span></button>
      </nav>

      {toast && <div className="toast" role="status"><Check size={16} />{toast}</div>}
    </div>
  );
}

function ListingCard({
  listing,
  selected,
  saved,
  onSelect,
  onSave,
}: {
  listing: InternshipListing;
  selected: boolean;
  saved: boolean;
  onSelect: () => void;
  onSave: () => void;
}) {
  return (
    <article className={`listing-card ${selected ? "is-selected" : ""}`} role="listitem" data-result-card>
      <button className="listing-card__main" type="button" onClick={onSelect} aria-pressed={selected}>
        <div className="listing-card__top">
          <span className={`level-tag level-tag--${listing.level}`}>{levelLabel(listing.level)}</span>
          {listing.isSample && <span className="sample-tag"><i /> Sample data</span>}
          <span className="listing-card__score">{listing.beginnerScore}<small> fit</small></span>
        </div>
        <h3>{listing.title}</h3>
        <p className="listing-card__company">{listing.company}<span>·</span>{listing.city ?? "Location not listed"}</p>
        <div className="listing-card__meta">
          <span><Clock3 size={14} /> {listing.durationWeeks} weeks</span>
          <span><MapPin size={14} /> {formatMode(listing)}</span>
          <span className="listing-card__stipend">{formatStipend(listing.stipend, listing.currency)}</span>
        </div>
        <p className="listing-card__reason">{fitReasons(listing).slice(0, 2).join(" · ")}</p>
      </button>
      <button className={`bookmark-button ${saved ? "is-saved" : ""}`} type="button" aria-label={saved ? `Open tracker for ${listing.title}` : `Save ${listing.title} to tracker`} onClick={onSave}>
        {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
      </button>
    </article>
  );
}

function ListingDetails({
  listing,
  profile,
  saved,
  onSave,
  onProfile,
}: {
  listing: InternshipListing;
  profile: StudentProfile;
  saved: boolean;
  onSave: () => void;
  onProfile: () => void;
}) {
  const { have, learn } = compareSkills(listing, profile);
  const reasons = fitReasons(listing);

  return (
    <aside className="detail-panel" aria-label={`Fit details for ${listing.title}`}>
      <div className="detail-panel__head" data-detail-enter>
        <div>
          <p className="eyebrow">LISTING SNAPSHOT</p>
          <h2>{listing.title}</h2>
        </div>
        <span className={`level-tag level-tag--${listing.level}`}>{levelLabel(listing.level)}</span>
      </div>
      <div className="detail-panel__employer" data-detail-enter><span className="employer-mark"><Briefcase size={17} /></span><div><strong>{listing.company}</strong><span>{listing.isSample ? "Fictional demo listing" : listing.city ?? "Location not listed"}</span></div></div>

      <div className="fit-block" data-detail-enter>
        <div className="fit-block__copy"><span>Beginner fit</span><strong>{listing.beginnerScore >= 70 ? "Good starting point" : listing.beginnerScore >= 45 ? "Some stretch" : "High experience bar"}</strong><small>Estimated from the listing fields</small></div>
        <FitRing score={listing.beginnerScore} />
      </div>

      <div className="detail-facts" data-detail-enter>
        <div><span>Monthly stipend</span><strong>{formatStipend(listing.stipend, listing.currency)}</strong></div>
        <div><span>Duration</span><strong>{listing.durationWeeks} weeks</strong></div>
        <div><span>Work mode</span><strong>{formatMode(listing)}</strong></div>
        <div><span>Minimum year</span><strong>{listing.minYear ? `Year ${listing.minYear}+` : "Open"}</strong></div>
      </div>

      <section className="detail-section" data-detail-enter>
        <h3>Why this fit score</h3>
        <ul className="reason-list">
          {reasons.map((reason) => <li key={reason}><Check size={14} />{reason}</li>)}
          {listing.experienceRequired && <li className="reason-list__caution"><ArrowDownRight size={14} />Prior experience is required</li>}
          {!listing.hasMentorship && <li className="reason-list__caution"><ArrowDownRight size={14} />Mentorship is not listed</li>}
        </ul>
      </section>

      <section className="detail-section detail-section--skills" data-detail-enter>
        <div className="detail-section__title"><h3>Skills to build</h3><span>{learn.length} listed</span></div>
        {profile.skills.length ? (
          <>
            {have.length > 0 && <p className="skill-group-label">In your profile</p>}
            <div className="skill-tags">{have.map((skill) => <span className="skill-tag skill-tag--have" key={skill}><Check size={12} />{skill}</span>)}</div>
            <p className="skill-group-label">Required by this listing</p>
            <div className="skill-tags">{learn.map((skill) => <span className="skill-tag" key={skill}>{skill}</span>)}</div>
          </>
        ) : (
          <div className="profile-prompt"><span><GraduationCap size={16} /></span><p>Add your skills to see what you already have and what to learn.</p><button type="button" onClick={onProfile}>Add profile <ArrowRight size={14} /></button></div>
        )}
      </section>

      <div className="commute-note" data-detail-enter><MapPin size={16} /><span>{estimateCommuteNote(listing, profile)}</span></div>

      <button className={`button ${saved ? "button--saved" : "button--primary"} button--full detail-save`} type="button" onClick={onSave} data-detail-enter>
        {saved ? <><BookmarkCheck size={16} /> Open application tracker</> : <>Save to tracker <ArrowRight size={16} /></>}
      </button>
      <p className="detail-disclaimer">Fit scores use the details shown here. Confirm terms with the employer before applying.</p>
    </aside>
  );
}

function TrackerCard({
  application,
  listing,
  onStatus,
  onOpen,
}: {
  application: ApplicationRecord;
  listing: InternshipListing;
  onStatus: (status: ApplicationStatus) => void;
  onOpen: () => void;
}) {
  return (
    <article className="tracker-card">
      <button className="tracker-card__open" onClick={onOpen}>
        <span className="tracker-card__top"><span className={`level-tag level-tag--${listing.level}`}>{levelLabel(listing.level)}</span>{listing.isSample && <span className="sample-tag"><i /> Sample</span>}</span>
        <strong>{listing.title}</strong>
        <span className="tracker-card__company">{listing.company} · {listing.city ?? "Remote"}</span>
      </button>
      <div className="tracker-card__foot">
        <span><Clock3 size={13} /> {listing.durationWeeks} weeks</span>
        <label className="status-select"><span className="sr-only">Application status for {listing.title}</span><select value={application.status} onChange={(event) => onStatus(event.target.value as ApplicationStatus)}>{STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown size={13} /></label>
      </div>
    </article>
  );
}

export default App;
