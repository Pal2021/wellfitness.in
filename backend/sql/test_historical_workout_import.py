"""Source/parser checks; no database connection or production writes."""
from collections import Counter
from decimal import Decimal
import unittest
from generate_historical_workout_import import SOURCE, IMPORT, START, END, parse_source, data_block


class HistoricalSourceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows, cls.stats = parse_source(SOURCE.read_text(encoding="utf-8"))

    def test_recomputed_inventory_and_exclusions(self):
        self.assertEqual(self.stats, {"raw_valid": 177, "retained": 166, "overlaps_removed": 11,
            "flagged_reps_skipped": 5, "weights_without_reps_skipped": 3, "exercises_without_performances": 3})

    def test_distinct_variations_are_not_deduplicated(self):
        counts = Counter(r["original"] for r in self.rows)
        self.assertEqual(counts["Rope hammer curl"], 5)
        self.assertEqual(counts["Machine hammer curl"], 5)
        self.assertEqual(counts["Seated leg curl machine"], 3)
        self.assertEqual(counts["Hamstring machine"], 4)

    def test_overlaps_removed_but_genuine_repetitions_survive(self):
        curls = [r for r in self.rows if r["original"] == "Barbell curl"]
        self.assertEqual(len(curls), 13)
        self.assertEqual(sum(r["weight"] == 25 and r["reps"] == 8 for r in curls), 3)
        presses = [r for r in self.rows if r["original"] == "Overhead dumbbell" and r["weight"] == 20 and r["reps"] == 9]
        self.assertEqual(len(presses), 4)
        self.assertEqual(len({r["source_key"] for r in presses}), 4)
        self.assertEqual(sum(r["original"] == "Overhead cable" for r in self.rows), 2)

    def test_bodyweight_is_not_a_load_and_conventions_are_explicit(self):
        pullups = [r for r in self.rows if r["bodyweight"]]
        self.assertEqual([r["reps"] for r in pullups], [9,10,10,12,13,9])
        self.assertTrue(all(r["weight"] == 0 and r["convention"] == "BODYWEIGHT" for r in pullups))
        self.assertTrue(all(r["convention"] == "BARBELL_PLATES_ONLY" for r in self.rows if r["original"] == "Barbell curl"))
        self.assertTrue(all(r["convention"] == "DUMBBELL_PER_HAND" for r in self.rows if r["original"] == "Dumbbell curl"))
        self.assertTrue(any(r["weight"] == Decimal("3.75") for r in self.rows))

    def test_original_unresolved_labels_and_deterministic_keys(self):
        self.assertEqual(sum(r["original"] == "Preacher curl" for r in self.rows), 8)
        self.assertTrue(all(r["convention"] == "UNKNOWN" for r in self.rows if r["original"] == "Preacher curl"))
        keys = [r["source_key"] for r in self.rows]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertTrue(all(len(key) <= 160 for key in keys))
        self.assertEqual(self.rows, parse_source(SOURCE.read_text(encoding="utf-8"))[0])

    def test_checked_in_sql_matches_source_and_is_rollback_only(self):
        sql = IMPORT.read_text(encoding="utf-8")
        generated = sql[sql.index(START):sql.index(END)+len(END)]
        self.assertEqual(generated, data_block(self.rows, self.stats))
        self.assertTrue(sql.rstrip().endswith("ROLLBACK;"))
        for forbidden in ["INSERT INTO personal_records", "INSERT INTO workout_sessions", "INSERT INTO workout_sets", "CREATE TABLE IF NOT EXISTS"]:
            self.assertNotIn(forbidden, sql)


if __name__ == "__main__":
    unittest.main()
