import { useEffect, useRef, useState } from "react";
import { usePayCurve } from "./bridge";
import { ErrorState, LoadingState, Sidebar, Topbar, type PageId } from "./components";
import { formatSalary } from "./data";
import { AnalyticsPage, DashboardPage, GrowthPage, ModelPage, PredictorPage, RolesPage } from "./pages";

const pages: Record<PageId, () => React.JSX.Element> = {
  dashboard: DashboardPage, predictor: PredictorPage, growth: GrowthPage,
  roles: RolesPage, analytics: AnalyticsPage, model: ModelPage,
};

function pageFromHash(): PageId {
  const candidate = window.location.hash.replace("#/", "") as PageId;
  return Object.prototype.hasOwnProperty.call(pages, candidate) ? candidate : "dashboard";
}

export default function App() {
  const [page, setPage] = useState<PageId>(pageFromHash);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dialogKind, setDialogKind] = useState<"dataset" | "help">("help");
  const dialog = useRef<HTMLDialogElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const { data, connection, message, retry } = usePayCurve();
  const Page = pages[page];

  useEffect(() => {
    const onHashChange = () => {
      setPage(pageFromHash());
      shell.current?.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [drawerOpen]);

  const navigate = (next: PageId) => {
    window.location.hash = `/${next}`;
    setPage(next);
    shell.current?.scrollTo(0, 0);
  };
  const openInfo = (kind: "dataset" | "help") => {
    setDialogKind(kind);
    dialog.current?.showModal();
  };

  return (
    <div className="app-shell" ref={shell}>
      <Sidebar current={page} onNavigate={navigate} open={drawerOpen}
        onClose={() => setDrawerOpen(false)} onDataset={() => openInfo("dataset")} />
      <div className="app-column">
        <Topbar page={page} onMenu={() => setDrawerOpen(true)} onHelp={() => openInfo("help")} />
        <main key={page} className="page-content">
          {data && connection === "unavailable" && (
            <div className="notice warning connection-notice" role="alert">
              <span>{message} Showing the last loaded dataset summary.</span>
              <button className="secondary-button" onClick={retry}>Reconnect</button>
            </div>
          )}
          {data ? <Page /> : connection === "connecting"
            ? <LoadingState title="Connecting to PayCurve…" />
            : <ErrorState title="Backend unavailable" message={message} onRetry={retry} />}
        </main>
      </div>
      <dialog ref={dialog} className="card info-dialog" aria-labelledby="info-title">
        <h2 id="info-title">{dialogKind === "dataset" ? "Dataset information" : "About PayCurve"}</h2>
        {dialogKind === "dataset" ? data ? <div className="info-list">
          <div><span>Source</span><strong>Salary_Data.csv</strong></div>
          <div><span>Raw records</span><strong>{formatSalary(data.summary.raw_records)}</strong></div>
          <div><span>Complete historical records</span><strong>{formatSalary(data.summary.record_count)}</strong></div>
          <div><span>Incomplete records excluded</span><strong>{data.summary.incomplete_records}</strong></div>
          <div><span>Exact repeats in the raw CSV</span><strong>{formatSalary(data.summary.exact_duplicates)}</strong></div>
          <div><span>Historical median</span><strong>{formatSalary(data.summary.median_salary)} dataset units</strong></div>
          <div><span>Currency and pay period</span><strong>Unspecified</strong></div>
        </div> : <p>The dataset is unavailable until PayCurve connects to the backend.</p>
        : <p>Use the workspace navigation to estimate salaries, explore historical compensation,
          compare roles, simulate career scenarios, and review the model evaluation.</p>}
        <form method="dialog"><button className="secondary-button">Close</button></form>
      </dialog>
    </div>
  );
}
