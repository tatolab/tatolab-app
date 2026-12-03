import http from "node:http";
import { afterEach, expect, test } from "vitest";
import { FakeLocalApiServer, httpResponse } from "./fake_local_api_server.js";

let server: FakeLocalApiServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

/** One `GET /health` through `agent`, as the runtime client sends a request: its status and `connection` header, or the error it failed with. */
function getTheHealth(socketPath: string, agent: http.Agent): Promise<{ status: number; connection: string | undefined } | Error> {
  return new Promise((answered) => {
    const request = http.request({ socketPath, path: "/health", agent }, (response) => {
      response.resume();
      response.on("end", () => answered({ status: response.statusCode ?? 0, connection: response.headers.connection }));
    });
    request.on("error", answered);
    request.end();
  });
}

// The fake reads one request a connection. A client that keeps connections alive, as Node's default agent does, would
// otherwise write its next request on the closing connection, which Node 24 does before it reads the close: the fake
// never answers it, and the client says "socket hang up" (TAT-791).
test("each answer says the connection closes, so a client that keeps connections alive opens a new one for its next request", async () => {
  server = await FakeLocalApiServer.answering([httpResponse("200 OK", "text/plain", "ok"), httpResponse("200 OK", "text/plain", "ok again")]);
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  try {
    expect(await getTheHealth(server.localApiSocketPath, agent)).toEqual({ status: 200, connection: "close" });
    expect(await getTheHealth(server.localApiSocketPath, agent)).toEqual({ status: 200, connection: "close" });
    expect(server.receivedRequests()).toHaveLength(2);
  } finally {
    agent.destroy();
  }
});
