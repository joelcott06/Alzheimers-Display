
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"

app = FastAPI(
    title="Alzheimer's Research Platform",
    description="UK and global Alzheimer's and dementia research platform.",
    version="1.0.0"
)

# Allow the Live Server development frontend to call the API
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve frontend assets only when the folders exist.
for route, directory_name in [
    ("/css", "css"),
    ("/js", "js"),
    ("/assets", "assets"),
]:
    directory = FRONTEND_DIR / directory_name
    if directory.exists():
        app.mount(route, StaticFiles(directory=directory), name=directory_name)

# Serve the dashboard at /frontend/index.html, including its relative assets.
app.mount("/frontend", StaticFiles(directory=FRONTEND_DIR), name="frontend")


@app.get("/")
def home():
    return FileResponse(BASE_DIR / "index.html")



@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "platform": "Alzheimer's Research Platform"
    }


@app.get("/api/overview")
def overview():
    return {
        "platform": "Alzheimer's Research Platform",
        "coverage": ["United Kingdom", "Global"],
        "connected_datasets": 0,
        "data_status": "Awaiting integration"
    }
