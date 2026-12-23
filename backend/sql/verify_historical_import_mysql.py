"""Validate on a NEW, isolated temporary MySQL server. Never connects to an existing DB.

Requires installed mysql/mysqld executables; installs nothing. Leaves logs in TEMP.
The checked-in import remains ROLLBACK-only; committed replay tests use an in-memory copy.
"""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time

HERE = Path(__file__).resolve().parent


def main():
    client = shutil.which("mysql")
    if not client:
        raise SystemExit("Installed MySQL client/server required; no changes made")
    server = Path(client).with_name("mysqld.exe" if os.name == "nt" else "mysqld")
    if not server.exists():
        raise SystemExit("Installed mysqld required; no changes made")
    work = Path(tempfile.mkdtemp(prefix="wellfitness-history-mysql-"))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    hidden = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    common = [str(server), "--no-defaults", f"--basedir={server.parent.parent}", f"--datadir={work / 'data'}"]
    init = subprocess.run(common + ["--initialize-insecure", f"--log-error={work / 'initialize.log'}"], capture_output=True, **hidden)
    if init.returncode:
        raise SystemExit(f"Isolated MySQL initialization failed; inspect {work}")
    process = subprocess.Popen(common + [f"--port={port}", "--bind-address=127.0.0.1", "--mysqlx=0",
        "--skip-log-bin", f"--log-error={work / 'server.log'}"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **hidden)
    command = [client, "--no-defaults", "--protocol=TCP", "--host=127.0.0.1", f"--port={port}", "--user=root", "--batch", "--skip-column-names", "--default-character-set=utf8mb4"]

    def sql(text, database=True):
        result = subprocess.run(command + (["history_fixture"] if database else []), input=text, text=True, encoding="utf-8", capture_output=True, **hidden)
        if result.returncode:
            raise RuntimeError(result.stderr.strip())  # Isolated fixture contains no credentials.
        return result.stdout.strip()

    checks = 0
    try:
        for _ in range(120):
            if process.poll() is not None:
                raise RuntimeError(f"Isolated MySQL exited; inspect {work}")
            try:
                sql("SELECT 1;", False)
                break
            except RuntimeError:
                time.sleep(0.25)
        else:
            raise RuntimeError("Isolated MySQL startup timed out")
        sql("""CREATE DATABASE history_fixture;
            USE history_fixture;
            CREATE TABLE users (id VARCHAR(36) PRIMARY KEY, email VARCHAR(255) UNIQUE, email_verified BOOLEAN);
            CREATE TABLE exercises (id VARCHAR(36) PRIMARY KEY, name VARCHAR(100), muscle_group VARCHAR(50),
                secondary_muscles VARCHAR(200), equipment VARCHAR(50), difficulty VARCHAR(20), is_compound BOOLEAN,
                image_url VARCHAR(500), video_url VARCHAR(500), instructions TEXT, user_id VARCHAR(36), created_at DATETIME(6));
            INSERT INTO users VALUES ('11111111-1111-1111-1111-111111111111','prashantpal200013@gmail.com',TRUE),
                ('22222222-2222-2222-2222-222222222222','other@example.test',TRUE);
            INSERT INTO exercises (id,name,muscle_group,equipment) VALUES
                ('33333333-3333-3333-3333-333333333333','Pec Deck','CHEST','MACHINE'),
                ('44444444-4444-4444-4444-444444444444','Incline Barbell Press','CHEST','BARBELL'),
                ('55555555-5555-5555-5555-555555555555','Preacher Curl','BICEPS','BARBELL');
            """, False)
        sql((HERE / "2026_12_24_historical_exercise_performances.sql").read_text(encoding="utf-8"))
        source = (HERE / "historical_workout_import.sql").read_text(encoding="utf-8")
        assert source.rstrip().endswith("ROLLBACK;")
        replay = source.rstrip()[:-len("ROLLBACK;")] + "COMMIT;"
        # Original dry run must roll back both performance and exercise inserts.
        sql(source)
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances;") == "0"
        assert sql("SELECT COUNT(*) FROM exercises;") == "3"
        checks += 1
        sql(replay)
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances;") == "166"
        checks += 1
        sql(replay)
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances;") == "166"
        checks += 1
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE performed_at IS NULL;") == "166"
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE exercise_id IS NULL;") == "13"
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE bodyweight=TRUE AND weight_kg=0;") == "6"
        checks += 1
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE original_exercise_name='Rope hammer curl';") == "5"
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE original_exercise_name='Machine hammer curl';") == "5"
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE original_exercise_name='Barbell curl' AND weight_kg=25 AND reps=8;") == "3"
        checks += 1
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE original_exercise_name='Machine chest fly' AND exercise_id='33333333-3333-3333-3333-333333333333';") == "1"
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances WHERE exercise_id='44444444-4444-4444-4444-444444444444';") == "17"
        checks += 1
        # Payload conflict must prevent inserting even an otherwise missing observation.
        sql("UPDATE historical_exercise_performances SET reps=99 WHERE source_key='wf-history-v1:chest:incline-dumbbell-press:1:1:1'; DELETE FROM historical_exercise_performances WHERE source_key='wf-history-v1:chest:flat-dumbbell-press:1:1:1';")
        sql(replay)
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances;") == "165"
        checks += 1
        sql("DELETE FROM historical_exercise_performances; UPDATE users SET email_verified=FALSE WHERE id='11111111-1111-1111-1111-111111111111';")
        sql(replay)
        assert sql("SELECT COUNT(*) FROM historical_exercise_performances;") == "0"
        checks += 1
        print(json.dumps({"passed": checks, "isolated_mysql": True, "production_sql_executed": False, "logs": str(work)}))
    finally:
        if process.poll() is None:
            try:
                sql("SHUTDOWN;", False)
                process.wait(timeout=10)
            except (RuntimeError, subprocess.TimeoutExpired):
                process.terminate()
                process.wait(timeout=10)


if __name__ == "__main__":
    main()
