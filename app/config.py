import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
    TZ_BR = ZoneInfo(os.getenv("TZ", "America/Sao_Paulo"))
except Exception:
    TZ_BR = timezone(timedelta(hours=-3))

def hoje_br() -> date:
    """Retorna a data atual no fuso horário do Brasil (America/Sao_Paulo / UTC-3)."""
    return datetime.now(TZ_BR).date()

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DATA_DIR / 'study_cycle.db'}")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)
