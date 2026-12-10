import json
import math

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sklearn.preprocessing import LabelEncoder

from backend import main
from backend.analytics_service import AnalyticsService
from backend.dataset import CATEGORIES, FEATURES, FIELDS, MODEL_DIR, TARGET, load_dataset
from backend.model_service import ModelService
from backend.preprocessing import encode
from backend.schemas import Profile
from backend.train import audit_original, partitions

PROFILE = {
    "age": 34,
    "gender": "Female",
    "education_level": "Bachelor's",
    "job_title": "Software Engineer",
    "years_of_experience": 8,
}


@pytest.fixture(scope="module")
def api():
    with TestClient(main.app) as client:
        yield client


@pytest.fixture(scope="module")
def model():
    return ModelService()


def test_original_notebook_and_exports():
    audit = audit_original(load_dataset())
    assert audit["feature_order"] == FEATURES
    assert audit["degree"] == 3
    assert audit["include_bias"]
    assert audit["expanded_features"] == audit["estimator_inputs"] == 56
    assert audit["refit_prediction_max_absolute_difference"] < 0.01
    assert audit["test_profiles_also_in_training"] == 1140
    assert audit["notebook_split_metrics_with_leakage"]["r2"] == pytest.approx(0.8474130590)


def test_production_encoding_and_evaluation(model):
    train, test = partitions(load_dataset())
    assert train.merge(test, on=FEATURES).empty
    assert len(train) + len(test) == 1787
    for label in CATEGORIES:
        expected = LabelEncoder().fit(train[label])
        np.testing.assert_array_equal(model.encoders[label].classes_, expected.classes_)
        np.testing.assert_array_equal(model.encoders[label].transform(test[label]), expected.transform(test[label]))

    profile_frame = pd.DataFrame([PROFILE]).rename(columns=FIELDS)
    original_order = encode(profile_frame, model.encoders)
    assert original_order.columns.tolist() == FEATURES
    assert model.poly.transform(original_order).shape == (1, 56)
    expected = model.estimator.predict(model.poly.transform(original_order))[0]
    assert model.predict(Profile(**PROFILE))["predicted_salary"] == pytest.approx(expected)
    assert model.predict(Profile(**PROFILE)) == model.predict(Profile(**PROFILE))
    metadata = json.loads((MODEL_DIR / "evaluation.json").read_text(encoding="utf-8"))
    np.testing.assert_allclose(
        model.estimator.predict(model.poly.transform(encode(test, model.encoders))),
        [point["predicted"] for point in metadata["evaluation_points"]],
    )
    np.testing.assert_allclose(test[TARGET], [point["actual"] for point in metadata["evaluation_points"]])


def test_every_supported_category_and_extremes(model):
    options = model.info.options
    for key in ("gender", "education_level", "job_title"):
        for label in getattr(options, key):
            profile = Profile(**{**PROFILE, key: label})
            result = model.predict(profile)
            salary = result["predicted_salary"]
            assert math.isfinite(salary)
            if not model.salary_range[0] <= salary <= model.salary_range[1]:
                assert "outside the observed training salary range" in " ".join(result["warnings"])
    for age, experience in [(options.age_range[0], options.experience_range[0]),
                            (options.age_range[1], options.experience_range[1])]:
        result = model.predict(Profile(**{**PROFILE, "age": int(age), "years_of_experience": experience}))
        assert math.isfinite(result["predicted_salary"])


def test_health_metadata_and_summary(api):
    assert api.get("/health").json() == {"status": "ready", "model": True, "dataset": True}
    info = api.get("/model-info").json()
    assert info["metrics"]["training_samples"] == 1448
    assert info["metrics"]["test_samples"] == len(info["evaluation_points"]) == 339
    assert info["metrics"]["r2"] == pytest.approx(0.7821979158)
    summary = api.get("/dataset-summary").json()
    assert summary["record_count"] == 6698
    assert summary["raw_records"] == 6704
    assert summary["incomplete_records"] == 6
    assert summary["exact_duplicates"] == 4912
    assert summary["median_salary"] == 115000
    assert summary["currency_unit"] == "Dataset units"


def test_predict_and_scenarios(api):
    prediction = api.post("/predict", json=PROFILE)
    assert prediction.status_code == 200
    scenarios = api.post("/career-scenarios", json=PROFILE)
    assert scenarios.status_code == 200
    payload = scenarios.json()
    assert payload["baseline"]["predicted_salary"] == pytest.approx(prediction.json()["predicted_salary"])
    assert [item["years_ahead"] for item in payload["scenarios"]] == [2, 5, 10]
    for item in payload["scenarios"]:
        advanced = api.post("/predict", json={
            **PROFILE, "age": item["age"], "years_of_experience": item["experience"]
        }).json()
        assert item["predicted_salary"] == pytest.approx(advanced["predicted_salary"])
        assert item["difference"] == pytest.approx(item["predicted_salary"] - payload["baseline"]["predicted_salary"])
    result = api.post("/career-scenarios", json={**PROFILE, "age": 62, "years_of_experience": 34}).json()
    assert all(item["predicted_salary"] is None and item["reason"] for item in result["scenarios"])


@pytest.mark.parametrize("field,value", [
    ("age", 0), ("age", 85), ("age", 32.5), ("age", True), ("age", "34"),
    ("years_of_experience", -1), ("years_of_experience", 34), ("years_of_experience", "NaN"),
    ("job_title", "Unknown role"), ("gender", "Unknown"), ("education_level", "Unknown"),
])
def test_invalid_profiles(api, field, value):
    response = api.post("/predict", json={**PROFILE, field: value})
    assert response.status_code == 422
    assert "predicted_salary" not in response.json()


def test_nonfinite_prediction_fails(api, monkeypatch):
    monkeypatch.setattr(api.app.state.model.estimator, "predict", lambda _: np.array([np.inf]))
    response = api.post("/predict", json=PROFILE)
    assert response.status_code == 500
    assert "finite estimate" in response.json()["detail"]


def test_analytics_filters_and_empty(api):
    raw = load_dataset().dropna()
    filters = [
        ("job_title", "Software Engineer"), ("education_level", "Bachelor's"),
        ("experience_min", 5), ("experience_max", 12), ("age_min", 29), ("age_max", 40),
    ]
    filtered = raw[(raw["Job Title"] == "Software Engineer") & (raw["Education Level"] == "Bachelor's")
                   & raw["Years of Experience"].between(5, 12) & raw["Age"].between(29, 40)]
    response = api.get("/analytics", params=filters)
    assert response.status_code == 200
    result = response.json()
    assert len(filtered) == result["record_count"] == sum(row["count"] for row in result["histogram"])
    assert result["record_count"] == sum(row["count"] for row in result["by_gender"])
    assert result["record_count"] == sum(row["record_count"] for row in result["by_education"])
    assert result["median_salary"] == pytest.approx(filtered[TARGET].median())
    full = api.get("/analytics").json()
    assert len(full["experience_scatter"]) == len(full["age_scatter"]) == 500
    empty = api.get("/analytics", params={"age_min": 80}).json()
    assert empty["record_count"] == 0 and empty["median_salary"] is None
    assert empty["experience_scatter"] == empty["by_education"] == []
    assert api.get("/analytics", params={"age_min": 45, "age_max": 25}).status_code == 422


def test_role_filters_and_comparison(api):
    response = api.get("/roles", params=[
        ("job_title", "Software Engineer"), ("gender", "Female"), ("experience_min", 5),
        ("compare", "Software Engineer"), ("compare", "Data Analyst"),
    ])
    assert response.status_code == 200
    result = response.json()
    assert result["selected"] == result["comparison"][0]
    assert result["selected"]["record_count"] > 0
    assert [item["job_title"] for item in result["comparison"]] == ["Software Engineer", "Data Analyst"]
    assert api.get("/roles", params={"compare": "Unknown role"}).status_code == 422
    empty = api.get("/roles", params={"job_title": "Software Engineer", "age_min": 80}).json()
    assert empty["selected"]["record_count"] == 0
    assert empty["selected"]["average_experience"] is None


def test_missing_artifact_returns_service_unavailable(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "ModelService", lambda: ModelService(model_dir=tmp_path))
    with TestClient(main.app) as client:
        assert client.get("/health").status_code == 503
        assert client.get("/model-info").status_code == 503
        assert client.post("/predict", json=PROFILE).status_code == 503
        assert client.get("/dataset-summary").status_code == 200
        assert client.get("/dataset-summary").json() == AnalyticsService(load_dataset()).summary
