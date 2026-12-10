"""Audit the notebook exports and build the evaluated production artifact."""

import hashlib
import json
import pickle

import numpy as np
import sklearn
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.preprocessing import PolynomialFeatures
from threadpoolctl import threadpool_limits

from .analytics_service import options
from .dataset import CATEGORIES, DATASET, FEATURES, MODEL_DIR, ROOT, TARGET, load_dataset
from .preprocessing import encode, fit_encoders

PROTOCOL = (
    "Seed 42 grouped holdout by all five profile fields after dropping incomplete and exact "
    "duplicate rows. Categories absent from the initial training partition are represented by "
    "moving whole profile groups. Encoders and polynomial expansion are fitted on training rows."
)


def metrics(actual, predicted, train_size):
    return {
        "r2": r2_score(actual, predicted),
        "mae": mean_absolute_error(actual, predicted),
        "rmse": root_mean_squared_error(actual, predicted),
        "training_samples": train_size,
        "test_samples": len(actual),
    }


def audit_original(raw):
    # These two fixed files are the original, trusted repository artifacts.
    with (ROOT / "poly_features (1).pkl").open("rb") as handle:
        poly = pickle.load(handle)
    with (ROOT / "poly_regression_model (1).pkl").open("rb") as handle:
        estimator = pickle.load(handle)

    frame = raw.copy()
    columns = ["Years of Experience", "Age", TARGET]
    frame[columns] = frame[columns].fillna(frame[columns].mean())
    encoders = fit_encoders(frame)
    train, test = train_test_split(frame, test_size=0.2, random_state=42)
    x_train = encode(train, encoders)
    x_test = encode(test, encoders)
    predictions = estimator.predict(poly.transform(x_test))
    refit = LinearRegression().fit(poly.transform(x_train), train[TARGET])
    leakage = test[FEATURES].merge(train[FEATURES].drop_duplicates(), on=FEATURES)
    return {
        "scikit_learn_version": sklearn.__version__,
        "feature_order": poly.feature_names_in_.tolist(),
        "degree": poly.degree,
        "include_bias": poly.include_bias,
        "expanded_features": poly.n_output_features_,
        "estimator_inputs": estimator.n_features_in_,
        "refit_prediction_max_absolute_difference": float(
            np.max(np.abs(refit.predict(poly.transform(x_test)) - predictions))
        ),
        "test_profiles_also_in_training": len(leakage),
        "notebook_split_metrics_with_leakage": metrics(test[TARGET], predictions, len(train)),
        "original_label_classes": {
            column: [str(value) if isinstance(value, str) else None for value in encoder.classes_]
            for column, encoder in encoders.items()
        },
    }


def partitions(raw):
    frame = raw.dropna().drop_duplicates().reset_index(drop=True)
    groups = frame.groupby(FEATURES, sort=False).ngroup()
    splitter = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_index, _ = next(splitter.split(frame, groups=groups))
    train_groups = set(groups.iloc[train_index])
    for column in CATEGORIES:
        missing = set(frame[column]) - set(frame.loc[groups.isin(train_groups), column])
        for label in sorted(missing):
            train_groups.add(int(groups[frame[column] == label].iloc[0]))
    in_training = groups.isin(train_groups)
    return frame.loc[in_training], frame.loc[~in_training]


def build():
    raw = load_dataset()
    original = audit_original(raw)
    train, test = partitions(raw)
    encoders = fit_encoders(train)
    poly = PolynomialFeatures(degree=3, include_bias=True)
    estimator = LinearRegression().fit(poly.fit_transform(encode(train, encoders)), train[TARGET])
    predictions = estimator.predict(poly.transform(encode(test, encoders)))
    support = (
        train.groupby(FEATURES[1:4])["Years of Experience"]
        .agg(["min", "max"])
        .apply(tuple, axis=1)
        .to_dict()
    )
    artifact = {
        "encoders": encoders,
        "polynomial": poly,
        "estimator": estimator,
        "profile_support": support,
        "minimum_age_minus_experience": float((train["Age"] - train["Years of Experience"]).min()),
        "salary_range": (float(train[TARGET].min()), float(train[TARGET].max())),
    }
    metadata = {
        "algorithm": "Polynomial Regression",
        "polynomial_degree": poly.degree,
        "prediction_target": TARGET,
        "input_features": poly.n_features_in_,
        "expanded_features": poly.n_output_features_,
        "include_bias": poly.include_bias,
        "sklearn_version": sklearn.__version__,
        "options": options(train),
        "metrics": metrics(test[TARGET], predictions, len(train)),
        "evaluation_protocol": PROTOCOL,
        "evaluation_points": [
            {"actual": actual, "predicted": predicted, "residual": actual - predicted}
            for actual, predicted in zip(test[TARGET], predictions)
        ],
    }
    MODEL_DIR.mkdir(exist_ok=True)
    binary = pickle.dumps(artifact, protocol=5)
    (MODEL_DIR / "paycurve.pkl").write_bytes(binary)
    (MODEL_DIR / "evaluation.json").write_text(json.dumps({
        **metadata,
        "artifact_sha256": hashlib.sha256(binary).hexdigest(),
        "dataset_sha256": hashlib.sha256(DATASET.read_bytes()).hexdigest(),
        "original_audit": original,
    }, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(json.dumps({"production": metadata["metrics"], "original": {
        key: value for key, value in original.items() if key != "original_label_classes"
    }}, indent=2))


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        build()
