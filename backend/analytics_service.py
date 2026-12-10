import numpy as np

from .dataset import FEATURES, FIELDS, TARGET, UNIT
from .schemas import InputError

BANDS = [0, 40_000, 80_000, 120_000, 160_000, 200_000, 240_000, np.inf]
BAND_LABELS = ["<40k", "40–80k", "80–120k", "120–160k", "160–200k", "200–240k", "240k+"]


def options(frame):
    return {
        **{
            key: sorted(frame[FIELDS[key]].unique().tolist(), key=str.casefold)
            for key in ("gender", "education_level", "job_title")
        },
        "age_range": bounds(frame["Age"]),
        "experience_range": bounds(frame["Years of Experience"]),
    }


def bounds(series):
    return [float(series.min()), float(series.max())]


def salary_stats(frame):
    salary = frame[TARGET]
    return {
        "record_count": len(frame),
        "min_salary": float(salary.min()) if len(frame) else None,
        "max_salary": float(salary.max()) if len(frame) else None,
        "median_salary": float(salary.median()) if len(frame) else None,
        "average_salary": float(salary.mean()) if len(frame) else None,
    }


def scatter(frame, column, limit=500):
    # Sample rows uniformly with a stable seed. Aggregates always use all matches.
    if len(frame) > limit:
        frame = frame.sample(n=limit, random_state=42)
    return [{"x": x, "salary": y} for x, y in frame[[column, TARGET]].itertuples(index=False, name=None)]


def role_stats(frame, title):
    return {
        **salary_stats(frame),
        "job_title": title,
        "average_experience": float(frame["Years of Experience"].mean()) if len(frame) else None,
    }


class AnalyticsService:
    def __init__(self, raw):
        self.records = raw.dropna().copy()
        self.options = options(self.records)
        self.summary = {
            **salary_stats(self.records),
            "raw_records": len(raw),
            "incomplete_records": len(raw) - len(self.records),
            "exact_duplicates": int(raw.duplicated().sum()),
            "unique_job_titles": len(self.options["job_title"]),
            "input_features": len(FEATURES),
            "currency_unit": UNIT,
            "options": self.options,
        }

    def filtered(self, filters, *, include_role=True):
        frame = self.records
        for key in ("job_title", "education_level", "gender"):
            value = getattr(filters, key)
            if value is not None:
                if value not in self.options[key]:
                    raise InputError(f"Unknown {key.replace('_', ' ')}.")
                if key != "job_title" or include_role:
                    frame = frame[frame[FIELDS[key]] == value]
        for key, column in (("age", "Age"), ("experience", "Years of Experience")):
            lower = getattr(filters, f"{key}_min")
            upper = getattr(filters, f"{key}_max")
            if lower is not None and upper is not None and lower > upper:
                raise InputError(f"Minimum {key} must be at most maximum {key}.")
            if lower is not None:
                frame = frame[frame[column] >= lower]
            if upper is not None:
                frame = frame[frame[column] <= upper]
        return frame

    def analytics(self, filters):
        frame = self.filtered(filters)
        histogram, _ = np.histogram(frame[TARGET], bins=BANDS)
        return {
            **salary_stats(frame),
            "unique_job_titles": int(frame["Job Title"].nunique()),
            "education_count": int(frame["Education Level"].nunique()),
            "histogram": [{"name": name, "count": int(count)} for name, count in zip(BAND_LABELS, histogram)],
            "by_gender": [{"name": name, "count": int(count)} for name, count in frame["Gender"].value_counts().items()],
            "by_education": [
                {"education": name, **salary_stats(group)}
                for name, group in frame.groupby("Education Level")
            ],
            "experience_scatter": scatter(frame, "Years of Experience"),
            "experience_trend": [
                {"x": x, "salary": y}
                for x, y in frame.groupby("Years of Experience")[TARGET].mean().items()
            ],
            "age_scatter": scatter(frame, "Age"),
        }

    def roles(self, filters):
        frame = self.filtered(filters, include_role=False)
        titles = self.options["job_title"]
        if any(title not in titles for title in filters.compare):
            raise InputError("Unknown comparison job title.")
        job = filters.job_title
        selected = frame[frame["Job Title"] == job] if job else frame.iloc[0:0]
        top = [
            role_stats(group, title)
            for title, group in frame.groupby("Job Title")
            if len(group.drop_duplicates()) >= 5
        ]
        top.sort(key=lambda role: (-role["median_salary"], role["job_title"]))
        return {
            "roles": titles,
            "selected": role_stats(selected, job) if job else None,
            "scatter": scatter(selected, "Years of Experience"),
            "top": top[:7],
            "comparison": [
                role_stats(frame[frame["Job Title"] == title], title)
                for title in dict.fromkeys(filters.compare)
            ],
        }
