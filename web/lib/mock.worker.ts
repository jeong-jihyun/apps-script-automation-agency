// 모의 실행을 화면과 분리된 작업자(Worker)에서 돌린다. 무한 반복이면 화면 쪽에서 강제로 멈춘다.
import { runMock, type MockInput } from "./mockGas";

self.onmessage = (e: MessageEvent<MockInput>) => {
  (self as unknown as Worker).postMessage(runMock(e.data));
};
