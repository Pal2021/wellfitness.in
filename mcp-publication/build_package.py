"""Build a draft only: fixed allowlist, no credentials or deployment operations."""
import copy
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
FILES = (".codex-plugin/plugin.json", ".mcp.json", "assets/wellfitness.svg")


def validate(manifest, mcp, cases):
    assert re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", manifest["name"])
    assert re.fullmatch(r"\d+\.\d+\.\d+", manifest["version"])
    assert manifest["mcpServers"] == "./.mcp.json"
    assert not any(k in manifest for k in ("apps", "hooks", "skills"))
    interface = manifest["interface"]
    for key in ("displayName", "shortDescription"):
        assert 0 < len(interface[key]) <= 30, key
    assert len(interface["longDescription"]) <= 4000
    for key in ("websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"):
        assert re.fullmatch(r"https://[A-Za-z0-9.-]+(?:/[^\s?#]*)?", interface[key]), key
    assert len(interface["defaultPrompt"]) <= 3
    assert all(len(prompt) <= 128 for prompt in interface["defaultPrompt"])
    assert len(mcp["mcpServers"]) == 1
    server = mcp["mcpServers"]["wellfitness"]
    assert set(server) == {"url", "extensions"}
    assert server["url"].startswith("https://") and server["url"].endswith("/mcp")
    auth = server["extensions"]["com.openai"]["auth"]
    assert set(auth) == {"type", "authorizationUrl", "tokenUrl", "baseScopes", "client"}
    assert auth["type"] == "oauth"
    origin = server["url"][:-4]
    assert auth["authorizationUrl"] == origin + "/oauth2/authorize"
    assert auth["tokenUrl"] == origin + "/oauth2/token"
    assert set(auth["client"]) == {"mode", "clientId", "tokenEndpointAuthMethod"}
    assert auth["client"]["mode"] == "provided"
    assert auth["client"]["tokenEndpointAuthMethod"] == "client_secret_basic"
    assert set(auth["baseScopes"]) == {"profile:read", "workouts:read", "nutrition:read", "weight:read"}
    assert len(cases["positive"]) == 9
    assert len({case["tool"] for case in cases["positive"]}) == 9
    for key in ("composerIcon", "logo"):
        assert interface[key] == "./assets/wellfitness.svg"
    svg = ET.parse(ROOT / "package/assets/wellfitness.svg").getroot()
    assert int(svg.attrib["width"]) == int(svg.attrib["height"]) >= 48


def build():
    manifest = json.loads((ROOT / "package/.codex-plugin/plugin.json").read_text(encoding="utf-8"))
    mcp = json.loads((ROOT / "package/.mcp.json").read_text(encoding="utf-8"))
    cases = json.loads((ROOT / "review-cases.json").read_text(encoding="utf-8"))
    validate(manifest, mcp, cases)
    output = copy.deepcopy(manifest)
    output["extensions"]["com.openai"]["review"]["test_cases"] = {
        "positive": [{"description": c["tool"], "prompt": c["prompt"],
                      "tools_triggered": c["tool"], "expected_behavior": c["expected"]}
                     for c in cases["positive"]],
        "negative": [{"description": c["expected"], "prompt": c["prompt"]} for c in cases["negative"]]
    }
    target = ROOT / "wellfitness-draft.zip"
    with ZipFile(target, "w", ZIP_DEFLATED) as archive:
        for name in FILES:
            data = (json.dumps(output, ensure_ascii=True, indent=2) + "\n").encode() if name == FILES[0] else (ROOT / "package" / name).read_bytes()
            info = ZipInfo(name, date_time=(2026, 12, 30, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            archive.writestr(info, data)
    print("Draft ZIP built; release gates OPEN. Not submitted. Publisher/client/URLs/legal/live review pending.")
    return target


if __name__ == "__main__":
    build()
