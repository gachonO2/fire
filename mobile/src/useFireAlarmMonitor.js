import { useEffect, useRef, useState } from 'react';
import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';

import { FireAlarmPatternDetector } from './fireAlarmDetector.mjs';

const RECORDING_OPTIONS = {
  ...RecordingPresets.LOW_QUALITY,
  numberOfChannels: 1,
  bitRate: 32000,
  isMeteringEnabled: true,
};

const CYCLE_MS = 3 * 60 * 1000;

function removeRecording(uri) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (_) { /* 캐시 정리 실패가 감시를 중단시키면 안 된다 */ }
}

/**
 * 실행 중(백그라운드 녹음이 허용된 개발 빌드 포함) 마이크 음량을 감시한다.
 * 녹음 파일은 3분마다 끊어 즉시 지워 저장 공간이 계속 늘지 않게 한다.
 */
export function useFireAlarmMonitor({ enabled, onDetected }) {
  const detector = useRef(new FireAlarmPatternDetector()).current;
  const onDetectedRef = useRef(onDetected);
  const detectionSent = useRef(false);
  const [monitor, setMonitor] = useState({
    state: enabled ? 'starting' : 'paused',
    label: enabled ? '화재경보기 감시 준비 중' : '감시 일시정지',
    dbfs: null,
    thresholdDbfs: null,
    pulseCount: 0,
  });

  onDetectedRef.current = onDetected;

  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 180);

  useEffect(() => {
    let cancelled = false;
    let cycling = false;
    let cycleTimer = null;

    async function stopAndClean() {
      try {
        if (recorder.isRecording) await recorder.stop();
      } catch (_) {}
      removeRecording(recorder.uri);
    }

    async function start() {
      if (!enabled) {
        setMonitor(m => ({ ...m, state: 'paused', label: '대피 안내 중 감시 일시정지' }));
        return;
      }

      detectionSent.current = false;
      detector.reset();
      setMonitor(m => ({ ...m, state: 'starting', label: '화재경보기 감시 준비 중' }));

      try {
        let permission = await getRecordingPermissionsAsync();
        if (!permission.granted && permission.canAskAgain !== false) {
          permission = await requestRecordingPermissionsAsync();
        }
        if (!permission.granted) {
          setMonitor({
            state: 'permission-denied',
            label: '마이크 권한 필요 — 기기 설정에서 허용하세요',
            dbfs: null,
            thresholdDbfs: null,
            pulseCount: 0,
          });
          return;
        }

        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: 'mixWithOthers',
        });
        await recorder.prepareToRecordAsync(RECORDING_OPTIONS);
        if (cancelled) return;
        recorder.record();
        setMonitor(m => ({ ...m, state: 'calibrating', label: '주변 소음 기준 측정 중' }));

        cycleTimer = setInterval(async () => {
          if (cancelled || cycling || !recorder.isRecording) return;
          cycling = true;
          try {
            await recorder.stop();
            removeRecording(recorder.uri);
            if (!cancelled) {
              await recorder.prepareToRecordAsync(RECORDING_OPTIONS);
              recorder.record();
            }
          } catch (_) {
            if (!cancelled) setMonitor(m => ({ ...m, state: 'error', label: '마이크 감시 재시작 필요' }));
          } finally {
            cycling = false;
          }
        }, CYCLE_MS);
      } catch (error) {
        if (!cancelled) {
          setMonitor({
            state: 'error',
            label: `마이크 감시 오류: ${error?.message || '알 수 없는 오류'}`,
            dbfs: null,
            thresholdDbfs: null,
            pulseCount: 0,
          });
        }
      }
    }

    start();
    return () => {
      cancelled = true;
      clearInterval(cycleTimer);
      stopAndClean();
    };
  }, [enabled, recorder.id]);

  useEffect(() => {
    if (!enabled || !recorderState.isRecording || !Number.isFinite(recorderState.metering)) return;

    const result = detector.process(recorderState.metering, Date.now());
    const dbfs = Math.round(recorderState.metering);
    const thresholdDbfs = Math.round(result.thresholdDbfs);
    setMonitor({
      state: result.calibrating ? 'calibrating' : 'listening',
      label: result.calibrating ? '주변 소음 기준 측정 중' : '화재경보기 소리 감시 중',
      dbfs,
      thresholdDbfs,
      pulseCount: result.pulseCount,
    });

    if (result.detected && !detectionSent.current) {
      detectionSent.current = true;
      setMonitor(m => ({ ...m, state: 'detected', label: '화재경보기 소리 감지' }));
      onDetectedRef.current?.(result);
    }
  }, [enabled, recorderState.isRecording, recorderState.metering, detector]);

  return monitor;
}
