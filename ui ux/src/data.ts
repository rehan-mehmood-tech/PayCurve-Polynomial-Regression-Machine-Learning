import type { Options, SalaryPredictionRequest } from "./types";

const wholeNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
export const formatSalary = (value: number | null) => value === null ? "—" : wholeNumber.format(value);

export function startingProfile(options: Options): SalaryPredictionRequest {
  const prefer = (value: string, allowed: string[]) => allowed.includes(value) ? value : allowed[0];
  const fit = (value: number, [min, max]: [number, number]) => Math.min(max, Math.max(min, value));
  return {
    age: fit(34, options.age_range),
    gender: prefer("Female", options.gender),
    education_level: prefer("Bachelor's", options.education_level),
    job_title: prefer("Software Engineer", options.job_title),
    years_of_experience: fit(8, options.experience_range),
  };
}
