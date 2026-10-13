from starlette.middleware.base import BaseHTTPMiddleware

class IdempotencyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        # Pass-through implementation to allow server to boot
        response = await call_next(request)
        return response
