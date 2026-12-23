"""Rebuild/check the import's data block from the preserved source; never connects to a DB."""
import argparse
from collections import Counter
from decimal import Decimal
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "historical_workout_source.txt"
IMPORT = Path(__file__).with_name("historical_workout_import.sql")
START = "-- BEGIN GENERATED HISTORICAL OBSERVATIONS"
END = "-- END GENERATED HISTORICAL OBSERVATIONS"
SECTIONS = {"Chest", "Triceps", "Back", "Biceps", "Legs", "Shoulders", "Arms", "Additional records"}
# Explicit identities only. Unresolved identities are withheld by the SQL mapping.
MAPPINGS = {
    "Incline dumbbell press": ("Incline Dumbbell Press", "DUMBBELL_PER_HAND"),
    "Flat dumbbell press": ("Flat Dumbbell Press", "DUMBBELL_PER_HAND"),
    "Incline barbell press": ("Incline Barbell Press", "BARBELL_PLATES_ONLY"),
    "Machine chest fly": ("Machine Chest Fly", "MACHINE_STACK"),
    "Machine chest press": ("Machine Chest Press", "MACHINE_STACK"),
    "Incline barbell bench press": ("Incline Barbell Bench Press", "BARBELL_PLATES_ONLY"),
    "Flat barbell bench press": ("Flat Barbell Bench Press", "BARBELL_PLATES_ONLY"),
    "Skull crusher EZ barbell": ("EZ Barbell Skull Crusher", "BARBELL_PLATES_ONLY"),
    "Triceps rope pushdown": ("Triceps Rope Pushdown", "MACHINE_STACK"),
    "Rope pushdown": ("Triceps Rope Pushdown", "MACHINE_STACK"),
    "Triceps rod pushdown": ("Triceps Straight Bar Pushdown", "MACHINE_STACK"),
    "Overhead cable": ("Overhead Cable Extension", "MACHINE_STACK"),
    "Overhead cable upper bar": ("Overhead Cable Upper Bar Extension", "MACHINE_STACK"),
    "Overhead rope": ("Overhead Rope Extension", "MACHINE_STACK"),
    "Pull-ups": ("Pull-ups", "BODYWEIGHT"),
    "Lat pulldown": ("Lat Pulldown", "MACHINE_STACK"),
    "Chest support machine cable row": ("Chest-Supported Machine Cable Row", "MACHINE_STACK"),
    "Lat pullover": ("Lat Pullover", "UNKNOWN"),
    "Wide grip row": ("Wide Grip Row", "UNKNOWN"),
    "Chest support machine single cable": ("Chest-Supported Single Cable Row", "MACHINE_STACK"),
    "Barbell curl": ("Barbell Curl", "BARBELL_PLATES_ONLY"),
    "Incline dumbbell curl": ("Incline Dumbbell Curl", "DUMBBELL_PER_HAND"),
    "Barbell preacher curl": ("Barbell Preacher Curl", "BARBELL_PLATES_ONLY"),
    "Bayesian cable curl": ("Bayesian Cable Curl", "MACHINE_STACK"),
    "Bayesian curls": ("Bayesian Cable Curl", "MACHINE_STACK"),
    "Rope hammer curl": ("Rope Hammer Curl", "MACHINE_STACK"),
    "Machine hammer curl": ("Machine Hammer Curl", "MACHINE_STACK"),
    "Smith squat (front thigh)": ("Smith Machine Squat", "BARBELL_PLATES_ONLY"),
    "Seated leg curl machine": ("Seated Leg Curl Machine", "MACHINE_STACK"),
    "Hamstring machine": ("Hamstring Machine", "MACHINE_STACK"),
    "Overhead dumbbell": ("Overhead Dumbbell Press", "DUMBBELL_PER_HAND"),
    "Overhead machine press": ("Overhead Machine Press", "MACHINE_STACK"),
    "Machine OHP": ("Overhead Machine Press", "MACHINE_STACK"),
    "Lateral dumbbell raise": ("Dumbbell Lateral Raise", "DUMBBELL_PER_HAND"),
    "Reverse pec deck machine": ("Reverse Pec Deck Machine", "MACHINE_STACK"),
    "Face pull": ("Face Pull", "MACHINE_STACK"),
    "Shrugs": ("Shrugs", "UNKNOWN"),
    "Dumbbell curl": ("Dumbbell Curl", "DUMBBELL_PER_HAND"),
    "Preacher curl": ("Preacher Curl (Equipment Unspecified)", "UNKNOWN"),
    "Dumbbell hammer curl": ("Dumbbell Hammer Curl", "DUMBBELL_PER_HAND"),
    "Preacher hammer curl": ("Preacher Hammer Curl", "UNKNOWN"),
    "Preacher curl dumbbell": ("Dumbbell Preacher Curl", "DUMBBELL_PER_HAND"),
}
# These overlaps are confirmed, not a global weight/reps deduplication rule.
OVERLAPS = {
    ("Biceps", "Barbell curl"): ("Arms", "Barbell curl"),
    ("Triceps", "Triceps rope pushdown"): ("Arms", "Rope pushdown"),
    ("Triceps", "Triceps rod pushdown"): ("Arms", "Triceps rod pushdown"),
    ("Arms", "Overhead cable"): ("Triceps", "Overhead cable"),
}


def slug(value):
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def parse_source(text):
    section = None
    entries = []
    occurrences = Counter()
    skipped_flagged = skipped_missing = empty_exercises = 0
    for line in text.splitlines():
        if line == "Body measurements":
            break
        if line in SECTIONS:
            section = line
            continue
        if section is None or " -" not in line:
            continue
        original, values = line.split(" -", 1)
        requested, convention = MAPPINGS[original]  # Unknown labels must be reviewed.
        occurrences[section, original] += 1
        entry = {"section": section, "original": original, "requested": requested, "rows": []}
        entries.append(entry)
        if not values.strip():
            empty_exercises += 1
            continue
        if convention == "BODYWEIGHT":
            tokens = [("0", values.strip())]
        else:
            tokens = []
            remaining = values.strip()
            while remaining:
                match = re.match(r"(f?\d+(?:\.\d+)?)(?:\(([^)]*)\))?(?:,|$)", remaining)
                if not match:
                    raise ValueError(f"Unparsed performance for {section}/{original}")
                tokens.append((match[1], match[2]))
                remaining = remaining[match.end():].strip()
        for weight_index, (weight, reps_text) in enumerate(tokens, 1):
            if weight.startswith("f"):
                skipped_flagged += len(reps_text.split(",")) if reps_text else 0
                continue
            if not reps_text:
                skipped_missing += 1
                continue
            for rep_index, reps in enumerate(reps_text.split(","), 1):
                reps = int(reps.strip())
                if reps <= 0:
                    raise ValueError("Repetitions must be positive")
                key = f"wf-history-v1:{slug(section)}:{slug(original)}:{occurrences[section, original]}:{weight_index}:{rep_index}"
                entry["rows"].append({"source_key": key, "requested": requested,
                    "original": original, "weight": Decimal(weight), "reps": reps,
                    "bodyweight": convention == "BODYWEIGHT", "convention": convention})
    groups = {(e["section"], e["original"]): e for e in entries if (e["section"], e["original"]) in set(OVERLAPS) | set(OVERLAPS.values())}
    for removed, retained in OVERLAPS.items():
        values = lambda entry: Counter((r["weight"], r["reps"]) for r in entry["rows"])
        if values(groups[removed]) - values(groups[retained]):
            raise ValueError(f"Confirmed overlap no longer matches: {removed}")
    rows = [r for entry in entries if (entry["section"], entry["original"]) not in OVERLAPS for r in entry["rows"]]
    stats = {"raw_valid": sum(len(e["rows"]) for e in entries), "retained": len(rows),
             "overlaps_removed": sum(len(e["rows"]) for e in entries if (e["section"], e["original"]) in OVERLAPS),
             "flagged_reps_skipped": skipped_flagged, "weights_without_reps_skipped": skipped_missing,
             "exercises_without_performances": empty_exercises}
    return rows, stats


def data_block(rows, stats):
    quote = lambda text: "'" + text.replace("'", "''") + "'"
    values = ["    (" + ", ".join([quote(r["source_key"]), quote(r["requested"]), quote(r["original"]),
              str(r["weight"]), str(r["reps"]), "TRUE" if r["bodyweight"] else "FALSE", quote(r["convention"])]) + ")" for r in rows]
    return (START + "\n-- " + json.dumps(stats, sort_keys=True) +
            "\nINSERT INTO wf_historical_observations\n    (source_key, requested_name, original_exercise_name, weight_kg, reps, bodyweight, weight_convention)\nVALUES\n" +
            ",\n".join(values) + f";\nSET @expected_observations = {len(rows)};\n" + END)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Update only the generated SQL data block")
    args = parser.parse_args()
    rows, stats = parse_source(SOURCE.read_text(encoding="utf-8"))
    current = IMPORT.read_text(encoding="utf-8")
    if current.count(START) != 1 or current.count(END) != 1:
        raise SystemExit("SQL must contain exactly one generated data block")
    generated = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda _: data_block(rows, stats), current, flags=re.S)
    if args.write:
        IMPORT.write_text(generated, encoding="utf-8", newline="\n")
    elif generated != current:
        raise SystemExit("Historical SQL data is stale; run this script with --write")
    print(json.dumps(stats, sort_keys=True))


if __name__ == "__main__":
    main()
