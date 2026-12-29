"""Offline package safeguards; not a substitute for OpenAI portal validation."""
import copy
import json
from pathlib import Path
import unittest
from zipfile import ZipFile
from build_package import ROOT, FILES, build, validate


class PackageTest(unittest.TestCase):
    def setUp(self):
        self.manifest = json.loads((ROOT / "package/.codex-plugin/plugin.json").read_text())
        self.mcp = json.loads((ROOT / "package/.mcp.json").read_text())
        self.cases = json.loads((ROOT / "review-cases.json").read_text())

    def test_draft_structure(self):
        validate(self.manifest, self.mcp, self.cases)

    def test_headers_and_secrets_cannot_enter_server_config(self):
        for key in ("headers", "command", "env"):
            modified = copy.deepcopy(self.mcp)
            modified["mcpServers"]["wellfitness"][key] = {"Authorization": "forbidden"}
            with self.assertRaises(AssertionError):
                validate(self.manifest, modified, self.cases)

    def test_client_secret_is_rejected(self):
        self.mcp["mcpServers"]["wellfitness"]["extensions"]["com.openai"]["auth"]["client"]["clientSecret"] = "forbidden"
        with self.assertRaises(AssertionError):
            validate(self.manifest, self.mcp, self.cases)

    def test_no_anonymous_auth_or_different_token_origin(self):
        auth = self.mcp["mcpServers"]["wellfitness"]["extensions"]["com.openai"]["auth"]
        auth["type"] = "none"
        with self.assertRaises(AssertionError):
            validate(self.manifest, self.mcp, self.cases)
        auth["type"] = "oauth"
        auth["tokenUrl"] = "https://other.example/token"
        with self.assertRaises(AssertionError):
            validate(self.manifest, self.mcp, self.cases)

    def test_zip_allowlist_and_nine_review_cases(self):
        with ZipFile(build()) as archive:
            self.assertEqual(set(archive.namelist()), set(FILES))
            manifest = json.loads(archive.read(FILES[0]))
            cases = manifest["extensions"]["com.openai"]["review"]["test_cases"]
            self.assertEqual(len(cases["positive"]), 9)
            self.assertEqual(len(cases["negative"]), 5)
            for name in archive.namelist():
                self.assertNotIn("..", Path(name).parts)
                self.assertLess(len(archive.read(name)), 5 * 1024 * 1024)

    def test_fixture_is_dry_run_with_pending_private_hashes(self):
        sql = (ROOT / "reviewer-fixtures.sql").read_text()
        self.assertTrue(sql.rstrip().endswith("ROLLBACK;"))
        self.assertIn("BCRYPT_HASH_A_PENDING", sql)
        self.assertIn("BCRYPT_HASH_B_PENDING", sql)
        self.assertNotIn("ON DUPLICATE KEY", sql.upper())


if __name__ == "__main__":
    unittest.main()
