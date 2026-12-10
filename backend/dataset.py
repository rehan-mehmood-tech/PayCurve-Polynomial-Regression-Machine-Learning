from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DATASET = ROOT / "Salary_Data.csv"
MODEL_DIR = ROOT / "models"
FEATURES = ["Age", "Gender", "Education Level", "Job Title", "Years of Experience"]
CATEGORIES = ["Gender", "Education Level", "Job Title"]
FIELDS = dict(zip(
    ["age", "gender", "education_level", "job_title", "years_of_experience"], FEATURES
))
TARGET = "Salary"
UNIT = "Dataset units"


def load_dataset(path=DATASET):
    frame = pd.read_csv(path, encoding="utf-8-sig")
    if list(frame.columns) != [*FEATURES, TARGET]:
        raise ValueError("Unexpected salary dataset schema")
    return frame
