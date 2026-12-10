import { useMemo, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import {
  AlertCircle,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  Database,
  HelpCircle,
  Info,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  UserRoundSearch,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePayCurve } from "./bridge";
import { formatSalary } from "./data";
import type { Options, SalaryPredictionRequest } from "./types";

export const navItems = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "predictor", label: "Salary Predictor", icon: Sparkles },
  { id: "growth", label: "Career Growth", icon: TrendingUp },
  { id: "roles", label: "Role Explorer", icon: UserRoundSearch },
  { id: "analytics", label: "Compensation Analytics", icon: BarChart3 },
  { id: "model", label: "Model Intelligence", icon: BrainCircuit },
] as const;
export type PageId = (typeof navItems)[number]["id"];

export function Brand() {
  return (
    <div className="brand" aria-label="PayCurve">
      <svg viewBox="0 0 44 44" role="img" aria-label="PayCurve logo">
        <rect width="44" height="44" rx="13" fill="#173B70" />
        <path
          d="M9 29c6.5 0 6.5-12 13-12s6.5 7 13 2"
          fill="none"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="10" cy="29" r="2.2" fill="#8FC2FF" />
        <circle cx="22" cy="17" r="2.2" fill="#8FC2FF" />
        <circle cx="35" cy="19" r="2.2" fill="#8FC2FF" />
      </svg>
      <div>
        <strong>PayCurve</strong>
        <span>Salary Intelligence</span>
      </div>
    </div>
  );
}

export function Sidebar({
  current,
  onNavigate,
  open,
  onClose,
  onDataset,
}: {
  current: PageId;
  onNavigate: (page: PageId) => void;
  open: boolean;
  onClose: () => void;
  onDataset: () => void;
}) {
  const { connection } = usePayCurve();
  return (
    <>
      {open && (
        <button className="drawer-backdrop" aria-label="Close navigation" onClick={onClose} />
      )}
      <aside className={`sidebar ${open ? "is-open" : ""}`}>
        <div>
          <Brand />
          <nav aria-label="Primary navigation">
            <span className="nav-label">Workspace</span>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  className={`nav-item ${current === item.id ? "active" : ""}`}
                  aria-current={current === item.id ? "page" : undefined}
                  onClick={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                >
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
        <div className="sidebar-footer">
          <button onClick={() => { onClose(); onDataset(); }}>
            <Database size={15} /> Dataset information
          </button>
          <div className={`model-indicator ${connection}`}>
            <span /> {connection === "connected" ? "Model ready" : "Model unavailable"}
          </div>
          <small>PayCurve UI · v1.0</small>
        </div>
      </aside>
    </>
  );
}

const pageCopy: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: { title: "Dashboard", subtitle: "Compensation insights and salary prediction" },
  predictor: { title: "Salary Predictor", subtitle: "Create a model-ready compensation estimate" },
  growth: { title: "Career Growth", subtitle: "Explore hypothetical experience scenarios" },
  roles: { title: "Role Explorer", subtitle: "Compare historical role compensation" },
  analytics: {
    title: "Compensation Analytics",
    subtitle: "Discover patterns in the salary dataset",
  },
  model: { title: "Model Intelligence", subtitle: "Understand the model and its limitations" },
};

export function Topbar({ page, onMenu, onHelp }: { page: PageId; onMenu: () => void; onHelp: () => void }) {
  const { data, connection } = usePayCurve();
  const status = {
    connected: "Backend connected",
    connecting: "Connecting to backend",
    unavailable: "Backend unavailable",
  }[connection];
  return (
    <header className="topbar">
      <button className="icon-button menu-button" onClick={onMenu} aria-label="Open navigation">
        <Menu size={20} />
      </button>
      <div className="topbar-title">
        <strong>{pageCopy[page].title}</strong>
        <span>{pageCopy[page].subtitle}</span>
      </div>
      <div className="topbar-actions">
        <span className="model-badge">
          <BrainCircuit size={14} />
          {data ? `${data.model.algorithm} · Degree ${data.model.polynomial_degree}` : "Salary model"}
        </span>
        <span className={`connection-badge ${connection}`} role="status">
          <span /> {status}
        </span>
        <button
          className="icon-button"
          aria-label="Application information"
          onClick={onHelp}
        >
          <HelpCircle size={18} />
        </button>
      </div>
    </header>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className = "",
  title,
  subtitle,
  action,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="card-header">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone = "blue",
}: {
  label: string;
  value: string;
  note?: string;
  icon: LucideIcon;
  tone?: "blue" | "green" | "amber";
}) {
  return (
    <Card className="metric-card">
      <div className={`metric-icon ${tone}`}>
        <Icon size={18} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        {note && <small>{note}</small>}
      </div>
    </Card>
  );
}

export function DatasetBadge() {
  return (
    <span className="demo-badge">
      <Info size={12} /> Historical dataset
    </span>
  );
}

export const chartTheme = {
  grid: "#E9EEF5",
  axis: "#8190A4",
  blue: "#3266A8",
  navy: "#173B70",
  light: "#9EC5F2",
  green: "#16845B",
};
export function ChartFrame({
  children,
  height = 250,
}: {
  children: ReactElement;
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer minWidth={0}>{children}</ResponsiveContainer>
    </div>
  );
}
export function ChartBasics({ xKey, numeric = false, salary = true }: {
  xKey: string;
  numeric?: boolean;
  salary?: boolean;
}) {
  return (
    <>
      <CartesianGrid stroke={chartTheme.grid} strokeDasharray="4 4" vertical={false} />
      <XAxis dataKey={xKey} type={numeric ? "number" : "category"}
        domain={numeric ? ["dataMin", "dataMax"] : undefined}
        tick={{ fill: chartTheme.axis, fontSize: 11 }} axisLine={false} tickLine={false}
        tickFormatter={(value) => numeric ? compactNumber.format(value) : value} />
      <YAxis
        tick={{ fill: chartTheme.axis, fontSize: 11 }}
        axisLine={false}
        tickLine={false}
        width={42}
        type="number"
        dataKey={salary ? "salary" : undefined}
        domain={salary ? [(min: number) => Math.min(0, min), "auto"] : undefined}
        tickFormatter={(value) => compactNumber.format(value)}
      />
      <Tooltip
        contentStyle={{
          borderRadius: 10,
          border: "1px solid #E5EAF1",
          boxShadow: "0 8px 30px rgba(20,37,61,.08)",
          fontSize: 12,
        }}
      />
    </>
  );
}

const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function SelectField({
  label,
  value,
  onChange,
  options,
  id,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  id: string;
}) {
  return (
    <label className="field" htmlFor={id}>
      <span id={id + "-label"}>{label}</span>
      <div className="select-wrap">
        <select id={id} aria-labelledby={id + "-label"} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <ChevronDown size={15} />
      </div>
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  id,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  id: string;
}) {
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        type="number"
        value={Number.isFinite(value) ? value : ""}
        min={min}
        max={max}
        step={step}
        required
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}

export function SearchableSelect({
  label,
  value,
  onChange,
  options,
  id,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  id: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useMemo(
    () => options.filter((role) => role.toLowerCase().includes(query.trim().toLowerCase())),
    [options, query],
  );
  return (
    <div className="field searchable" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setQuery(""); }
    }} onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        event.stopPropagation();
        document.getElementById(id)?.focus();
        setOpen(false);
        setQuery("");
      }
    }}>
      <span id={id + "-label"}>{label}</span>
      <button
        id={id}
        aria-labelledby={id + "-label " + id}
        type="button"
        className="search-trigger"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={open ? id + "-options" : undefined}
      >
        <span>{value}</span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="select-popover">
          <div className="search-box">
            <Search size={15} />
            <input
              autoFocus
              aria-label="Search job titles"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search roles..."
            />
          </div>
          <div id={id + "-options"} className="search-options" role="group" aria-label="Matching job titles">
            {filtered.map((role) => (
              <button
                type="button"
                key={role}
                aria-pressed={role === value}
                className={role === value ? "selected" : ""}
                onClick={() => {
                  onChange(role);
                  document.getElementById(id)?.focus();
                  setOpen(false);
                  setQuery("");
                }}
              >
                {role}
                {role === value && <CheckCircle2 size={14} />}
              </button>
            ))}
            {!filtered.length && <p className="no-results">No matching job titles</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function PredictionForm({
  profile,
  onChange,
  onSubmit,
  onReset,
  loading,
  disabled,
  options,
  compact = false,
}: {
  profile: SalaryPredictionRequest;
  onChange: (profile: SalaryPredictionRequest) => void;
  onSubmit: () => void;
  onReset?: () => void;
  loading: boolean;
  disabled: boolean;
  options: Options;
  compact?: boolean;
}) {
  const update = <K extends keyof SalaryPredictionRequest>(
    key: K,
    value: SalaryPredictionRequest[K],
  ) => onChange({ ...profile, [key]: value });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!loading && !disabled) onSubmit();
  };
  const [ageMin, ageMax] = options.age_range;
  const [experienceMin, experienceMax] = options.experience_range;
  return (
    <form className={`prediction-form ${compact ? "compact" : ""}`} onSubmit={submit}>
      <div className="form-grid">
        <NumberField
          id={`${compact ? "quick-" : ""}age`}
          label="Age"
          value={profile.age}
          min={ageMin}
          max={ageMax}
          onChange={(value) => update("age", value)}
        />
        <SelectField
          id={`${compact ? "quick-" : ""}gender`}
          label="Gender"
          value={profile.gender}
          options={options.gender}
          onChange={(value) => update("gender", value)}
        />
        <SelectField
          id={`${compact ? "quick-" : ""}education`}
          label="Education level"
          value={profile.education_level}
          options={options.education_level}
          onChange={(value) => update("education_level", value)}
        />
        <SearchableSelect
          id={`${compact ? "quick-" : ""}role`}
          label="Job title"
          options={options.job_title}
          value={profile.job_title}
          onChange={(value) => update("job_title", value)}
        />
        <NumberField
          id={`${compact ? "quick-" : ""}experience`}
          label="Years of experience"
          value={profile.years_of_experience}
          min={experienceMin}
          max={experienceMax}
          step={0.5}
          onChange={(value) => update("years_of_experience", value)}
        />
      </div>
      {!compact && (
        <div className="range-row">
          <span>{experienceMin} years</span>
          <input
            type="range"
            aria-label="Years of experience slider"
            min={experienceMin}
            max={experienceMax}
            step={0.5}
            value={Number.isFinite(profile.years_of_experience) ? profile.years_of_experience : experienceMin}
            onChange={(event) => update("years_of_experience", Number(event.target.value))}
          />
          <span>{experienceMax} years</span>
        </div>
      )}
      <div className="form-actions">
        <button className="primary-button" disabled={loading || disabled} type="submit">
          {loading ? <RefreshCw className="spin" size={16} /> : <Sparkles size={16} />}
          {loading ? "Calculating..." : compact ? "Predict Salary" : "Generate Salary Estimate"}
        </button>
        {onReset && (
          <button className="secondary-button" type="button" onClick={onReset}>
            Reset form
          </button>
        )}
      </div>
    </form>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty-state">
      <div>
        <TrendingUp size={28} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
export function ErrorState({ title = "Request failed", message, onRetry }: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="empty-state error-state" role="alert">
      <div>
        <AlertCircle size={28} />
      </div>
      <h3>{title}</h3>
      <p>{message}</p>
      {onRetry && <button className="secondary-button" onClick={onRetry}>
        <RefreshCw size={15} /> Retry
      </button>}
    </div>
  );
}
export function LoadingState({ title = "Calculating model estimate…" }: { title?: string }) {
  return (
    <div className="loading-state" role="status">
      <div className="loader-ring" />
      <h3>{title}</h3>
      <div className="skeleton wide" />
      <div className="skeleton" />
      <div className="skeleton short" />
    </div>
  );
}
export function FilterButton({ form, disabled }: { form: string; disabled: boolean }) {
  return (
    <button className="secondary-button" type="submit" form={form} disabled={disabled}>
      <SlidersHorizontal size={15} /> Apply filters
    </button>
  );
}

export function Warnings({ messages }: { messages: string[] }) {
  if (!messages.length) return null;
  return <div className="notice warning"><Info size={15} /><span>{messages.join(" ")}</span></div>;
}

export function SalaryRange({ min, max }: { min: number | null; max: number | null }) {
  return <>{min === null || max === null ? "—" : `${formatSalary(min)}–${formatSalary(max)}`}</>;
}
