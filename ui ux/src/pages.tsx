import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Activity, AlertTriangle, BriefcaseBusiness, Calculator, CheckCircle2, Database, Gauge,
  GraduationCap, Info, Layers3, LineChart as LineChartIcon, RefreshCw, Scale, Sparkles, Target,
  TrendingUp, Users,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";
import { usePayCurve } from "./bridge";
import {
  Card, ChartBasics, ChartFrame, DatasetBadge, EmptyState, ErrorState, FilterButton, LoadingState,
  MetricCard, NumberField, PageHeader, PredictionForm, SalaryRange, SearchableSelect, SelectField,
  Warnings, chartTheme,
} from "./components";
import { formatSalary, startingProfile } from "./data";
import type {
  Analytics, AnalyticsFilters, Bounds, CareerScenarios, NamedCount, Point, Roles,
  SalaryPredictionRequest, SalaryPredictionResponse,
} from "./types";

function useResult<P, R>(fetch: (payload: P) => Promise<R>) {
  const [result, setResult] = useState<R | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  const clear = useCallback(() => {
    generation.current += 1;
    setResult(null);
    setStatus("idle");
    setMessage("");
  }, []);
  useEffect(() => () => { generation.current += 1; }, []);
  const run = useCallback(async (payload: P) => {
    const current = ++generation.current;
    setResult(null);
    setStatus("loading");
    setMessage("");
    try {
      const response = await fetch(payload);
      if (current !== generation.current) return;
      setResult(response);
      setStatus("success");
    } catch (error) {
      if (current !== generation.current) return;
      setMessage(error instanceof Error ? error.message : "Request failed.");
      setStatus("error");
    }
  }, [fetch]);
  return { result, status, message, clear, run };
}

function usePrediction() {
  const { data, call, connection } = usePayCurve();
  const options = data!.model.options;
  const [profile, setProfile] = useState(() => startingProfile(options));
  const fetch = useCallback((value: SalaryPredictionRequest) => call("predict", value), [call]);
  const result = useResult<SalaryPredictionRequest, SalaryPredictionResponse>(fetch);
  return {
    ...result, profile, options,
    disabled: connection !== "connected",
    change: (next: SalaryPredictionRequest) => { result.clear(); setProfile(next); },
    reset: () => { result.clear(); setProfile(startingProfile(options)); },
    predict: () => void result.run(profile),
  };
}

function Histogram({ data, height = 250, fill = chartTheme.blue }: {
  data: NamedCount[]; height?: number; fill?: string;
}) {
  return <ChartFrame height={height}>
    <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
      <ChartBasics xKey="name" salary={false} />
      <Bar dataKey="count" name="Records" fill={fill} radius={[6, 6, 0, 0]} isAnimationActive={false} />
    </BarChart>
  </ChartFrame>;
}

function SalaryScatter({ data, height, name, yName = "Salary", fill = chartTheme.blue }: {
  data: Point[]; height: number; name: string; yName?: string; fill?: string;
}) {
  return <ChartFrame height={height}>
    <ScatterChart margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid stroke={chartTheme.grid} strokeDasharray="4 4" vertical={false} />
      <XAxis name={name} dataKey="x" type="number" domain={["dataMin", "dataMax"]}
        tick={{ fill: chartTheme.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
      <YAxis name={yName} dataKey="salary" type="number" width={44}
        tickFormatter={(value) => new Intl.NumberFormat("en", { notation: "compact" }).format(value)}
        tick={{ fill: chartTheme.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
      <Tooltip />
      <Scatter data={data} fill={fill} fillOpacity={0.64} isAnimationActive={false} />
    </ScatterChart>
  </ChartFrame>;
}

function EducationChart({ data, horizontal = false }: { data: Analytics["by_education"]; horizontal?: boolean }) {
  return <ChartFrame height={horizontal ? 225 : 250}>
    <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"}
      margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
      {horizontal ? <>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="education" width={96} tick={{ fontSize: 10, fill: chartTheme.axis }}
          axisLine={false} tickLine={false} />
        <Tooltip />
      </> : <ChartBasics xKey="education" salary={false} />}
      <Bar dataKey="average_salary" name="Average salary" fill={horizontal ? chartTheme.navy : chartTheme.blue}
        radius={horizontal ? [0, 5, 5, 0] : [6, 6, 0, 0]} isAnimationActive={false} />
    </BarChart>
  </ChartFrame>;
}

export function DashboardPage() {
  const { summary, analytics, model } = usePayCurve().data!;
  const prediction = usePrediction();
  return <>
    <PageHeader eyebrow="Overview" title="Salary Intelligence Dashboard"
      subtitle="Explore compensation patterns and ML-powered salary estimates." action={<DatasetBadge />} />
    <div className="metric-grid">
      <MetricCard label="Total dataset records" value={formatSalary(summary.record_count)}
        note={formatSalary(summary.raw_records) + " raw CSV rows"} icon={Database} />
      <MetricCard label="Unique job titles" value={String(summary.unique_job_titles)}
        note="Complete records" icon={BriefcaseBusiness} />
      <MetricCard label="Input features" value={String(model.input_features)} note="Model request schema" icon={Layers3} />
      <MetricCard label="Model R² score" value={model.metrics.r2.toFixed(3)}
        note="Grouped holdout" icon={Gauge} tone="green" />
    </div>
    <div className="dashboard-grid">
      <div className="dashboard-main">
        <Card title="Salary distribution" subtitle="Historical records grouped by salary band" action={<DatasetBadge />}>
          <Histogram data={analytics.histogram} height={270} />
        </Card>
        <div className="two-card-grid">
          <Card title="Experience vs salary" subtitle="Sample of historical observations">
            <SalaryScatter data={analytics.experience_scatter} name="Experience in years" height={225} />
          </Card>
          <Card title="Salary by education" subtitle="Average salary in dataset units">
            <EducationChart data={analytics.by_education} horizontal />
          </Card>
        </div>
      </div>
      <div className="dashboard-side">
        <Card title="Quick salary prediction" subtitle="Estimate salary from a five-field profile"
          action={<Sparkles size={18} color={chartTheme.blue} />}>
          <PredictionForm compact options={prediction.options} profile={prediction.profile}
            onChange={prediction.change} onSubmit={prediction.predict} disabled={prediction.disabled}
            loading={prediction.status === "loading"} />
          {prediction.status === "error" && <Warnings messages={[prediction.message]} />}
          {prediction.result && <div className="quick-result" aria-live="polite">
            <span>Salary estimate · {prediction.result.currency_unit}</span>
            <strong>{formatSalary(prediction.result.predicted_salary)}</strong>
            <Warnings messages={prediction.result.warnings} />
          </div>}
        </Card>
        <Card title="Dataset snapshot">
          <div className="info-list">
            <div><span>Currency / unit</span><strong>{summary.currency_unit}</strong></div>
            <div><span>Experience range</span><strong>{summary.options.experience_range.join("–")} years</strong></div>
            <div><span>Dataset source</span><strong>Salary_Data.csv</strong></div>
          </div>
        </Card>
        <Card title="Model information">
          <div className="model-summary">
            <div><Calculator size={18} /></div>
            <p><strong>{model.algorithm}</strong>
              <span>Degree {model.polynomial_degree} · {model.input_features} input features</span></p>
          </div>
          <div className="notice"><Info size={15} /><span>Evaluated on {model.metrics.test_samples} held-out rows.</span></div>
        </Card>
      </div>
    </div>
  </>;
}

export function PredictorPage() {
  const prediction = usePrediction();
  const result = prediction.result;
  return <>
    <PageHeader eyebrow="Prediction workspace" title="Salary Predictor"
      subtitle="Estimate compensation using a Polynomial Regression model trained on historical salary data." />
    <div className="predictor-grid">
      <Card title="Professional profile" subtitle="Enter all five profile fields">
        <PredictionForm options={prediction.options} profile={prediction.profile} onChange={prediction.change}
          onSubmit={prediction.predict} onReset={prediction.reset} disabled={prediction.disabled}
          loading={prediction.status === "loading"} />
        <div className="notice"><Info size={15} /><span>The profile options and ranges come from the training data.</span></div>
      </Card>
      <Card className="result-card" title="Prediction result"
        action={result && <span className="demo-badge">Model output</span>}>
        {prediction.status === "idle" && <EmptyState title="Your salary estimate will appear here."
          text="Complete the professional profile and generate an estimate." />}
        {prediction.status === "loading" && <LoadingState />}
        {prediction.status === "error" && <ErrorState message={prediction.message}
          onRetry={prediction.disabled ? undefined : prediction.predict} />}
        {result && <div className="prediction-result" aria-live="polite">
          <span className="result-kicker">Salary estimate</span>
          <strong>{formatSalary(result.predicted_salary)}</strong>
          <span className="unit">{result.currency_unit}</span>
          <div className="profile-summary">
            <div><span>Role</span><b>{prediction.profile.job_title}</b></div>
            <div><span>Experience</span><b>{prediction.profile.years_of_experience} years</b></div>
            <div><span>Education</span><b>{prediction.profile.education_level}</b></div>
            <div><span>Model</span><b>Polynomial · Degree {result.polynomial_degree}</b></div>
          </div>
          <Warnings messages={result.warnings} />
        </div>}
        <p className="disclaimer">Salary estimates reflect historical training data. Currency and pay period are unspecified.</p>
      </Card>
    </div>
  </>;
}

export function GrowthPage() {
  const { data, connection, call } = usePayCurve();
  const options = data!.model.options;
  const [profile, setProfile] = useState(() => startingProfile(options));
  const fetch = useCallback((value: SalaryPredictionRequest) => call("growth", value), [call]);
  const { result, status, message, clear, run } = useResult<SalaryPredictionRequest, CareerScenarios>(fetch);
  const ready = connection === "connected";

  useEffect(() => {
    void run(startingProfile(options));
  }, [options, run]);

  const change = (next: SalaryPredictionRequest) => { clear(); setProfile(next); };

  return <>
    <PageHeader eyebrow="Scenario simulator" title="Career Growth Simulator"
      subtitle="Explore how model estimates change across hypothetical experience scenarios." />
    <Card className="profile-strip">
      <div className="profile-main">
        <div><BriefcaseBusiness size={20} /></div>
        <p><span>Current profile</span><strong>{profile.job_title}</strong>
          <small>{profile.education_level} · {profile.gender} · Age {profile.age}</small></p>
      </div>
      <div className="profile-stat">
        <span>Baseline estimate</span>
        <strong>{formatSalary(result?.baseline.predicted_salary ?? null)}</strong>
        <small>{data!.summary.currency_unit}</small>
      </div>
      <form className="profile-controls" onSubmit={(event) => {
        event.preventDefault();
        if (ready && status !== "loading") void run(profile);
      }}>
        <SearchableSelect id="growth-role" label="Job role" value={profile.job_title}
          options={options.job_title} onChange={(job_title) => change({ ...profile, job_title })} />
        <SelectField id="growth-education" label="Education" value={profile.education_level}
          options={options.education_level} onChange={(education_level) => change({ ...profile, education_level })} />
        <NumberField id="growth-years" label="Experience" value={profile.years_of_experience}
          min={options.experience_range[0]} max={options.experience_range[1]} step={0.5}
          onChange={(years_of_experience) => change({ ...profile, years_of_experience })} />
        <button className="primary-button" disabled={!ready || status === "loading"} type="submit">
          {status === "loading" ? <RefreshCw className="spin" size={15} /> : <Sparkles size={15} />}
          Recalculate
        </button>
      </form>
    </Card>
    <Card title="Salary vs experience curve" subtitle="Age and experience advance together. Other profile fields are held fixed."
      action={Number.isFinite(profile.years_of_experience) && <span className="status-pill"><span />
        Current: {profile.years_of_experience} years</span>}>
      {status === "idle" && <EmptyState title="Ready to calculate" text="Recalculate for the current profile." />}
      {status === "loading" && <LoadingState />}
      {status === "error" && <ErrorState message={message} onRetry={ready ? () => void run(profile) : undefined} />}
      {result && <ChartFrame height={340}>
        <AreaChart data={result.curve} margin={{ top: 18, right: 18, left: 4, bottom: 4 }}>
          <defs><linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={chartTheme.blue} stopOpacity=".26" />
            <stop offset="1" stopColor={chartTheme.blue} stopOpacity=".02" />
          </linearGradient></defs>
          <ChartBasics xKey="x" numeric />
          <Area type="linear" dataKey="salary" name="Estimated salary" stroke={chartTheme.navy}
            strokeWidth={3} fill="url(#growthFill)" isAnimationActive={false} />
        </AreaChart>
      </ChartFrame>}
    </Card>
    {result && <div className="scenario-grid">
      {result.scenarios.map((scenario) => <Card key={scenario.years_ahead} className="scenario-card">
        <div className="scenario-top"><span>+{scenario.years_ahead} years</span><TrendingUp size={18} /></div>
        <strong>{formatSalary(scenario.predicted_salary)}</strong>
        <small>{result.baseline.currency_unit}</small>
        <div><span>{scenario.reason ?? (scenario.experience + " years experience")}</span>
          {scenario.difference !== null && <b>
            {scenario.difference >= 0 ? "+" : ""}{formatSalary(scenario.difference)}
            {scenario.percentage_difference !== null && " · " + scenario.percentage_difference.toFixed(1) + "%"}
          </b>}
        </div>
        {scenario.warnings.length > 0 && <p className="chart-caption">{scenario.warnings.join(" ")}</p>}
      </Card>)}
    </div>}
    <div className="notice warning page-notice"><AlertTriangle size={16} />
      <span>These are model scenarios. Individual salary trajectories may differ.</span></div>
    {result && <Warnings messages={result.baseline.warnings} />}
  </>;
}

const ALL_EDUCATION = "All education levels";
const ALL_JOBS = "All job titles";
const ALL_GENDERS = "All categories";

function RangeFields({ id, label, value, bounds, onChange, step = 1 }: {
  id: string; label: string; value: Bounds; bounds: Bounds; step?: number;
  onChange: (value: Bounds) => void;
}) {
  return <fieldset className="field range-field">
    <legend>{label}</legend>
    <div className="range-display">
      <input id={id + "-min"} aria-label={"Minimum " + label} type="number" required min={bounds[0]}
        max={bounds[1]} step={step} value={Number.isFinite(value[0]) ? value[0] : ""}
        onChange={(event) => onChange([event.target.valueAsNumber, value[1]])} />
      <span>to</span>
      <input id={id + "-max"} aria-label={"Maximum " + label} type="number" required min={bounds[0]}
        max={bounds[1]} step={step} value={Number.isFinite(value[1]) ? value[1] : ""}
        onChange={(event) => onChange([value[0], event.target.valueAsNumber])} />
    </div>
  </fieldset>;
}

function validRange(range: Bounds, bounds: Bounds) {
  return range[0] >= bounds[0] && range[1] <= bounds[1] && range[0] <= range[1];
}

export function RolesPage() {
  const { data, call, connection } = usePayCurve();
  const options = data!.summary.options;
  const allRoles = options.job_title;
  const [role, setRole] = useState(() => startingProfile(options).job_title);
  const [education, setEducation] = useState(ALL_EDUCATION);
  const [gender, setGender] = useState(ALL_GENDERS);
  const [experience, setExperience] = useState(options.experience_range);
  const [comparison, setComparison] = useState(() =>
    ["Software Engineer", "Data Scientist", "Data Analyst"].filter((title) => allRoles.includes(title)));
  const ready = connection === "connected";
  const fetch = useCallback((value: AnalyticsFilters & { compare: string[] }) => call("roles", value), [call]);
  const { result, status, message, run, clear } = useResult<AnalyticsFilters & { compare: string[] }, Roles>(fetch);
  const valid = validRange(experience, options.experience_range);
  const refresh = useCallback(() => run({
    job_title: role, education_level: education === ALL_EDUCATION ? undefined : education,
    gender: gender === ALL_GENDERS ? undefined : gender,
    experience_min: experience[0], experience_max: experience[1], compare: comparison,
  }), [role, education, gender, experience, comparison, run]);

  useEffect(() => {
    if (!valid || !ready) return;
    const timer = window.setTimeout(refresh, 180);
    return () => window.clearTimeout(timer);
  }, [valid, ready, refresh]);

  const change = (update: () => void) => { clear(); update(); };
  const toggleComparison = (candidate: string) => change(() => {
    setComparison((current) => current.includes(candidate) ? current.filter((item) => item !== candidate)
      : current.length < 3 ? [...current, candidate] : current);
  });
  const stats = result?.selected;

  return <>
    <PageHeader eyebrow="Historical explorer" title="Role & Salary Explorer"
      subtitle="Compare historical compensation patterns across job titles." action={<DatasetBadge />} />
    <Card className="filter-card">
      <div className="filter-grid">
        <SearchableSelect id="explorer-role" label="Job title" value={role} options={allRoles}
          onChange={(value) => change(() => setRole(value))} />
        <SelectField id="explorer-education" label="Education level" value={education}
          options={[ALL_EDUCATION, ...options.education_level]} onChange={(value) => change(() => setEducation(value))} />
        <RangeFields id="explorer-experience" label="Experience range" value={experience}
          bounds={options.experience_range} step={0.5} onChange={(value) => change(() => setExperience(value))} />
        <SelectField id="explorer-gender" label="Gender (descriptive)" value={gender}
          options={[ALL_GENDERS, ...options.gender]} onChange={(value) => change(() => setGender(value))} />
      </div>
      {!valid && <Warnings messages={["Enter a valid experience range. Minimum must be at most maximum."]} />}
    </Card>
    {status === "error" && <ErrorState message={message} onRetry={ready ? () => void refresh() : undefined} />}
    {status === "loading" && <LoadingState title="Loading role statistics…" />}
    {stats && <>
      <Card className="role-hero">
        <div className="role-title">
          <div><BriefcaseBusiness size={22} /></div>
          <section><span>Selected job title</span><h2>{stats.job_title}</h2>
            <small>Historical records · {education}</small></section>
        </div>
        <div className="role-metrics">
          <div><span>Matching records</span><strong>{stats.record_count}</strong></div>
          <div><span>Median salary</span><strong>{formatSalary(stats.median_salary)}</strong></div>
          <div><span>Average salary</span><strong>{formatSalary(stats.average_salary)}</strong></div>
          <div><span>Historical range</span><strong><SalaryRange min={stats.min_salary} max={stats.max_salary} /></strong></div>
          <div><span>Average experience</span><strong>
            {stats.average_experience === null ? "—" : stats.average_experience.toFixed(1) + " years"}
          </strong></div>
        </div>
      </Card>
      <div className="two-card-grid">
        <Card title="Top roles by median salary" subtitle="Roles with at least five distinct matching observations">
          {result!.top.length ? <ChartFrame height={310}>
            <BarChart data={result!.top} layout="vertical" margin={{ top: 8, right: 14, left: 0, bottom: 0 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="job_title" width={110} tick={{ fontSize: 10, fill: chartTheme.axis }}
                tickFormatter={(title: string) => title.length > 20 ? title.slice(0, 18) + "…" : title}
                axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar dataKey="median_salary" name="Median salary" fill={chartTheme.blue}
                radius={[0, 5, 5, 0]} isAnimationActive={false} />
            </BarChart>
          </ChartFrame> : <EmptyState title="No qualifying roles" text="Broaden the active filters to see more records." />}
        </Card>
        <Card title={stats.job_title + " distribution"} subtitle="Historical experience and salary in dataset units">
          {stats.record_count > 0
            ? <SalaryScatter data={result!.scatter} height={310} name="Experience in years" fill={chartTheme.navy} />
            : <EmptyState title="No matching records" text="Try a different role or broaden the filters." />}
        </Card>
      </div>
    </>}
    <Card title="Compare up to three roles" subtitle="Compare historical medians under the same filters">
      <div className="role-chips" aria-label="Roles to compare">
        {allRoles.map((item) => <button key={item} onClick={() => toggleComparison(item)}
          disabled={!comparison.includes(item) && comparison.length >= 3}
          aria-pressed={comparison.includes(item)} className={comparison.includes(item) ? "selected" : ""}>
          {comparison.includes(item) && <CheckCircle2 size={13} />}{item}
        </button>)}
      </div>
      {result && result.comparison.some((item) => item.record_count > 0) && <ChartFrame height={220}>
        <BarChart data={result.comparison} margin={{ top: 18, right: 18, left: 0, bottom: 0 }}>
          <ChartBasics xKey="job_title" salary={false} />
          <Bar dataKey="median_salary" name="Median salary" fill={chartTheme.navy}
            radius={[6, 6, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ChartFrame>}
      {result && result.comparison.length > 0 && <p className="chart-caption">
        {result.comparison.map((item) => item.job_title + " (" + item.record_count + " records)").join(" · ")}
      </p>}
      <div className="notice"><Info size={15} /><span>Medians for small samples can be unstable.</span></div>
    </Card>
  </>;
}

export function AnalyticsPage() {
  const { data, call, connection } = usePayCurve();
  const options = data!.summary.options;
  const [job, setJob] = useState(ALL_JOBS);
  const [education, setEducation] = useState(ALL_EDUCATION);
  const [experience, setExperience] = useState(options.experience_range);
  const [age, setAge] = useState(options.age_range);
  const [filterError, setFilterError] = useState("");
  const fetch = useCallback((value: AnalyticsFilters) => call("analytics", value), [call]);
  const { result, status, message, run, clear } = useResult<AnalyticsFilters, Analytics>(fetch);
  const analytics = status === "idle" ? data!.analytics : result;
  const [applied, setApplied] = useState<AnalyticsFilters>({});
  const apply = (event: FormEvent) => {
    event.preventDefault();
    if (connection !== "connected" || status === "loading") return;
    if (!validRange(experience, options.experience_range) || !validRange(age, options.age_range)) {
      setFilterError("The minimum must be at most the maximum in each range.");
      return;
    }
    setFilterError("");
    const filters = {
      job_title: job === ALL_JOBS ? undefined : job,
      education_level: education === ALL_EDUCATION ? undefined : education,
      experience_min: experience[0], experience_max: experience[1],
      age_min: age[0], age_max: age[1],
    };
    setApplied(filters);
    void run(filters);
  };
  const reset = () => {
    setJob(ALL_JOBS); setEducation(ALL_EDUCATION);
    setExperience(options.experience_range); setAge(options.age_range);
    setFilterError(""); clear();
  };
  return <>
    <PageHeader eyebrow="Dataset workspace" title="Compensation Analytics"
      subtitle="Discover patterns and relationships in the salary dataset." action={<DatasetBadge />} />
    <Card className="filter-card" title="Unified filters" action={<FilterButton form="analytics-filters"
      disabled={connection !== "connected" || status === "loading"} />}>
      <form id="analytics-filters" onSubmit={apply}>
        <div className="filter-grid">
          <SearchableSelect id="analytics-role" label="Job title" value={job} options={[ALL_JOBS, ...options.job_title]}
            onChange={setJob} />
          <SelectField id="analytics-education" label="Education level" value={education}
            options={[ALL_EDUCATION, ...options.education_level]} onChange={setEducation} />
          <RangeFields id="analytics-experience" label="Experience range" value={experience}
            bounds={options.experience_range} step={0.5} onChange={setExperience} />
          <RangeFields id="analytics-age" label="Age range" value={age} bounds={options.age_range} onChange={setAge} />
        </div>
        <div className="filter-summary">
          <span aria-live="polite">{analytics ? formatSalary(analytics.record_count) + " historical records shown" : "Historical records"}</span>
          <button type="button" onClick={reset}>Reset filters</button>
        </div>
      </form>
      {filterError && <Warnings messages={[filterError]} />}
    </Card>
    {status === "loading" && <LoadingState title="Loading historical analytics…" />}
    {status === "error" && <ErrorState message={message}
      onRetry={connection === "connected" ? () => void run(applied) : undefined} />}
    {analytics && analytics.record_count === 0 && <Card><EmptyState title="No matching records"
      text="Adjust the active filters to see historical analytics." /></Card>}
    {analytics && analytics.record_count > 0 && <div className="analytics-grid">
      <Card className="wide" title="Experience vs salary" subtitle="Historical sample and mean salary by experience">
        <ChartFrame height={290}>
          <ComposedChart data={analytics.experience_scatter} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
            <ChartBasics xKey="x" numeric />
            <Scatter data={analytics.experience_scatter} name="Historical salary" fill={chartTheme.blue}
              fillOpacity={0.6} isAnimationActive={false} />
            <Line data={analytics.experience_trend} type="linear" dataKey="salary" name="Mean salary"
              stroke={chartTheme.navy} strokeWidth={2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ChartFrame>
      </Card>
      <Card title="Gender distribution" subtitle="Descriptive counts">
        <ChartFrame height={220}>
          <PieChart><Pie data={analytics.by_gender} dataKey="count" nameKey="name" innerRadius={52}
            outerRadius={82} paddingAngle={3} isAnimationActive={false}>
            {analytics.by_gender.map(({ name }, index) => <Cell key={name}
              fill={[chartTheme.navy, chartTheme.blue, chartTheme.light][index % 3]} />)}
          </Pie><Tooltip /><Legend iconType="circle" /></PieChart>
        </ChartFrame>
        <p className="chart-caption">Sample composition can reflect collection bias.</p>
      </Card>
      <Card title="Salary by education" subtitle="Average salary in dataset units"><EducationChart data={analytics.by_education} /></Card>
      <Card title="Age vs salary" subtitle="Sample of historical observations">
        <SalaryScatter data={analytics.age_scatter} height={250} name="Age in years" fill={chartTheme.navy} />
      </Card>
      <Card title="Salary distribution" subtitle="Historical records in seven salary bands">
        <Histogram data={analytics.histogram} fill={chartTheme.light} />
      </Card>
      <Card title="Dataset insights" subtitle="Calculated from all matching records">
        <div className="insight-list">
          <div><Activity size={17} /><p><strong>{formatSalary(analytics.record_count)} records</strong><span>match the active filters</span></p></div>
          <div><Scale size={17} /><p><strong>{analytics.unique_job_titles} roles</strong><span>represented in this view</span></p></div>
          <div><GraduationCap size={17} /><p><strong>{analytics.education_count} education levels</strong><span>represented in this view</span></p></div>
        </div>
        <div className="notice"><Info size={15} /><span>Median {formatSalary(analytics.median_salary)} · Mean {formatSalary(analytics.average_salary)} dataset units.</span></div>
      </Card>
    </div>}
  </>;
}

export function ModelPage() {
  const { model } = usePayCurve().data!;
  const { connection } = usePayCurve();
  const overview = [
    ["Algorithm", model.algorithm, Calculator],
    ["Polynomial degree", String(model.polynomial_degree), Layers3],
    ["Prediction target", model.prediction_target, Target],
    ["Input features", String(model.input_features), Database],
    ["Model type", "Supervised regression", LineChartIcon],
    ["Model status", connection === "connected" ? "Loaded" : "Unavailable", Activity],
  ] as const;
  const actualVsPredicted = model.evaluation_points.map(({ actual, predicted }) => ({ x: actual, salary: predicted }));
  const residuals = model.evaluation_points.map(({ predicted, residual }) => ({ x: predicted, salary: residual }));
  return <>
    <PageHeader eyebrow="Transparency center" title="Model Intelligence"
      subtitle="Understand the algorithm, evaluation results, and limitations behind PayCurve." />
    <div className="model-overview-grid">
      {overview.map(([label, value, Icon]) => <Card key={label} className="overview-card">
        <div><Icon size={18} /></div><span>{label}</span><strong>{value}</strong>
      </Card>)}
    </div>
    <div className="model-content-grid">
      <Card title="How Polynomial Regression works" subtitle="Nonlinear features, linear coefficients">
        <p className="body-copy">Training-fitted ordinal encoders map the original gender, education,
          and job-title labels to stable integers. The degree-{model.polynomial_degree} transformation generates
          powers and interactions that ordinary least squares fits with linear coefficients.</p>
        <div className="formula-card"><span>Feature expansion</span>
          <strong>φ(x) = [1, x₁, …, x₅, x₁², x₁x₂, …, x₅³]</strong>
          <small>{model.expanded_features} terms{model.include_bias ? ", including the constant bias term" : ""}.</small>
        </div>
        <div className="workflow">
          {["Profile input", "Category encoding", "Polynomial expansion", "Linear estimator", "Salary estimate"]
            .map((step, index) => <div key={step}><span>{index + 1}</span><p>{step}</p></div>)}
        </div>
      </Card>
      <Card title={"Why degree " + model.polynomial_degree + "?"} subtitle="Flexibility with important trade-offs">
        <div className="pros-cons">
          <div><h3><CheckCircle2 size={16} /> Potential benefits</h3><ul>
            <li>Represents curved salary relationships</li><li>Captures interactions between features</li>
          </ul></div>
          <div><h3><AlertTriangle size={16} /> Key risks</h3><ul>
            <li>May overfit historical observations</li><li>Sensitive to outliers and feature scale</li>
            <li>Can extrapolate poorly across sparse profiles</li><li>Dimensionality grows quickly</li>
          </ul></div>
        </div>
      </Card>
    </div>
    <div className="metric-grid model-metrics">
      <MetricCard label="R² score" value={model.metrics.r2.toFixed(3)} icon={Gauge} />
      <MetricCard label="MAE" value={formatSalary(model.metrics.mae)} note="Dataset units" icon={Scale} />
      <MetricCard label="RMSE" value={formatSalary(model.metrics.rmse)} note="Dataset units" icon={Activity} />
      <MetricCard label="Training / test samples" value={formatSalary(model.metrics.training_samples) + " / " + model.metrics.test_samples} icon={Users} />
    </div>
    <div className="two-card-grid">
      <Card title="Model evaluation charts" subtitle="Held-out records · dataset units">
        <p className="chart-caption">Actual salary (x) and predicted salary (y)</p>
        <SalaryScatter data={actualVsPredicted} name="Actual salary" yName="Predicted salary" height={220} />
        <p className="chart-caption">Predicted salary (x) and actual minus predicted (y)</p>
        <SalaryScatter data={residuals} name="Predicted salary" yName="Residual" height={220} />
        <p className="body-copy">{model.evaluation_protocol}</p>
      </Card>
      <Card title="Model limitations" subtitle="Important context for every estimate">
        <div className="limitation-list">
          {[
            "Historical sampling bias and gender associations can influence estimates.",
            "Category IDs can imply an artificial ordering between labels.",
            "Some roles have only a small number of observations.",
            "Unsupported profiles can produce unusually low or high estimates.",
            "Currency, pay period, and collection date are unspecified.",
          ].map((item) => <div key={item}><AlertTriangle size={15} /><span>{item}</span></div>)}
        </div>
      </Card>
    </div>
  </>;
}
