// 중계 Worker 진입점. Workers 런타임은 main 모듈의 이름 있는 export를 모두 진입점(handler)으로 읽어
// 값이 함수·handler가 아니면 시작하지 못하므로, 여기에는 default export만 둔다. 로직은 handler.ts.

import { handle, type Deps, type Env } from "./handler";
import { newReportId } from "./id";

const runtime: Deps = {
  fetch: (input, init) => fetch(input, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log: (message) => console.log(message),
  newId: () => newReportId(),
  now: () => new Date(),
};

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env, runtime);
  },
};
