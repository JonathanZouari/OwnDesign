// Deployment files of the frontend service: deploy/entrypoint.sh (run here with a real POSIX shell)
// and what Dockerfile and Caddyfile put in the web root.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const FRONTEND = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(FRONTEND, "deploy", "entrypoint.sh").replaceAll("\\", "/");

// On Windows `sh` is usually not on PATH outside Git Bash, so fall back to the one shipped with Git.
function findShell() {
  const works = (command) => spawnSync(command, ["-c", "exit 0"]).status === 0;
  if (works("sh")) return { sh: "sh", extraPath: "" };
  try {
    // <git root>/mingw64/libexec/git-core -> <git root>
    const root = resolve(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..");
    const tools = join(root, "usr", "bin");
    for (const sh of [join(root, "bin", "sh.exe"), join(tools, "sh.exe")]) {
      if (existsSync(sh) && works(sh)) return { sh, extraPath: tools };
    }
  } catch {
    // git is not installed either
  }
  return null;
}

const shell = findShell();
const skip = shell ? false : "no POSIX shell found (neither `sh` on PATH nor Git's sh.exe)";

const VALID = {
  API_URL: "https://api-production.example.app",
  SUPABASE_URL: "https://abcdefgh.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_AbC-123_xyz",
};

const base64url = (value) => Buffer.from(value).toString("base64url");
const jwt = (payload) =>
  [base64url('{"alg":"HS256","typ":"JWT"}'), base64url(typeof payload === "string" ? payload : JSON.stringify(payload)), "c2lnbmF0dXJl_-0"].join(".");

const temporary = [];
after(() => temporary.forEach((path) => rmSync(path, { recursive: true, force: true })));

function webRoot() {
  const path = mkdtempSync(join(tmpdir(), "od-deploy-"));
  temporary.push(path);
  mkdirSync(join(path, "js"));
  return path;
}

function run(overrides = {}, { root = webRoot(), command = [] } = {}) {
  const env = {};
  let path = "";
  for (const [name, value] of Object.entries(process.env)) {
    if (name.toUpperCase() === "PATH") path = value;
    else if (!(name in VALID)) env[name] = value;
  }
  env.PATH = shell.extraPath ? `${shell.extraPath}${delimiter}${path}` : path;
  env.WEB_ROOT = root.replaceAll("\\", "/");
  for (const [name, value] of Object.entries({ ...VALID, ...overrides })) {
    if (value !== undefined) env[name] = value;
  }
  const result = spawnSync(shell.sh, [SCRIPT, ...command], { env, encoding: "utf8", timeout: 30_000 });
  const file = join(root, "js", "config.js");
  return { ...result, root, written: existsSync(file) ? readFileSync(file, "utf8") : null };
}

const load = async (source) => (await import(`data:text/javascript,${encodeURIComponent(source)}`)).config;

const expected = (values) => ({
  apiUrl: values.API_URL,
  supabaseUrl: values.SUPABASE_URL,
  supabasePublishableKey: values.SUPABASE_PUBLISHABLE_KEY,
});

async function accepts(overrides) {
  const result = run(overrides);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(await load(result.written), expected({ ...VALID, ...overrides }));
}

// A rejected value stops the container: non-zero exit, a message naming the variable, nothing written,
// the command not started, and the value itself never printed (it may be a secret).
function rejects(name, value) {
  const result = run({ [name]: value }, { command: ["sh", "-c", "echo command-ran"] });
  const label = `${name}=${JSON.stringify(value)}`;
  assert.ok(result.status > 0, `${label} was accepted`);
  assert.match(result.stderr, new RegExp(name), label);
  assert.equal(result.written, null, `${label} wrote config.js`);
  assert.doesNotMatch(result.stdout, /command-ran/, label);
  if (value && value.trim().length > 12) {
    for (const piece of [value, ...value.split(/\s+/).filter((part) => part.length > 12)]) {
      assert.ok(!(result.stdout + result.stderr).includes(piece), `${label} was echoed`);
    }
  }
}

describe("deploy/entrypoint.sh", { skip }, () => {
  test("writes a config module with the three values", async () => {
    await accepts({});
  });

  test("writes the same shape as config.example.js", async () => {
    const example = await load(readFileSync(join(FRONTEND, "js", "config.example.js"), "utf8"));
    assert.deepEqual(Object.keys(await load(run().written)), Object.keys(example));
  });

  test("writes LF line endings and leaves no temporary file", () => {
    const result = run();
    assert.ok(!result.written.includes("\r"));
    assert.deepEqual(readdirSync(join(result.root, "js")), ["config.js"]);
  });

  test("creates the js directory when the web root has none", () => {
    const root = webRoot();
    rmSync(join(root, "js"), { recursive: true });
    const result = run({}, { root });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.written);
  });

  test("accepts plain http only for the local machine, with ports and paths", async () => {
    await accepts({ API_URL: "http://localhost:8000", SUPABASE_URL: "http://127.0.0.1:54321" });
    await accepts({ API_URL: "http://localhost", SUPABASE_URL: "http://127.0.0.1" });
    await accepts({ API_URL: "https://example.com:8443/api" });
  });

  test("accepts a legacy anon JWT", async () => {
    await accepts({ SUPABASE_PUBLISHABLE_KEY: jwt({ iss: "supabase", ref: "abcdefgh", role: "anon", iat: 1, exp: 2 }) });
    // Payloads of every base64 length remainder, so each padding case is decoded.
    for (const pad of ["", "a", "ab", "abc"]) await accepts({ SUPABASE_PUBLISHABLE_KEY: jwt({ role: "anon", pad }) });
    await accepts({ SUPABASE_PUBLISHABLE_KEY: jwt('{\n  "role" : "anon"\n}') });
  });

  test("accepts a very long key", async () => {
    await accepts({ SUPABASE_PUBLISHABLE_KEY: `sb_publishable_${"a".repeat(4000)}` });
  });

  for (const name of Object.keys(VALID)) {
    test(`rejects a missing ${name}`, () => rejects(name, undefined));
    test(`rejects an empty ${name}`, () => rejects(name, ""));
    test(`rejects quotes, newlines and stray characters in ${name}`, () => {
      const good = VALID[name];
      const bad = [
        `${good}"`, `${good}'`, `${good}\\`, `${good}\n`, `\n${good}`, `${good}\nalert(1)`, `${good}\r`, `${good}\t`,
        ` ${good}`, `${good} `, `${good}<script>`, `${good}$(id)`, `${good}\${x}`, `${good}\`id\``, `${good};x`,
        `${good}", evil: "1`, `${good}*`, `${good}?a=1`, `${good}#x`, `${good}é`, " ",
      ];
      for (const value of bad) rejects(name, value);
    });
  }

  for (const name of ["API_URL", "SUPABASE_URL"]) {
    test(`rejects a ${name} that is not a plain https URL`, () => {
      const bad = [
        "http://example.com", "http://localhost.evil.example", "http://127.0.0.1.evil.example", "http://localhost:80.evil.example",
        "ftp://example.com", "//example.com", "example.com", "javascript:alert(1)", "HTTPS://example.com",
        "https://", "https:///path", "https://:443", "https://-bad.example", "https://example.com:abc",
        "https://example.com:", "https://example.com:1:2", "https://user@example.com", "http://localhost:8000@evil.example",
      ];
      for (const value of bad) rejects(name, value);
    });

    // config.apiUrl is joined with "/v1/...", so a trailing slash would break every request.
    test(`rejects a trailing slash in ${name}`, () => rejects(name, `${VALID[name]}/`));
  }

  test("rejects secret keys", () => {
    rejects("SUPABASE_PUBLISHABLE_KEY", "sb_secret_AbCdEf123456");
    rejects("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x.sb_secret_AbCdEf123456");
  });

  test("rejects a service_role JWT", () => {
    rejects("SUPABASE_PUBLISHABLE_KEY", jwt({ iss: "supabase", role: "service_role" }));
    rejects("SUPABASE_PUBLISHABLE_KEY", "my-service_role-key");
  });

  test("rejects every JWT that is not plainly an anon key", () => {
    const anon = base64url('{"role":"anon"}');
    const header = base64url("{}");
    const bad = [
      jwt({}),
      jwt({ role: "authenticated" }),
      jwt({ role: "anonymous" }),
      jwt({ note: "anon" }),
      jwt({ role: "anon", other: "service_role" }),
      jwt('{"role":"service\\u005frole"}'),
      jwt('{"role":"anon","r\\u006fle":"service\\u005frole"}'),
      jwt('{"role":"anon","role":"supabase_admin"}'),
      jwt("not json at all"),
      `${header}.!!!.signature`,
      `${header}.a.signature`,
      `${header}.${anon}`,
      `${header}.${anon}.signature.extra`,
      `.${anon}.signature`,
      `${header}.${anon}.`,
    ];
    for (const value of bad) rejects("SUPABASE_PUBLISHABLE_KEY", value);
  });

  test("rejects anything that is not a known key format", () => {
    for (const value of ["sb_publishable_", "publishable-key-here", "eyJhbGciOiJIUzI1NiJ9", "a.b.c", "-n"]) {
      rejects("SUPABASE_PUBLISHABLE_KEY", value);
    }
  });

  test("a second run overwrites the file cleanly", async () => {
    const root = webRoot();
    writeFileSync(join(root, "js", "config.js"), "stale ".repeat(500));
    assert.equal(run({}, { root }).status, 0);
    const second = run({ API_URL: "https://b.example" }, { root });
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(await load(second.written), expected({ ...VALID, API_URL: "https://b.example" }));
    assert.deepEqual(readdirSync(join(root, "js")), ["config.js"]);
  });

  test("runs the given command after writing, keeping its arguments and exit code", () => {
    const script = 'test -f "$WEB_ROOT/js/config.js" || exit 99; printf "[%s]" "$@"; exit 7';
    const result = run({}, { command: ["sh", "-c", script, "name", "two words", "$HOME", "a;b"] });
    assert.equal(result.status, 7, result.stderr);
    assert.equal(result.stdout, "[two words][$HOME][a;b]");
  });

  test("fails when the config cannot be written, without starting the command", () => {
    const root = webRoot();
    rmSync(join(root, "js"), { recursive: true });
    writeFileSync(join(root, "js"), "a file where the directory should be");
    const result = run({}, { root, command: ["sh", "-c", "echo command-ran"] });
    assert.ok(result.status > 0);
    assert.doesNotMatch(result.stdout, /command-ran/);
  });
});

describe("frontend image", () => {
  const read = (...parts) => readFileSync(join(FRONTEND, ...parts), "utf8");
  // Entries of this directory that the site does not need.
  const NOT_SERVED = new Set([".dockerignore", "Caddyfile", "Dockerfile", "deploy", "node_modules", "package.json", "package-lock.json", "tests", "test-results"]);

  test("copies into the web root exactly the site's pages and asset directories", () => {
    const copied = [];
    for (const line of read("Dockerfile").split("\n")) {
      const match = line.match(/^COPY\s+(.+?)\s+\/srv(\/[\w-]*)?\/?$/);
      if (match) copied.push(...match[1].split(/\s+/).filter((part) => !part.startsWith("--")).map((part) => part.replace(/\/$/, "")));
    }
    const covered = (entry) => copied.includes(entry) || (entry.endsWith(".html") && copied.includes("*.html"));
    assert.deepEqual(readdirSync(FRONTEND).filter((entry) => !NOT_SERVED.has(entry) && !covered(entry)), [], "missing from the image");
    assert.deepEqual(copied.filter((source) => source === "." || NOT_SERVED.has(source)), [], "must not be in the web root");
  });

  test("never ships a local config.js", () => {
    assert.match(read(".dockerignore"), /^js\/config\.js$/m);
    assert.match(read("Dockerfile"), /rm -f [^\n]*\/srv\/js\/config\.js/);
  });

  test("pins the base image, drops root and runs the script through sh", () => {
    const dockerfile = read("Dockerfile");
    assert.match(dockerfile, /^FROM caddy:\d+\.\d+\.\d+-alpine$/m);
    assert.match(dockerfile, /^USER (?!root|0\b)\S+/m);
    assert.match(dockerfile, /^ENTRYPOINT \["sh", /m);
  });

  test("the web server sets the port, headers and health check", () => {
    const caddyfile = read("Caddyfile");
    for (const wanted of ["{$PORT:8080}", "Cache-Control no-cache", "X-Content-Type-Options nosniff", "/healthz"]) {
      assert.ok(caddyfile.includes(wanted), wanted);
    }
    assert.doesNotMatch(caddyfile, /Content-Security-Policy/); // the pages carry their own CSP
  });

  test("files used inside Linux containers have LF endings", () => {
    for (const parts of [["deploy", "entrypoint.sh"], ["Dockerfile"], ["Caddyfile"]]) {
      assert.ok(!read(...parts).includes("\r"), parts.join("/"));
    }
  });
});
