"""One error shape for the whole API:

    {"detail": {"message": "Human readable summary", "code": "photo_type",
                "errors": [{"field": "photo", "message": "...", "code": "photo_type"}]}}

`code` is a stable machine readable name, so the frontend can show the message in the user's language.
"""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    def __init__(self, status_code: int, message: str, errors: list[dict] | None = None, code: str | None = None):
        self.status_code = status_code
        self.message = message
        self.errors = errors or []
        self.code = code


def error_body(message: str, errors: list[dict] | None = None, code: str | None = None) -> dict:
    return {"detail": {"message": message, "code": code, "errors": errors or []}}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError):
        return JSONResponse(error_body(exc.message, exc.errors, exc.code), status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError):
        errors = [
            {"field": ".".join(str(p) for p in e["loc"][1:]) or str(e["loc"][0]), "message": e["msg"]}
            for e in exc.errors()
        ]
        return JSONResponse(error_body("The request is not valid.", errors, "invalid_request"), status_code=422)
