import { trial, type BenchMode } from '../sim/bench';

export interface BenchRequest {
  id: number;
  mode: BenchMode;
  rules: object;
  key: string;
  value: number;
  seed: number;
}
self.onmessage = ({ data }: MessageEvent<BenchRequest>) => self.postMessage({ id: data.id, result: trial(data.mode, data.rules, data.key, data.value, data.seed) });
