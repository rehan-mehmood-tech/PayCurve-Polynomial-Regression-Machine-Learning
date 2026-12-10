# PayCurve — Salary Prediction & Compensation Intelligence

Explore historical salary data, estimate compensation from a five-field profile, and examine how the model behaves.

![Python 3.12](https://img.shields.io/badge/Python-3.12-173B70) ![FastAPI](https://img.shields.io/badge/API-FastAPI-16845B) ![React and TypeScript](https://img.shields.io/badge/UI-React%20%2B%20TypeScript-3266A8) ![Streamlit](https://img.shields.io/badge/Host-Streamlit-173B70) ![Scikit-learn](https://img.shields.io/badge/ML-scikit--learn-3266A8)

[GitHub repository](https://github.com/rehan-mehmood-tech/PayCurve-Polynomial-Regression-Machine-Learning) · **Live frontend** (deployment URL pending) · **Backend API** (deployment URL pending)

![PayCurve dashboard running through Streamlit with FastAPI connected](docs/screenshots/dashboard.jpg)

The dashboard connects five workspaces in the original PayCurve interface.

| Workspace | What you can do |
| --- | --- |
| Salary Predictor | Submit age, gender, education, job title, and experience for a model estimate. |
| Career Growth | Explore +2, +5, and +10 year model scenarios with age and experience advancing together. |
| Role Explorer | Search job titles, filter historical records, and compare up to three roles. |
| Compensation Analytics | Filter historical charts and see the record counts and salary statistics for the same selection. |
| Model Intelligence | Inspect the preprocessing, grouped holdout metrics, prediction errors, and limitations. |

<details>
<summary>Application screenshots</summary>

| Salary Predictor | Career Growth |
| --- | --- |
| ![Salary Predictor with a real model estimate](docs/screenshots/salary-predictor.jpg) | ![Career Growth model scenarios](docs/screenshots/career-growth.jpg) |

| Role Explorer | Compensation Analytics |
| --- | --- |
| ![Historical role statistics and comparison controls](docs/screenshots/role-explorer.jpg) | ![Compensation Analytics with historical records](docs/screenshots/compensation-analytics.jpg) |

| Model Intelligence | Mobile view |
| --- | --- |
| ![Model Intelligence with verified evaluation metrics](docs/screenshots/model-intelligence.jpg) | ![Salary Predictor at a 390-pixel viewport](docs/screenshots/mobile.jpg) |

</details>

## Dataset and evaluation

The original [Salary_Data.csv](Salary_Data.csv) contains **6,704 rows**. Historical analytics use **6,698 complete rows** and **191 exact job-title labels**. They retain repeated complete rows because the source has no record identifiers. The raw file contains **4,912 exact repeats** beyond their first occurrences and **6 rows with missing fields**. The historical salary range is **350–250,000**, with a median of **115,000** and a mean of **115,329.25**. Currency, pay period, collection date, and geographic coverage are unspecified.

The [training notebook](polynomial_regression.ipynb) serialized scikit-learn 1.6.1 `PolynomialFeatures` and `LinearRegression` objects. The fixed feature order is **Age → Gender → Education Level → Job Title → Years of Experience**, with **Salary** as the target. The notebook fit ordinal label encoders on the full CSV, filled missing age, experience, and salary with full-dataset means, and performed a random row split. The original artifact reproduces the saved notebook R² of 0.8474. Among those 1,341 test rows, 1,140 had a predictor profile already present in training. The notebook’s printed degree label is stale. The transformer uses **degree 3**, with **56 outputs including the bias term**.

The production model uses the same polynomial regression method. It drops incomplete and exactly repeated rows and splits by the full five-field profile with a fixed seed of 42. If a category is missing from the initial training partition, a whole corresponding profile group is moved into training so the holdout measures performance on known categories. The label encoders and polynomial transformer are fitted on the resulting training split. The stored category classes preserve exact source spellings. No scaling or imputation is applied in production. The original files are kept alongside the [production artifact and evaluation metadata](models/).

| Grouped holdout | Result |
| --- | ---: |
| Training rows | 1,448 |
| Test rows | 339 |
| R² | 0.7822 |
| MAE | 17,495.22 dataset units |
| RMSE | 24,298.78 dataset units |

### Why Polynomial Regression?

Powers and interaction terms allow the fitted surface to curve with age and experience and to represent interactions between inputs. Ordinary least squares fits linear coefficients in that expanded feature space. Cubic terms can amplify outliers and extrapolation. Ordinal IDs also impose arbitrary distances on categories such as job titles, which can affect estimates even when both labels appear in training.

## Architecture

```mermaid
flowchart LR
    U["User browser"] <--> R["React + TypeScript UI"]
    R <-->|Component actions and responses| S["Streamlit component bridge"]
    S <-->|Server-side HTTP| A["FastAPI"]
    A --> P["Training-fitted encoders"]
    P --> F["PolynomialFeatures degree 3"]
    F --> M["LinearRegression"]
    A --> H["Historical analytics"]
    H --> D["Salary_Data.csv"]
```

React manages navigation and form state, with Tailwind CSS and Recharts for layout and visualization. The Streamlit component bridge forwards an allowlist of typed actions and matches replies using request IDs. FastAPI validates requests with Pydantic, loads the model once, and uses pandas and NumPy for historical aggregation. The deployment bundle is checked in under [frontend/dist](frontend/dist) for Streamlit Community Cloud. Render runs the Python API. Git and GitHub track the source, artifacts, and release bundle.

## Run locally

Install Python 3.12. Node.js 22.12+ and pnpm 10.34.3 are needed only when rebuilding the frontend.

```sh
git clone https://github.com/rehan-mehmood-tech/PayCurve-Polynomial-Regression-Machine-Learning.git
cd PayCurve-Polynomial-Regression-Machine-Learning
```

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt -r frontend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open a second PowerShell terminal in the repository root.

```powershell
$env:API_BASE_URL = "http://127.0.0.1:8000"
.\.venv\Scripts\python.exe -m streamlit run frontend/app.py --server.port 8501
```

**macOS or Linux shell**

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt -r frontend/requirements.txt
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open a second terminal in the repository root.

```sh
API_BASE_URL=http://127.0.0.1:8000 .venv/bin/python -m streamlit run frontend/app.py --server.port 8501
```

Open the [local PayCurve UI](http://127.0.0.1:8501) and [local OpenAPI docs](http://127.0.0.1:8000/docs).

**Rebuild after editing React**

```sh
cd "ui ux"
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
```

The build writes `frontend/dist` with paths relative to the component document. Commit that output with React source changes. To rebuild and audit the ML artifacts from the repository root, run `python -m backend.train` in the Python 3.12 environment.

## Deploy

| Service | Setting | Value |
| --- | --- | --- |
| Render | Repository and branch | `rehan-mehmood-tech/PayCurve-Polynomial-Regression-Machine-Learning`, `main` |
| Render | Blueprint and root | [render.yaml](render.yaml), repository root |
| Render | Service, runtime, plan | `paycurve-api`, Python, Free |
| Render | Python environment | `PYTHON_VERSION=3.12.14` |
| Render | Build command | `pip install -r backend/requirements.txt` |
| Render | Start command | `uvicorn backend.main:app --host 0.0.0.0 --port $PORT` |
| Render | Readiness check | `/health` |
| Streamlit Community Cloud | Repository and branch | Same repository, `main` |
| Streamlit Community Cloud | Entrypoint and Python | `frontend/app.py`, Python 3.12 |
| Streamlit Community Cloud | Dependencies | `frontend/requirements.txt` |
| Streamlit Community Cloud | Secret | `API_BASE_URL` set to the Render HTTPS service URL |

For Community Cloud Secrets, use the deployed service address in place of the example host.

```toml
API_BASE_URL = "https://your-render-service.onrender.com"
```

The environment variable takes precedence over the Streamlit secret. A missing or incorrect address surfaces as a backend connection error. On Render, check `/health` and service logs for missing files, model/dataset checksum mismatches, or an incompatible scikit-learn version. Free services can take time to resume after idle periods. [Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Streamlit Community Cloud deployment](https://docs.streamlit.io/deploy/streamlit-community-cloud/deploy-your-app/deploy)

## API

| Method | Endpoint | Response |
| --- | --- | --- |
| GET | `/health` | Readiness and availability of the dataset and model. |
| GET | `/model-info` | Model dimensions, supported profiles, holdout metrics, and evaluation points. |
| GET | `/dataset-summary` | Raw and complete counts, historical salary statistics, category values, and ranges. |
| GET | `/analytics` | Filtered salary statistics, distributions, and chart series. |
| GET | `/roles` | Job titles, selected-role summary, ranked historical medians, and comparisons. |
| POST | `/predict` | Salary estimate, units, model details, and profile warnings. |
| POST | `/career-scenarios` | Baseline estimate, experience curve, and record for each requested horizon. |

Both POST routes take the same JSON profile. Salary amounts are in dataset units.

```json
{
  "age": 34,
  "gender": "Female",
  "education_level": "Bachelor's",
  "job_title": "Software Engineer",
  "years_of_experience": 8
}
```

Example response from `POST /predict` against the committed model.

```json
{
  "predicted_salary": 113185.48243319825,
  "currency_unit": "Dataset units",
  "model_name": "Polynomial Regression",
  "polynomial_degree": 3,
  "warnings": []
}
```

Example `GET /health` response.

```json
{"status": "ready", "model": true, "dataset": true}
```

Analytics and role routes accept `job_title`, `education_level`, `gender`, `experience_min`, `experience_max`, `age_min`, and `age_max` as query parameters. Role comparisons use repeated `compare` parameters, up to three. Those comparisons inherit education, gender, age, and experience filters. Empty data selections return zero records and null salary statistics. Unsupported profiles return HTTP 422. Unavailable services return HTTP 503.

## Verification

With the project environment active, install the test dependencies and run the automated checks.

```sh
python -m pip install -r tests/requirements.txt
python -m pytest -q tests/test_paycurve.py
python -m playwright install chromium
python -m tests.browser_check
```

Python checks cover the original artifacts, encoding parity, holdout isolation, model output validation, all API routes, and missing artifacts. The browser check uses the live local services and exercises navigation, prediction, validation, reset, scenarios, role comparison, and analytics. It checks each page at ten viewport sizes from **1920×1080** to **320×568**. Set `PAYCURVE_TEST_OFFLINE` to the address of a test Streamlit instance pointed at an unreachable backend to cover offline and retry behavior. Set `PAYCURVE_CAPTURE_SCREENSHOTS=1` to refresh the documentation images.

Verified with Python 3.12.14 and Chrome. All 20 Python tests, the frozen-lockfile install, the TypeScript check, the production build, and the full browser suite passed.

## Limitations

- Historical source coverage and group sizes vary. The case and spelling of education and role labels follow the source.
- Scatterplots sample up to 500 records per view. Historical aggregates use all matching complete records. Role leaderboards require at least five distinct matching observations.
- The predictor enforces observed age and experience bounds and flags sparse profile combinations and salary estimates outside the observed training range. It returns the unadjusted estimate so unusual model behavior is visible.
- Gender is a legacy model input. The historical data and estimates can reflect bias and are unsuitable for making individual pay or hiring decisions.
- The holdout measures within-dataset performance for known categories. Predictive performance can change with employers, occupations, time periods, or populations outside this data. Career scenarios are hypothetical model outputs.

## Credits

Special thanks to Sir Zeeshan Ali for his mentorship and guidance in exploring practical Machine Learning applications.

**Rehan Mehmood** · [GitHub](https://github.com/rehan-mehmood-tech)
