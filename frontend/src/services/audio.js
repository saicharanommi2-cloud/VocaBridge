// VocaBridge Offline Voice Clip Service
// Lets caregivers record short familiar voice clips per phrase (fixes missing Telugu/Hindi TTS voices!)

let currentAudio = null;

export function isRecordingSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function stopAudioClip() {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
}

export function playAudioClip(audioData, { onStart, onEnd, onError } = {}) {
  if (!audioData) return false;
  stopAudioClip();
  try {
    const audio = new Audio(audioData);
    currentAudio = audio;
    audio.onplay = () => onStart?.();
    audio.onended = () => {
      currentAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      currentAudio = null;
      onError?.('Recorded clip could not play; falling back to device voice.');
    };
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        currentAudio = null;
        onError?.('Audio playback blocked by browser.');
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not process audio clip.'));
    reader.readAsDataURL(blob);
  });
}
