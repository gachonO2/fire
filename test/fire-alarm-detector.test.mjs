import assert from 'node:assert/strict';
import { FireAlarmPatternDetector } from '../mobile/src/fireAlarmDetector.mjs';

function feed(detector, sequence, step = 100) {
  let now = 0;
  let last;
  for (const [duration, dbfs] of sequence) {
    const end = now + duration;
    while (now <= end) {
      last = detector.process(dbfs, now);
      if (last.detected) return last;
      now += step;
    }
  }
  return last;
}

const quiet = [1800, -58];

{
  const detector = new FireAlarmPatternDetector();
  const result = feed(detector, [quiet, [500, -10], [3000, -58]]);
  assert.equal(result.detected, false, '한 번의 큰 소리는 화재경보로 판단하지 않아야 한다');
}

{
  const detector = new FireAlarmPatternDetector();
  const pulses = [];
  for (let i = 0; i < 6; i++) pulses.push([420, -9], [330, -58]);
  const result = feed(detector, [quiet, ...pulses]);
  assert.equal(result.detected, true, '반복되는 큰 경보음은 감지해야 한다');
  assert.equal(result.reason, 'repeating-pulse');
}

{
  const detector = new FireAlarmPatternDetector();
  const result = feed(detector, [quiet, [4700, -11]]);
  assert.equal(result.detected, true, '지속되는 큰 경보음은 감지해야 한다');
  assert.equal(result.reason, 'sustained');
}

console.log('fire-alarm-detector tests: ok');
