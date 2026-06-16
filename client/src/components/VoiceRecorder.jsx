import React, { useState, useRef, useCallback } from 'react';
import { Mic, MicOff, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../services/api';

/**
 * VoiceRecorder — Phase 1D: Medical Scribe
 * Records audio via MediaRecorder API, uploads to /api/visits/:id/transcribe,
 * returns transcript text. Batch processing (record → stop → upload → get result).
 */
const VoiceRecorder = ({ visitId, onTranscript, language = 'en' }) => {
    const [recording, setRecording] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [duration, setDuration] = useState(0);
    const [error, setError] = useState('');
    const [lastResult, setLastResult] = useState(null);

    const mediaRecorderRef = useRef(null);
    const chunksRef = useRef([]);
    const timerRef = useRef(null);
    const streamRef = useRef(null);

    const startRecording = useCallback(async () => {
        setError('');
        setLastResult(null);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            });
            streamRef.current = stream;

            // Verify we actually have active audio tracks
            const audioTracks = stream.getAudioTracks();
            if (audioTracks.length === 0 || !audioTracks[0].enabled) {
                setError('No active microphone found. Please check your audio settings.');
                stream.getTracks().forEach(t => t.stop());
                return;
            }

            // Pick best supported mimeType
            const mimeTypes = [
                'audio/webm;codecs=opus',
                'audio/webm',
                'audio/ogg;codecs=opus',
                'audio/mp4',
                ''  // empty = browser default
            ];
            const mimeType = mimeTypes.find(t => !t || MediaRecorder.isTypeSupported(t));

            const recorderOptions = mimeType ? { mimeType } : {};
            const mediaRecorder = new MediaRecorder(stream, recorderOptions);
            mediaRecorderRef.current = mediaRecorder;
            chunksRef.current = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    chunksRef.current.push(e.data);
                }
            };

            mediaRecorder.onstop = async () => {
                // Stop all tracks
                streamRef.current?.getTracks().forEach(t => t.stop());
                clearInterval(timerRef.current);

                if (chunksRef.current.length === 0) {
                    setError('No audio captured. Please check your microphone and try again.');
                    return;
                }

                const recordedType = mimeType || 'audio/webm';
                const blob = new Blob(chunksRef.current, { type: recordedType });

                setProcessing(true);

                try {
                    const formData = new FormData();
                    formData.append('audio', blob, `recording.${recordedType.includes('mp4') ? 'mp4' : 'webm'}`);
                    formData.append('language', language);

                    const res = await api.post(`/visits/${visitId}/transcribe`, formData, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                        timeout: 60000, // 60s timeout for transcription
                    });

                    setLastResult(res.data);
                    if (onTranscript) onTranscript(res.data);
                } catch (err) {
                    if (err.code === 'ECONNABORTED') {
                        setError('Transcription timed out. Try a shorter recording.');
                    } else if (err.response?.data?.error) {
                        setError(err.response.data.error);
                    } else if (err.response?.status) {
                        setError(`Server error (${err.response.status}). Please try again.`);
                    } else {
                        setError('Could not reach server. Check your connection.');
                    }
                } finally {
                    setProcessing(false);
                }
            };

            // Catch recorder-level errors
            mediaRecorder.onerror = (event) => {
                streamRef.current?.getTracks().forEach(t => t.stop());
                clearInterval(timerRef.current);
                setRecording(false);
                setError('Recording error: ' + (event.error?.message || 'Unknown error. Please try again.'));
            };

            // Start WITHOUT timeslice — single blob delivered on stop (most reliable)
            mediaRecorder.start();
            setRecording(true);
            setDuration(0);

            timerRef.current = setInterval(() => {
                setDuration(d => d + 1);
            }, 1000);
        } catch (err) {
            if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
                setError('Microphone access denied. Please allow microphone in browser settings.');
            } else if (err.name === 'NotFoundError') {
                setError('No microphone found. Please connect a microphone and try again.');
            } else {
                setError('Microphone error: ' + err.message);
            }
        }
    }, [visitId, language, onTranscript]);

    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current && recording) {
            if (duration < 2) {
                setError('Please record for at least 2 seconds.');
                return;
            }
            try {
                if (mediaRecorderRef.current.state === 'recording') {
                    mediaRecorderRef.current.stop();
                }
            } catch { /* already stopped */ }
            setRecording(false);
        }
    }, [recording, duration]);

    const formatDuration = (s) => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return `${m}:${sec.toString().padStart(2, '0')}`;
    };

    return (
        <div style={S.container}>
            {/* Record Button */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {!recording && !processing && (
                    <button onClick={startRecording} style={S.recordBtn} title="Start recording">
                        <Mic size={18} />
                        <span>Record Dictation</span>
                    </button>
                )}

                {recording && (
                    <>
                        <button onClick={stopRecording} style={S.stopBtn} title="Stop recording">
                            <MicOff size={18} />
                            <span>Stop</span>
                        </button>
                        <div style={S.timer}>
                            <div style={S.pulse} />
                            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#ef4444' }}>
                                {formatDuration(duration)}
                            </span>
                        </div>
                    </>
                )}

                {processing && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#E0AA3E', fontSize: '0.85rem', fontWeight: 600 }}>
                        <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                        Transcribing...
                    </div>
                )}
            </div>

            {/* Error */}
            {error && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontSize: '0.78rem', marginTop: 8 }}>
                    <AlertTriangle size={14} /> {error}
                </div>
            )}

            {/* Result */}
            {lastResult && (
                <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)', marginTop: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, fontSize: '0.75rem', color: '#22c55e', fontWeight: 600 }}>
                        <CheckCircle2 size={13} />
                        Transcribed ({lastResult.duration ? `${Math.round(lastResult.duration)}s` : 'done'})
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                        {lastResult.transcript}
                    </div>
                </div>
            )}

            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );
};

const S = {
    container: { marginBottom: 12 },
    recordBtn: {
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '8px 16px', borderRadius: 10,
        border: '1px solid rgba(224,170,62,0.3)',
        background: 'rgba(224,170,62,0.06)',
        color: '#E0AA3E', fontSize: '0.85rem', fontWeight: 600,
        cursor: 'pointer',
    },
    stopBtn: {
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '8px 16px', borderRadius: 10,
        border: '1px solid rgba(239,68,68,0.3)',
        background: 'rgba(239,68,68,0.08)',
        color: '#ef4444', fontSize: '0.85rem', fontWeight: 600,
        cursor: 'pointer',
    },
    timer: {
        display: 'flex', alignItems: 'center', gap: 6,
    },
    pulse: {
        width: 8, height: 8, borderRadius: '50%',
        background: '#ef4444',
        animation: 'pulse 1.5s ease-in-out infinite',
    },
};

export default VoiceRecorder;
