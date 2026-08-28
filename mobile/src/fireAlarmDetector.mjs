/**
 * 화재경보기 음향 판정기.
 *
 * 휴대전화 마이크가 주는 값은 보정된 생활소음 dB(A)가 아니라 dBFS(디지털 최대
 * 입력 대비 상대 음량)다. 따라서 고정 숫자 하나만 비교하지 않고, 현장 배경음보다
 * 충분히 큰 소리인지와 화재경보기다운 반복/지속 패턴을 함께 본다.
 */

export const FIRE_ALARM_DEFAULTS = Object.freeze({
  calibrationMs: 1600,
  noiseRiseDb: 17,
  minTriggerDbfs: -34,
  maxTriggerDbfs: -12,
  hysteresisDb: 4,
  minPulseMs: 180,
  maxPulseMs: 1600,
  maxPulseGapMs: 1500,
  patternPulseCount: 6,
  patternWindowMs: 9000,
  sustainedMs: 4200,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class FireAlarmPatternDetector {
  constructor(options = {}) {
    this.options = { ...FIRE_ALARM_DEFAULTS, ...options };
    this.reset();
  }

  reset() {
    this.startedAt = null;
    this.noiseFloor = -65;
    this.active = false;
    this.activeSince = null;
    this.activePeak = -Infinity;
    this.pulses = [];
    this.detected = false;
  }

  get threshold() {
    const { minTriggerDbfs, maxTriggerDbfs, noiseRiseDb } = this.options;
    return clamp(this.noiseFloor + noiseRiseDb, minTriggerDbfs, maxTriggerDbfs);
  }

  snapshot(dbfs = null, now = 0) {
    return {
      detected: this.detected,
      dbfs,
      thresholdDbfs: this.threshold,
      noiseFloorDbfs: this.noiseFloor,
      pulseCount: this.pulses.length,
      calibrating: this.startedAt == null || now - this.startedAt < this.options.calibrationMs,
    };
  }

  /**
   * @param {number} dbfs expo-audio metering 값(-160~0 dBFS)
   * @param {number} now 단조 증가하는 밀리초 시각
   */
  process(dbfs, now) {
    if (!Number.isFinite(dbfs) || !Number.isFinite(now)) return this.snapshot(null, now);
    if (this.detected) return this.snapshot(dbfs, now);
    if (this.startedAt == null) this.startedAt = now;

    const calibrating = now - this.startedAt < this.options.calibrationMs;
    if (calibrating) {
      // 첫 1.6초 동안 현장 배경음을 빠르게 익힌다.
      this.noiseFloor = this.noiseFloor * 0.72 + dbfs * 0.28;
      return this.snapshot(dbfs, now);
    }

    const threshold = this.threshold;
    const onThreshold = threshold;
    const offThreshold = threshold - this.options.hysteresisDb;
    const loud = this.active ? dbfs >= offThreshold : dbfs >= onThreshold;

    if (loud) {
      if (!this.active) {
        this.active = true;
        this.activeSince = now;
        this.activePeak = dbfs;
      } else {
        this.activePeak = Math.max(this.activePeak, dbfs);
      }

      if (now - this.activeSince >= this.options.sustainedMs) {
        return this.finish('sustained', dbfs, now);
      }
    } else if (this.active) {
      const duration = now - this.activeSince;
      if (duration >= this.options.minPulseMs && duration <= this.options.maxPulseMs) {
        this.pulses.push({ start: this.activeSince, end: now, peak: this.activePeak });
      }
      this.active = false;
      this.activeSince = null;
      this.activePeak = -Infinity;
    } else {
      // 큰 소리가 아닐 때만 천천히 배경 소음 기준을 따라간다.
      this.noiseFloor = this.noiseFloor * 0.985 + dbfs * 0.015;
    }

    this.pulses = this.pulses.filter(p => now - p.end <= this.options.patternWindowMs);
    const recent = this.pulses.slice(-this.options.patternPulseCount);
    if (recent.length === this.options.patternPulseCount) {
      const span = recent.at(-1).end - recent[0].start;
      const validGaps = recent.slice(1).filter((p, i) => {
        const gap = p.start - recent[i].end;
        return gap >= 80 && gap <= this.options.maxPulseGapMs;
      }).length;
      // 여섯 번 중 한 번은 경보기의 묶음 사이 휴지나 측정 누락일 수 있다.
      if (span <= this.options.patternWindowMs && validGaps >= recent.length - 2) {
        return this.finish('repeating-pulse', dbfs, now);
      }
    }

    return this.snapshot(dbfs, now);
  }

  finish(reason, dbfs, now) {
    this.detected = true;
    const peaks = this.pulses.map(p => p.peak).filter(Number.isFinite);
    peaks.push(this.activePeak, dbfs);
    return {
      ...this.snapshot(dbfs, now),
      detected: true,
      reason,
      peakDbfs: Math.max(...peaks.filter(Number.isFinite)),
    };
  }
}
