from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from database import create_tables, engine, list_tables, test_db_connection
from routers.auth import router as auth_router
from routers.tenders import router as tenders_router
from routers.analytics import router as analytics_router
from routers.scraper import router as scraper_router
from routers.alerts import router as alerts_router



@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Starting Tender Watch Pro API...")
    await create_tables()
    print("Database connected and tables checked.")
    yield
    await engine.dispose()
    print("Database connection closed.")


app = FastAPI(
    title="Tender Watch Pro API",
    version="1.0.0",
    lifespan=lifespan,

)
app.include_router(auth_router, prefix="/auth", tags=["Auth"])
app.include_router(tenders_router, prefix="/tenders", tags=["Tenders"])
app.include_router(analytics_router, prefix="/analytics", tags=["Analytics"])
app.include_router(scraper_router, prefix="/scraper", tags=["Scraper"])
app.include_router(alerts_router, prefix="/alerts", tags=["Alerts"])

@app.get("/")
def home():
    return {
        "message": "Tender Watch Pro API Running",
        "docs": "/docs",
        "health": "/health",
        "db_test": "/db-test",
        "db_tables": "/db-tables",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "Tender Watch Pro API",
    }


@app.get("/db-test")
async def db_test():
    db_info = await test_db_connection()

    return {
        "connected": True,
        "database": db_info["database"],
        "user": db_info["user"],
    }


@app.get("/db-ping")
async def db_ping():
    async with engine.connect() as connection:
        result = await connection.execute(text("SELECT 1"))
        value = result.scalar()

    return {
        "postgres": "connected",
        "result": value,
    }


@app.get("/db-tables")
async def db_tables():
    tables = await list_tables()

    return {
        "count": len(tables),
        "tables": tables,
    }
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)