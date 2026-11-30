"""The cloud frontend's config generator: frontend/docker-entrypoint.sh.

At container start the script turns three environment variables into js/config.js. Every value is
validated against a strict pattern first, so nothing can be injected into the JavaScript file, and the
secret key (or any JWT-style key) is refused. Runs the real script with `sh` and CONFIG_ONLY=1, so Caddy
is not started.
"""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "frontend" / "docker-entrypoint.sh"
SH = shutil.which("sh")

pytestmark = pytest.mark.skipif(SH is None, reason="no POSIX sh on PATH (install Git Bash on Windows)")

VALID = {
    "API_URL": "https://api-dev.up.railway.app",
    "SUPABASE_URL": "https://abcdefghijklmnop.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_Abc-123_xyz",
}

EXPECTED = (
    "// Generated at container start by docker-entrypoint.sh. Do not edit.\n"
    "export const config = {\n"
    '  apiUrl: "https://api-dev.up.railway.app",\n'
    '  supabaseUrl: "https://abcdefghijklmnop.supabase.co",\n'
    '  supabasePublishableKey: "sb_publishable_Abc-123_xyz",\n'
    "};\n"
)


def run(web_root: Path, **overrides):
    env = {key: value for key, value in os.environ.items() if key not in VALID and key not in ("CONFIG_ONLY", "WEB_ROOT")}
    env.update(VALID)
    for key, value in overrides.items():
        if value is None:
            env.pop(key, None)
        else:
            env[key] = value
    env.update(CONFIG_ONLY="1", WEB_ROOT=str(web_root))
    return subprocess.run([SH, str(SCRIPT)], env=env, capture_output=True, timeout=30)


def config_file(web_root: Path) -> Path:
    return web_root / "js" / "config.js"


@pytest.fixture
def web_root(tmp_path):
    (tmp_path / "js").mkdir()
    return tmp_path


def test_script_has_valid_syntax():
    assert subprocess.run([SH, "-n", str(SCRIPT)], capture_output=True).returncode == 0


def test_valid_values_produce_the_exact_config(web_root):
    result = run(web_root)
    assert result.returncode == 0, result.stderr
    assert config_file(web_root).read_bytes().decode() == EXPECTED


def test_a_url_with_a_port_is_accepted(web_root):
    result = run(web_root, API_URL="https://api.example.com:8443")
    assert result.returncode == 0, result.stderr
    assert 'apiUrl: "https://api.example.com:8443",' in config_file(web_root).read_text()


def test_a_repeated_run_overwrites_the_file(web_root):
    assert run(web_root).returncode == 0
    assert run(web_root, API_URL="https://other.example.com").returncode == 0
    text = config_file(web_root).read_text()
    assert text.count("export const config") == 1
    assert 'apiUrl: "https://other.example.com",' in text
    assert "api-dev" not in text


def test_a_stale_config_is_replaced_not_appended(web_root):
    config_file(web_root).write_text("export const config = { apiUrl: 'http://evil' };\n")
    assert run(web_root).returncode == 0
    assert config_file(web_root).read_text() == EXPECTED


BAD_URLS = [
    "",
    "http://api.example.com",
    "https://api.example.com/",
    "https://api.example.com/v1",
    'https://api.example.com"',
    "https://api.example.com'",
    "https://api .example.com",
    "https://api.example.com\nhttps://evil.example.com",
    "https://api.example.com\n",
    "https://api.example.com</script>",
    "https://api.example.com;alert(1)",
    "https://api.example.com:",
    "https://api.example.com:80a",
    "https://user@api.example.com",
    "https://api.example.com?x=1",
    "https://api.example.com#x",
    "javascript:alert(1)",
    "https://",
    " https://api.example.com",
    "HTTPS://api.example.com",
]


@pytest.mark.parametrize("variable", ["API_URL", "SUPABASE_URL"])
@pytest.mark.parametrize("value", BAD_URLS)
def test_a_malformed_url_is_refused(web_root, variable, value):
    result = run(web_root, **{variable: value})
    assert result.returncode != 0
    assert variable in result.stderr.decode()
    assert not config_file(web_root).exists()


@pytest.mark.parametrize("variable", list(VALID))
def test_a_missing_variable_is_refused(web_root, variable):
    result = run(web_root, **{variable: None})
    assert result.returncode != 0
    assert variable in result.stderr.decode()
    assert not config_file(web_root).exists()


@pytest.mark.parametrize("variable", list(VALID))
def test_an_empty_variable_is_refused(web_root, variable):
    result = run(web_root, **{variable: ""})
    assert result.returncode != 0
    assert variable in result.stderr.decode()


def test_an_invalid_value_leaves_an_existing_config_untouched(web_root):
    assert run(web_root).returncode == 0
    assert run(web_root, API_URL="http://insecure.example.com").returncode != 0
    assert config_file(web_root).read_text() == EXPECTED


SECRET_LIKE = "sb_secret_" + "A" * 30
JWT_LIKE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2lnbmF0dXJl"

BAD_KEYS = [
    SECRET_LIKE,
    JWT_LIKE,
    "sb_publishable_" + "a" * 9,  # one under the minimum
    "sb_publishable_" + "a" * 201,  # one over the maximum
    "sb_publishable_",
    "sb_publishable_abcdefghij\"",
    "sb_publishable_abcdefghij'",
    "sb_publishable_abcdefghij klm",
    "sb_publishable_abcdefghij\n",
    "sb_publishable_abcdefghij</script>",
    "sb_publishable_abcdefghij.klm",
    " sb_publishable_abcdefghij",
    "SB_PUBLISHABLE_abcdefghij",
    "xsb_publishable_abcdefghij",
]


@pytest.mark.parametrize("value", BAD_KEYS)
def test_a_wrong_key_is_refused(web_root, value):
    result = run(web_root, SUPABASE_PUBLISHABLE_KEY=value)
    assert result.returncode != 0
    assert "SUPABASE_PUBLISHABLE_KEY" in result.stderr.decode()
    assert not config_file(web_root).exists()


@pytest.mark.parametrize("length", [10, 200])
def test_key_length_boundaries_are_accepted(web_root, length):
    key = "sb_publishable_" + "a" * length
    result = run(web_root, SUPABASE_PUBLISHABLE_KEY=key)
    assert result.returncode == 0, result.stderr
    assert f'supabasePublishableKey: "{key}",' in config_file(web_root).read_text()


@pytest.mark.parametrize(
    "variable, value",
    [
        ("SUPABASE_PUBLISHABLE_KEY", SECRET_LIKE),
        ("SUPABASE_PUBLISHABLE_KEY", JWT_LIKE),
        ("API_URL", "http://leak-marker-api.example.com"),
        ("SUPABASE_URL", "https://leak-marker-supabase.example.com/path"),
    ],
)
def test_errors_never_print_the_rejected_value(web_root, variable, value):
    result = run(web_root, **{variable: value})
    assert result.returncode != 0
    output = (result.stdout + result.stderr).decode()
    assert value not in output
    for fragment in ("leak-marker", "sb_secret_", "eyJ"):
        assert fragment not in output


def test_success_prints_no_values(web_root):
    result = run(web_root)
    output = (result.stdout + result.stderr).decode()
    for value in VALID.values():
        assert value not in output


def test_all_invalid_variables_are_reported_at_once(web_root):
    result = run(web_root, API_URL="http://a.example.com", SUPABASE_URL="", SUPABASE_PUBLISHABLE_KEY=SECRET_LIKE)
    assert result.returncode != 0
    errors = result.stderr.decode()
    assert all(name in errors for name in VALID)
