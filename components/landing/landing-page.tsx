import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Boxes,
  CircleUserRound,
  Clock3,
  Database,
  ExternalLink,
  FileChartColumn,
  FileText,
  FolderKanban,
  GitBranch,
  ListChecks,
  Play,
  Rocket,
  SearchCheck,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const landingContainer =
  "mx-auto w-full max-w-[1240px] px-5 sm:px-7 min-[1450px]:max-w-[1450px]";

const capabilities: { label: string; icon: LucideIcon }[] = [
  { label: "Golden datasets", icon: Database },
  { label: "Evaluation criteria", icon: ListChecks },
  { label: "Structured review", icon: ShieldCheck },
  { label: "Error analysis", icon: BarChart3 },
  { label: "Prompt versioning", icon: GitBranch },
  { label: "Collaborative QA", icon: UsersRound },
];

const coreFeatures: { title: string; body: string; icon: LucideIcon }[] = [
  {
    title: "Build reliable test coverage",
    body: "Create reusable test cases with variables, ground truth, and expected behavior to cover real-world scenarios.",
    icon: Database,
  },
  {
    title: "Review outputs consistently",
    body: "Score AI responses against shared criteria with full context, notes, and rationale.",
    icon: ShieldCheck,
  },
  {
    title: "Turn failures into better prompts",
    body: "Identify patterns, understand root causes, and draft improved prompts that measurably increase quality.",
    icon: TrendingUp,
  },
];

const steps: { title: string; body: string; icon: LucideIcon }[] = [
  { title: "Create project", body: "Define the prompt, goals, and evaluation criteria.", icon: FolderKanban },
  { title: "Build dataset", body: "Add or import examples and define expected outcomes.", icon: Database },
  { title: "Run outputs", body: "Generate model outputs across your dataset.", icon: Play },
  { title: "Human review", body: "Review, score, and annotate with context and feedback.", icon: CircleUserRound },
  { title: "Improve prompt", body: "Analyze results and ship a better prompt version.", icon: Rocket },
];

const reasons: { title: string; body: string; icon: LucideIcon }[] = [
  {
    title: "Evaluate AI systematically",
    body: "Bring prompts, evaluation criteria, test cases, generated outputs, and human reviews into one structured workflow instead of managing evaluations across scattered tools and spreadsheets.",
    icon: Target,
  },
  {
    title: "Understand why outputs fail",
    body: "Turn reviewed failures into clear error patterns and actionable insights, so your team can identify what is going wrong—not just see that a score went down.",
    icon: SearchCheck,
  },
  {
    title: "Improve prompts with confidence",
    body: "Use evidence from real evaluations to create, compare, and version better prompts—building a repeatable improvement loop instead of relying on guesswork.",
    icon: TrendingUp,
  },
];

const errorThemes = [
  { label: "Missing constraints", value: 32 },
  { label: "Hallucination", value: 28 },
  { label: "Incorrect format", value: 17 },
  { label: "Incomplete response", value: 12 },
  { label: "Other", value: 11 },
];

function Brand() {
  return (
    <Link
      href="/"
      className="focus-ring inline-flex min-h-11 items-center gap-3 rounded-lg pr-2 text-lg font-semibold tracking-[-0.02em] text-guard-ink"
      aria-label="LaunchGuard home"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-guard-primaryLine bg-white text-guard-primary shadow-sm">
        <ShieldCheck aria-hidden="true" className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span>LaunchGuard</span>
    </Link>
  );
}

function PreviewLink({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-guard-primary">
      {children}
      <ArrowRight aria-hidden="true" className="h-2.5 w-2.5" />
    </span>
  );
}

function ProductPreview() {
  const railIcons = [Boxes, FileText, Play, UsersRound, BarChart3];

  return (
    <div
      className="relative min-w-0 overflow-hidden rounded-xl border border-guard-line bg-white p-2.5 shadow-floating sm:p-3"
      aria-label="Static preview of the Community Prompt Lab evaluation dashboard"
    >
      <div className="grid min-w-[520px] grid-cols-[44px_minmax(0,1fr)] gap-3 max-sm:origin-top-left max-sm:scale-[0.61] max-sm:[width:164%]">
        <aside aria-label="Preview navigation" className="flex flex-col items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-guard-primarySoft text-guard-primary">
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
          </span>
          {railIcons.map((Icon, index) => (
            <span
              key={Icon.displayName ?? index}
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${index === 0 ? "bg-guard-primarySoft text-guard-primary" : "text-guard-muted"}`}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
            </span>
          ))}
          <span className="mt-auto flex h-9 w-9 items-center justify-center text-guard-muted">
            <Settings aria-hidden="true" className="h-4 w-4" />
          </span>
        </aside>

        <div className="min-w-0">
          <div className="flex h-10 items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-guard-ink">Community Prompt Lab</h2>
              <span className="rounded-full bg-guard-primarySoft px-2 py-0.5 text-[8px] font-semibold text-guard-primary">Active</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center">
                {["RK", "MJ", "AL", "TS"].map((initials, index) => (
                  <span
                    key={initials}
                    className="-ml-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-guard-primaryLine to-guard-primary text-[6px] font-bold text-white first:ml-0"
                    style={{ opacity: 1 - index * 0.08 }}
                    aria-hidden="true"
                  >
                    {initials}
                  </span>
                ))}
                <span className="ml-1 text-[8px] font-semibold text-guard-primary">+18</span>
              </div>
              <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-guard-line px-3 text-[8px] font-semibold text-guard-primary">
                Open project
                <ExternalLink aria-hidden="true" className="h-2.5 w-2.5" />
              </span>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <article className="min-h-[128px] rounded-lg border border-guard-line p-3 shadow-sm">
              <h3 className="text-[9px] font-semibold text-guard-ink">Latest evaluation score</h3>
              <div className="mt-2 flex items-center justify-around gap-3">
                <div
                  className="score-ring flex h-[78px] w-[78px] shrink-0 items-center justify-center rounded-full"
                  role="img"
                  aria-label="Evaluation score: 78 out of 100"
                >
                  <div className="flex h-[62px] w-[62px] flex-col items-center justify-center rounded-full bg-white">
                    <span className="text-xl font-semibold text-guard-ink">78</span>
                    <span className="text-[8px] text-guard-muted">/100</span>
                  </div>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[9px] font-semibold text-guard-green">
                    <TrendingUp aria-hidden="true" className="h-3 w-3" /> +12 pts
                  </p>
                  <p className="mt-1 text-[7px] text-guard-muted">vs previous run</p>
                  <p className="mt-3 text-[7px] text-guard-muted">Run on May 12, 2024</p>
                  <span className="mt-1 block"><PreviewLink>View report</PreviewLink></span>
                </div>
              </div>
            </article>

            <article className="min-h-[128px] rounded-lg border border-guard-line p-3 shadow-sm">
              <h3 className="text-[9px] font-semibold text-guard-ink">Failed cases</h3>
              <p className="mt-5 text-xl font-medium text-guard-red">
                43 <span className="text-[9px] text-guard-muted">of 275</span>
              </p>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-label="43 failed cases out of 275">
                <div className="h-full w-[27%] rounded-full bg-guard-red" />
              </div>
              <div className="mt-4 text-right"><PreviewLink>View all</PreviewLink></div>
            </article>

            <article className="min-h-[132px] rounded-lg border border-guard-line p-3 shadow-sm">
              <h3 className="text-[9px] font-semibold text-guard-ink">Top error themes</h3>
              <div className="mt-2 space-y-1.5">
                {errorThemes.map((theme) => (
                  <div key={theme.label} className="grid grid-cols-[92px_1fr_24px] items-center gap-2 text-[7px]">
                    <span className="text-guard-muted">{theme.label}</span>
                    <span className="h-1 rounded-full bg-guard-primarySoft">
                      <span className="block h-full rounded-full bg-guard-primary" style={{ width: `${(theme.value / 32) * 100}%` }} />
                    </span>
                    <span className="text-right text-guard-muted">{theme.value}%</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-right"><PreviewLink>View analysis</PreviewLink></div>
            </article>

            <article className="min-h-[132px] rounded-lg border border-guard-line p-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-[9px] font-semibold text-guard-ink">Prompt vNext ready</h3>
                <span className="rounded-full bg-guard-greenSoft px-2 py-0.5 text-[7px] font-medium text-guard-green">Ready for review</span>
              </div>
              <div className="mt-3 flex gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[9px] font-semibold text-guard-ink">vNext (v5)</p>
                  <p className="mt-1 text-[7px] leading-3 text-guard-muted">Tightened instructions around tool use and added explicit constraints for edge cases.</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-guard-primarySoft text-guard-primary">
                  <Bot aria-hidden="true" className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-guard-green">+18.6 pts</p>
                  <p className="text-[7px] text-guard-muted">Projected lift</p>
                </div>
                <span className="inline-flex h-7 items-center gap-1 rounded-md bg-guard-primary px-3 text-[8px] font-semibold text-white">
                  Review prompt <ArrowRight aria-hidden="true" className="h-2.5 w-2.5" />
                </span>
              </div>
            </article>
          </div>

          <dl className="mt-2.5 grid grid-cols-[1.1fr_0.8fr_0.8fr_1.4fr] rounded-lg border border-guard-line px-3 py-2 shadow-sm">
            {[
              { icon: FileChartColumn, label: "Dataset", value: "Support Bot v2" },
              { icon: ListChecks, label: "Examples", value: "275" },
              { icon: UsersRound, label: "Reviewers", value: "24" },
              { icon: Clock3, label: "Last updated", value: "May 12, 2024, 3:24 PM" },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-2">
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-guard-muted" />
                <div>
                  <dt className="text-[7px] text-guard-muted">{label}</dt>
                  <dd className="mt-0.5 text-[7px] font-medium text-guard-text">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}

function IconCard({
  title,
  body,
  icon: Icon,
  roomy = false,
}: {
  title: string;
  body: string;
  icon: LucideIcon;
  roomy?: boolean;
}) {
  return (
    <article className={`flex h-full gap-4 rounded-xl border border-guard-line bg-white shadow-card ${roomy ? "p-5" : "p-4"}`}>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-guard-primarySoft text-guard-primary">
        <Icon aria-hidden="true" className="h-6 w-6" strokeWidth={1.8} />
      </span>
      <div>
        <h3 className="text-base font-semibold text-guard-ink">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-guard-muted">{body}</p>
      </div>
    </article>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-guard-text">
      <header className="h-14 border-b border-guard-line bg-white">
        <div className={`${landingContainer} flex h-full items-center`}>
          <Brand />
        </div>
      </header>

      <main>
        <section className="landing-hero-bg border-b border-guard-line/60">
          <div className={`${landingContainer} grid gap-10 pb-7 pt-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-8 lg:pb-8 lg:pt-6`}>
            <div className="pt-3 lg:pt-4">
              <p className="inline-flex rounded-full bg-guard-primarySoft px-5 py-2 text-xs font-semibold text-guard-primary">
                Open, collaborative human evaluation
              </p>
              <h1 className="mt-6 text-[2.65rem] font-semibold leading-[1.14] tracking-[-0.045em] text-guard-ink sm:text-5xl lg:text-[2.85rem]">
                Find where your AI fails.
                <br />
                Improve the prompt
                <br />
                with evidence.
              </h1>
              <p className="mt-5 max-w-[470px] text-base leading-7 text-guard-muted">
                Build golden datasets, run structured human review, analyze recurring failures, and create better prompt versions in one collaborative workspace.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Link
                  href="/workspaces/new"
                  className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-guard-primary px-5 text-sm font-semibold text-white shadow-card transition-colors hover:bg-guard-primaryHover"
                >
                  <FolderKanban aria-hidden="true" className="h-4 w-4" />
                  Create Workspace
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <Link
                  href="/workspaces"
                  className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-guard-primary bg-white px-5 text-sm font-semibold text-guard-primary transition-colors hover:bg-guard-primarySoft"
                >
                  <UsersRound aria-hidden="true" className="h-4 w-4" />
                  Explore Community Workspaces
                </Link>
              </div>
            </div>
            <ProductPreview />
          </div>
        </section>

        <div className={landingContainer}>
          <nav aria-label="LaunchGuard capabilities" className="-mt-5 relative z-10 grid overflow-hidden rounded-xl border border-guard-line bg-white shadow-card sm:grid-cols-2 lg:grid-cols-6">
            {capabilities.map(({ label, icon: Icon }) => (
              <div key={label} className="flex min-h-14 items-center justify-center gap-3 border-guard-line px-4 py-3 max-sm:border-b sm:[&:nth-child(odd)]:border-r lg:border-r lg:last:border-r-0">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-guard-primarySoft text-guard-primary">
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-guard-text">{label}</span>
              </div>
            ))}
          </nav>

          <section aria-labelledby="core-features-heading" className="pt-4">
            <h2 id="core-features-heading" className="sr-only">Core features</h2>
            <div className="grid gap-5 lg:grid-cols-3">
              {coreFeatures.map((feature) => <IconCard key={feature.title} {...feature} />)}
            </div>
          </section>

          <section aria-labelledby="how-it-works-heading" className="relative mt-8 rounded-xl border border-guard-line bg-white px-4 pb-5 pt-7 shadow-card sm:px-5">
            <h2
              id="how-it-works-heading"
              className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-white px-4 text-xl font-semibold tracking-tight text-guard-ink"
            >
              How it works
            </h2>
            <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-5 lg:gap-0">
              {steps.map(({ title, body, icon: Icon }, index) => (
                <li key={title} className="relative flex gap-3 px-2 lg:block lg:px-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-guard-primary text-xs font-semibold text-white">{index + 1}</span>
                    <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-guard-primary" />
                    <h3 className="text-xs font-semibold text-guard-ink">{title}</h3>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-guard-muted max-lg:hidden">{body}</p>
                  <p className="text-xs leading-5 text-guard-muted lg:hidden">{body}</p>
                  {index < steps.length - 1 ? (
                    <span aria-hidden="true" className="absolute right-0 top-3 hidden w-5 border-t-2 border-dotted border-guard-primaryLine lg:block" />
                  ) : null}
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="why-launchguard-heading" className="pb-10 pt-5">
            <h2 id="why-launchguard-heading" className="mb-4 text-center text-xl font-semibold tracking-tight text-guard-ink">Why LaunchGuard</h2>
            <div className="grid gap-5 lg:grid-cols-3">
              {reasons.map((reason) => <IconCard key={reason.title} {...reason} roomy />)}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
