#!/usr/bin/env python3

import sqlite3
import os

DB_PATH = os.environ.get('DB_PATH', 'glucose.db')


def create_schema(conn):
    """
    Create database schema with tables and indexes.
    Single source of truth for schema definition.
    
    Args:
        conn: SQLite database connection
    """
    cursor = conn.cursor()
    
    # Create glucose table
    cursor.execute('''
    CREATE TABLE glucose (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp DATETIME NOT NULL,
        level INTEGER NOT NULL
    )
    ''')
    cursor.execute('CREATE INDEX idx_glucose_timestamp ON glucose(timestamp)')
    
    # Create insulin table
    cursor.execute('''
    CREATE TABLE insulin (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp DATETIME NOT NULL,
        level REAL NOT NULL
    )
    ''')
    cursor.execute('CREATE INDEX idx_insulin_timestamp ON insulin(timestamp)')
    
    # Create nutrition table
    cursor.execute('''
    CREATE TABLE nutrition (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nutrition_name TEXT NOT NULL,
        kcal REAL NOT NULL,
        weight REAL NOT NULL,
        kcal_per_gram REAL GENERATED ALWAYS AS (kcal / weight) STORED
    )
    ''')
    
    # Create intake table
    cursor.execute('''
    CREATE TABLE intake (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nutrition_id INTEGER REFERENCES nutrition(id),
        timestamp DATETIME NOT NULL,
        nutrition_amount REAL NOT NULL,
        nutrition_kcal REAL NOT NULL
    )
    ''')
    cursor.execute('CREATE INDEX idx_intake_timestamp ON intake(timestamp)')
    cursor.execute('CREATE INDEX idx_intake_nutrition_id ON intake(nutrition_id)')
    
    # Create supplements table (master)
    cursor.execute('''
    CREATE TABLE supplements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        supplement_name TEXT NOT NULL,
        default_amount REAL NOT NULL DEFAULT 1
    )
    ''')
    
    # Create supplement_intake table
    cursor.execute('''
    CREATE TABLE supplement_intake (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp DATETIME NOT NULL,
        supplement_id INTEGER REFERENCES supplements(id),
        supplement_amount REAL NOT NULL
    )
    ''')
    cursor.execute('CREATE INDEX idx_supplement_intake_timestamp ON supplement_intake(timestamp)')
    cursor.execute('CREATE INDEX idx_supplement_intake_supplement_id ON supplement_intake(supplement_id)')
    
    # Create event table
    cursor.execute('''
    CREATE TABLE event (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp DATETIME NOT NULL,
        event_name TEXT NOT NULL,
        event_notes TEXT
    )
    ''')
    cursor.execute('CREATE INDEX idx_event_timestamp ON event(timestamp)')

    ensure_ui_tables(conn)


def ensure_ui_tables(conn):
    """Create UI helper tables if they do not already exist."""
    cursor = conn.cursor()

    cursor.execute('''
    CREATE TABLE IF NOT EXISTS ui_feeding_schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT DEFAULT '',
        time_of_day TEXT NOT NULL,
        nutrition_id INTEGER NOT NULL REFERENCES nutrition(id),
        nutrition_amount REAL NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1
    )
    ''')

    cursor.execute('''
    CREATE TABLE IF NOT EXISTS ui_feeding_schedule_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        schedule_date TEXT NOT NULL,
        schedule_id INTEGER NOT NULL REFERENCES ui_feeding_schedules(id) ON DELETE CASCADE,
        intake_id INTEGER NOT NULL REFERENCES intake(id) ON DELETE CASCADE,
        UNIQUE(schedule_date, schedule_id),
        UNIQUE(intake_id)
    )
    ''')
    cursor.execute('''
    CREATE INDEX IF NOT EXISTS idx_ui_feeding_schedule_links_date
    ON ui_feeding_schedule_links(schedule_date)
    ''')

    cursor.execute('''
    CREATE TABLE IF NOT EXISTS ui_intake_presets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        default_time TEXT
    )
    ''')

    cursor.execute('''
    CREATE TABLE IF NOT EXISTS ui_intake_preset_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        preset_id INTEGER NOT NULL REFERENCES ui_intake_presets(id) ON DELETE CASCADE,
        item_type TEXT NOT NULL CHECK(item_type IN ('nutrition', 'supplement')),
        item_id INTEGER NOT NULL,
        amount REAL NOT NULL
    )
    ''')
    cursor.execute('''
    CREATE INDEX IF NOT EXISTS idx_ui_intake_preset_items_preset_id
    ON ui_intake_preset_items(preset_id)
    ''')

    conn.commit()


def init_database():
    """Initialize production database if it doesn't exist"""
    if os.path.exists(DB_PATH):
        print(f"Database {DB_PATH} already exists. Skipping creation.")
        return
    
    conn = sqlite3.connect(DB_PATH)
    create_schema(conn)
    conn.close()
    
    print(f"Database {DB_PATH} created successfully!")


if __name__ == '__main__':
    init_database()
