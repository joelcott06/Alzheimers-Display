import duckdb
import pandas as pd

con = duckdb.connect("data/processed/alzheimers_research.duckdb")

# List all tables
tables = con.execute("SHOW TABLES").fetchall()
for table in tables:#
    print(table[0])
    print(con.execute(f"SELECT * FROM {table[0]}").df())