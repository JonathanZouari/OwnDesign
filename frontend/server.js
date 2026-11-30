// Static file server for Railway: writes the git-ignored js/config.js from this service's
// environment variables (API_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY — see .env.example),
// then serves this directory. No dependencies, so it runs under the plain Node runtime Railway
// provisions for this service (it has no Python).
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

const { API_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
if (API_URL && SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
  const config = { apiUrl: API_URL, supabaseUrl: SUPABASE_URL, supabasePublishableKey: SUPABASE_PUBLISHABLE_KEY };
  fs.writeFileSync(path.join(__dirname, "js", "config.js"), `export const config = ${JSON.stringify(config)};\n`);
} else {
  console.error("API_URL, SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY is not set; js/config.js was not generated.");
}

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const server = http.createServer((req, res) => {
  let filePath = path.join(__dirname, decodeURIComponent((req.url || "/").split("?")[0]));
  if (filePath.endsWith(path.sep)) filePath = path.join(filePath, "index.html");
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(400).end("Bad request");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream" }).end(data);
  });
});

const port = process.env.PORT || 5500;
server.listen(port, () => console.log(`Serving ${__dirname} on port ${port}`));
