from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

Label = Annotated[str, Field(min_length=1, max_length=150)]
Age = Annotated[int, Field(ge=0, le=120)]
Experience = Annotated[float, Field(ge=0, le=120)]
Range = tuple[float, float]


class InputError(ValueError):
    """A user-correctable profile or filter constraint."""


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Profile(Request):
    age: Age
    gender: Label
    education_level: Label
    job_title: Label
    years_of_experience: Experience


class Filters(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    job_title: Label | None = None
    education_level: Label | None = None
    gender: Label | None = None
    experience_min: Experience | None = None
    experience_max: Experience | None = None
    age_min: Age | None = None
    age_max: Age | None = None


class RoleFilters(Filters):
    compare: list[Label] = Field(default_factory=list, max_length=3)


class Options(BaseModel):
    gender: list[str]
    education_level: list[str]
    job_title: list[str]
    age_range: Range
    experience_range: Range


class SalaryStats(BaseModel):
    record_count: int
    min_salary: float | None
    max_salary: float | None
    median_salary: float | None
    average_salary: float | None


class DatasetSummary(SalaryStats):
    raw_records: int
    incomplete_records: int
    exact_duplicates: int
    unique_job_titles: int
    input_features: int
    currency_unit: str
    options: Options


class Point(BaseModel):
    x: float
    salary: float


class NamedCount(BaseModel):
    name: str
    count: int


class EducationStats(SalaryStats):
    education: str


class Analytics(SalaryStats):
    unique_job_titles: int
    education_count: int
    histogram: list[NamedCount]
    by_gender: list[NamedCount]
    by_education: list[EducationStats]
    experience_scatter: list[Point]
    experience_trend: list[Point]
    age_scatter: list[Point]


class RoleStats(SalaryStats):
    job_title: str
    average_experience: float | None


class Roles(BaseModel):
    roles: list[str]
    selected: RoleStats | None
    scatter: list[Point]
    top: list[RoleStats]
    comparison: list[RoleStats]


class Metrics(BaseModel):
    r2: float
    mae: float
    rmse: float
    training_samples: int
    test_samples: int


class EvaluationPoint(BaseModel):
    actual: float
    predicted: float
    residual: float


class ModelInfo(BaseModel):
    algorithm: str
    polynomial_degree: int
    prediction_target: str
    input_features: int
    expanded_features: int
    include_bias: bool
    sklearn_version: str
    options: Options
    metrics: Metrics
    evaluation_protocol: str
    evaluation_points: list[EvaluationPoint]


class Prediction(BaseModel):
    predicted_salary: float
    currency_unit: str
    model_name: str
    polynomial_degree: int
    warnings: list[str]


class Scenario(BaseModel):
    years_ahead: Literal[2, 5, 10]
    age: int
    experience: float
    predicted_salary: float | None = None
    difference: float | None = None
    percentage_difference: float | None = None
    reason: str | None = None
    warnings: list[str] = Field(default_factory=list)


class CareerScenarios(BaseModel):
    baseline: Prediction
    curve: list[Point]
    scenarios: list[Scenario]
