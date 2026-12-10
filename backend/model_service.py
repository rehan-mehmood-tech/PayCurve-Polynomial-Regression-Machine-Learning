import hashlib
import json
import pickle

import numpy as np
import pandas as pd
import sklearn

from .dataset import DATASET, FEATURES, FIELDS, MODEL_DIR, UNIT
from .preprocessing import encode
from .schemas import InputError, ModelInfo


class ModelService:
    def __init__(self, model_dir=MODEL_DIR, dataset_path=DATASET):
        metadata = json.loads((model_dir / "evaluation.json").read_text(encoding="utf-8"))
        binary = (model_dir / "paycurve.pkl").read_bytes()
        if metadata["sklearn_version"] != sklearn.__version__:
            raise ValueError("Unexpected scikit-learn version for PayCurve artifacts")
        if hashlib.sha256(binary).hexdigest() != metadata["artifact_sha256"]:
            raise ValueError("Production model and evaluation metadata do not match")
        if hashlib.sha256(dataset_path.read_bytes()).hexdigest() != metadata["dataset_sha256"]:
            raise ValueError("Production dataset and evaluation metadata do not match")
        # Only the fixed, version-controlled model file is deserialized.
        artifact = pickle.loads(binary)
        self.poly = artifact["polynomial"]
        self.estimator = artifact["estimator"]
        self.encoders = artifact["encoders"]
        self.support = artifact["profile_support"]
        self.minimum_start_age = artifact["minimum_age_minus_experience"]
        self.salary_range = artifact["salary_range"]
        self.info = ModelInfo.model_validate(metadata)
        if (
            self.poly.feature_names_in_.tolist() != FEATURES
            or self.poly.n_output_features_ != self.estimator.n_features_in_
            or self.poly.n_output_features_ != self.info.expanded_features
            or self.poly.degree != self.info.polynomial_degree
            or self.poly.include_bias != self.info.include_bias
            or any(
                set(getattr(self.info.options, key)) != set(self.encoders[FIELDS[key]].classes_)
                for key in ("gender", "education_level", "job_title")
            )
        ):
            raise ValueError("Production model schema does not match its metadata")

    def validate_profile(self, profile):
        for key in ("gender", "education_level", "job_title"):
            if getattr(profile, key) not in getattr(self.info.options, key):
                raise InputError(f"Unsupported {key.replace('_', ' ')}.")
        for label, value, (lower, upper) in (
            ("Age", profile.age, self.info.options.age_range),
            ("Experience", profile.years_of_experience, self.info.options.experience_range),
        ):
            if not lower <= value <= upper:
                raise InputError(f"{label} must be between {lower:g} and {upper:g} years.")
        if profile.age - profile.years_of_experience < self.minimum_start_age:
            raise InputError(
                f"The age and experience imply a starting age below {self.minimum_start_age:g}."
            )

    def estimate(self, profiles):
        frame = pd.DataFrame([profile.model_dump() for profile in profiles]).rename(columns=FIELDS)
        predicted = self.estimator.predict(self.poly.transform(encode(frame, self.encoders)))
        if not np.isfinite(predicted).all():
            raise ArithmeticError("The model could not produce a finite estimate.")
        return [float(value) for value in predicted]

    def warnings(self, profile, salary):
        warnings = []
        support = self.support.get((profile.gender, profile.education_level, profile.job_title))
        if support is None:
            warnings.append("This combination of gender, education and job title was absent from training.")
        elif not support[0] <= profile.years_of_experience <= support[1]:
            warnings.append("Experience falls outside the training range for this combination.")
        if not self.salary_range[0] <= salary <= self.salary_range[1]:
            warnings.append("The unadjusted estimate falls outside the observed training salary range.")
        return warnings

    def prediction(self, profile, salary):
        return {
            "predicted_salary": salary,
            "currency_unit": UNIT,
            "model_name": self.info.algorithm,
            "polynomial_degree": self.info.polynomial_degree,
            "warnings": self.warnings(profile, salary),
        }

    def predict(self, profile):
        self.validate_profile(profile)
        return self.prediction(profile, self.estimate([profile])[0])

    def career_scenarios(self, baseline):
        self.validate_profile(baseline)
        age_min, age_max = self.info.options.age_range
        exp_min, exp_max = self.info.options.experience_range
        lower = max(int(age_min) - baseline.age, int(np.ceil(exp_min - baseline.years_of_experience)))
        upper = min(int(age_max) - baseline.age, int(np.floor(exp_max - baseline.years_of_experience)))
        offsets = range(lower, upper + 1)
        profiles = [
            baseline.model_copy(update={
                "age": baseline.age + offset,
                "years_of_experience": baseline.years_of_experience + offset,
            })
            for offset in offsets
        ]
        predictions = dict(zip(offsets, self.estimate(profiles)))
        base_salary = predictions[0]
        scenarios = []
        for years in (2, 5, 10):
            age = baseline.age + years
            experience = baseline.years_of_experience + years
            scenario = {"years_ahead": years, "age": age, "experience": experience}
            if years in predictions:
                salary = predictions[years]
                difference = salary - base_salary
                scenario.update(
                    predicted_salary=salary,
                    difference=difference,
                    percentage_difference=(100 * difference / base_salary) if base_salary > 0 else None,
                    warnings=self.warnings(profiles[years - lower], salary),
                )
            else:
                scenario["reason"] = "Age or experience exceeds the supported range."
            scenarios.append(scenario)
        return {
            "baseline": self.prediction(baseline, base_salary),
            "curve": [
                {"x": profile.years_of_experience, "salary": predictions[offset]}
                for offset, profile in zip(offsets, profiles)
            ],
            "scenarios": scenarios,
        }
