import React, { useState, useRef } from 'react';
import { Mic, Square, Play, Trash2 } from 'lucide-react';
import { isRecordingSupported, blobToDataUrl, playAudioClip, stopAudioClip } from '../../services/audio';

export function AudioRecorder({ audioData, onChange }) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  const supported = isRecordingSupported();

  const startRecording = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 1_200_000) {
          setError('Clip too large. Please keep recordings under 6 seconds.');
          return;
        }
        const dataUrl = await blobToDataUrl(blob);
        onChange(dataUrl);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
          setRecording(false);
        }
      }, 6000);
    } catch {
      setError('Microphone permission denied or unavailable.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  if (!supported) {
    return <p className="muted-note" style={{ margin: 0 }}>Voice recording is not supported in this browser.</p>;
  }

  return (
    <div className="audio-recorder-box">
      {!recording ? (
        <button type="button" className="btn-outline" onClick={startRecording}>
          <Mic size={16} />
          <span>{audioData ? 'Re-record Voice Clip' : 'Record Voice Clip (max 6s)'}</span>
        </button>
      ) : (
        <button type="button" className="sb-btn sb-btn-danger" onClick={stopRecording}>
          <Square size={14} />
          <span>Recording… Stop</span>
        </button>
      )}

      {audioData && !recording && (
        <>
          <button
            type="button"
            className="btn-outline"
            onClick={() => playAudioClip(audioData)}
            title="Play recorded voice clip"
          >
            <Play size={16} />
            <span>Play</span>
          </button>
          <button
            type="button"
            className="btn-outline-danger"
            onClick={() => {
              stopAudioClip();
              onChange('');
            }}
            title="Remove clip"
          >
            <Trash2 size={16} />
          </button>
        </>
      )}
      {error && <span className="error-text">{error}</span>}
    </div>
  );
}
