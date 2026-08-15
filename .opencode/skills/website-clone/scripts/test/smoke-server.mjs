import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const fixture = await fs.readFile(path.join(directory, "motion-fixture.html"));
const server = http.createServer((request, response) => {
  if (request.url === "/api/preview") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ message: "Preview loaded", userId: "private-test-id" }));
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(fixture);
});

server.listen(Number(process.env.PORT || 0), "127.0.0.1", () => {
  const address = server.address();
  console.log(`http://127.0.0.1:${address.port}`);
});

for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => server.close(() => process.exit(0)));
