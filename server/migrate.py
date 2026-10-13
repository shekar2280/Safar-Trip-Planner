import sys
import os
from sqlalchemy import text

sys.path.append(os.path.dirname(__file__))

from app.database import engine, Base
from app import models

def run_migrations():
    print("Creating new tables...")
    Base.metadata.create_all(bind=engine)
    print("Running migrations...")
    with engine.connect() as conn:
        # Add columns if they do not exist
        conn.execute(text("ALTER TABLE user_trips ADD COLUMN IF NOT EXISTS last_known_lat FLOAT;"))
        conn.execute(text("ALTER TABLE user_trips ADD COLUMN IF NOT EXISTS last_known_lon FLOAT;"))
        conn.commit()
    print("Database tables update complete.")

if __name__ == "__main__":
    run_migrations()
