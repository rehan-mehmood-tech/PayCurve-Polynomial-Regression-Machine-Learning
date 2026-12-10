import numpy as np
from sklearn.preprocessing import LabelEncoder

from .dataset import CATEGORIES, FEATURES


def fit_encoders(frame):
    return {column: LabelEncoder().fit(frame[column]) for column in CATEGORIES}


def encode(frame, encoders):
    encoded = frame.loc[:, FEATURES].copy()
    for column in CATEGORIES:
        encoded[column] = encoders[column].transform(encoded[column])
    return encoded.astype(np.float64)
