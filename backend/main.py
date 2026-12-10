import logging
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .analytics_service import AnalyticsService
from .dataset import load_dataset
from .model_service import ModelService
from .schemas import (
    Analytics, CareerScenarios, DatasetSummary, Filters, InputError, ModelInfo,
    Prediction, Profile, RoleFilters, Roles,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(api):
    api.state.analytics = None
    api.state.model = None
    try:
        api.state.analytics = AnalyticsService(load_dataset())
    except Exception:
        logger.exception("Salary dataset failed to load")
    try:
        api.state.model = ModelService()
    except Exception:
        logger.exception("Production salary model failed to load")
    yield


app = FastAPI(title="PayCurve API", version="1.0.0", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request, error):
    return JSONResponse(status_code=422, content={"detail": [
        {"field": ".".join(map(str, issue["loc"][1:])), "message": issue["msg"]}
        for issue in error.errors()
    ]})


@app.exception_handler(InputError)
async def invalid_value(_request, error):
    return JSONResponse(status_code=422, content={"detail": str(error)})


@app.exception_handler(ArithmeticError)
async def invalid_estimate(_request, _error):
    logger.error("Salary inference produced a nonfinite result")
    return JSONResponse(status_code=500, content={"detail": "The model could not produce a finite estimate."})


def service(request, name):
    current = getattr(request.app.state, name, None)
    if current is None:
        raise HTTPException(status_code=503, detail=f"PayCurve {name} is unavailable.")
    return current


@app.get("/health")
def health(request: Request):
    model = request.app.state.model is not None
    dataset = request.app.state.analytics is not None
    return JSONResponse(
        status_code=200 if model and dataset else 503,
        content={"status": "ready" if model and dataset else "unavailable", "model": model, "dataset": dataset},
    )


@app.get("/model-info", response_model=ModelInfo)
def model_info(request: Request):
    return service(request, "model").info


@app.get("/dataset-summary", response_model=DatasetSummary)
def dataset_summary(request: Request):
    return service(request, "analytics").summary


@app.get("/analytics", response_model=Analytics)
def analytics(request: Request, filters: Annotated[Filters, Query()]):
    return service(request, "analytics").analytics(filters)


@app.get("/roles", response_model=Roles)
def roles(request: Request, filters: Annotated[RoleFilters, Query()]):
    return service(request, "analytics").roles(filters)


@app.post("/predict", response_model=Prediction)
def predict(request: Request, profile: Profile):
    return service(request, "model").predict(profile)


@app.post("/career-scenarios", response_model=CareerScenarios)
def career_scenarios(request: Request, profile: Profile):
    return service(request, "model").career_scenarios(profile)
