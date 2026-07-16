import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const baseUrl = __ENV.BASE_URL || "http://host.docker.internal:3000";
const baseRouteLatency = new Trend("base_route_latency", true);
const serverRouteLatency = new Trend("server_route_latency", true);
const requestErrors = new Rate("akademikzihin_request_errors");

export const options = {
  scenarios: {
    public_smoke: {
      executor: "constant-vus",
      duration: __ENV.TEST_DURATION || "20s",
      gracefulStop: "5s",
      vus: Number(__ENV.TEST_VUS || 3),
    },
  },
  thresholds: {
    akademikzihin_request_errors: ["rate<0.01"],
    base_route_latency: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
    server_route_latency: ["p(95)<2000"],
  },
};

export default function () {
  for (const path of ["/", "/auth/login", "/auth/register"]) {
    const response = http.get(`${baseUrl}${path}`, {
      redirects: 0,
      tags: { route: path },
      timeout: "5s",
    });
    baseRouteLatency.add(response.timings.duration, { route: path });
    serverRouteLatency.add(response.timings.duration, { route: path });
    const ok = check(response, {
      [`${path} HTTP 200`]: (result) => result.status === 200,
      [`${path} < 2s`]: (result) => result.timings.duration < 2000,
    });
    requestErrors.add(!ok);
  }
  sleep(1);
}
