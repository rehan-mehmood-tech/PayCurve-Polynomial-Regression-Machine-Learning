export type Bounds = [number, number];

export interface SalaryPredictionRequest {
  age: number;
  gender: string;
  education_level: string;
  job_title: string;
  years_of_experience: number;
}

export interface SalaryPredictionResponse {
  predicted_salary: number;
  currency_unit: string;
  model_name: string;
  polynomial_degree: number;
  warnings: string[];
}

export interface Options {
  gender: string[];
  education_level: string[];
  job_title: string[];
  age_range: Bounds;
  experience_range: Bounds;
}

export interface SalaryStats {
  record_count: number;
  min_salary: number | null;
  max_salary: number | null;
  median_salary: number | null;
  average_salary: number | null;
}

export interface DatasetSummary extends SalaryStats {
  raw_records: number;
  incomplete_records: number;
  exact_duplicates: number;
  unique_job_titles: number;
  input_features: number;
  currency_unit: string;
  options: Options;
}

export interface RoleStatistics extends SalaryStats {
  job_title: string;
  average_experience: number | null;
}

export interface AnalyticsFilters {
  job_title?: string;
  education_level?: string;
  gender?: string;
  experience_min?: number;
  experience_max?: number;
  age_min?: number;
  age_max?: number;
}

export interface Point {
  x: number;
  salary: number;
}

export interface NamedCount {
  name: string;
  count: number;
}

export interface Analytics extends SalaryStats {
  unique_job_titles: number;
  education_count: number;
  histogram: NamedCount[];
  by_gender: NamedCount[];
  by_education: (SalaryStats & { education: string })[];
  experience_scatter: Point[];
  experience_trend: Point[];
  age_scatter: Point[];
}

export interface Roles {
  roles: string[];
  selected: RoleStatistics | null;
  scatter: Point[];
  top: RoleStatistics[];
  comparison: RoleStatistics[];
}

export interface CareerScenarios {
  baseline: SalaryPredictionResponse;
  curve: Point[];
  scenarios: {
    years_ahead: number;
    age: number;
    experience: number;
    predicted_salary: number | null;
    difference: number | null;
    percentage_difference: number | null;
    reason: string | null;
    warnings: string[];
  }[];
}

export interface ModelMetadata {
  algorithm: string;
  polynomial_degree: number;
  prediction_target: string;
  input_features: number;
  expanded_features: number;
  include_bias: boolean;
  sklearn_version: string;
  options: Options;
  metrics: {
    r2: number;
    mae: number;
    rmse: number;
    training_samples: number;
    test_samples: number;
  };
  evaluation_protocol: string;
  evaluation_points: { actual: number; predicted: number; residual: number }[];
}

export interface Bootstrap {
  model: ModelMetadata;
  summary: DatasetSummary;
  analytics: Analytics;
}
