'use client';

import Image from 'next/image';
import type { ChangeEvent, DragEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadFFmpeg } from '../lib/ffmpeg';
import { renderVideoFromImage } from '../lib/video';

type AgentStatus = 'idle' | 'busy' | 'ready';

type HistoryItem = {
  id: string;
  prompt: string;
  url: string;
  createdAt: Date;
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function formatTimestamp(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: 'short'
  }).format(date);
}

const MAX_HISTORY = 6;

export function VideoAgent() {
  const [prompt, setPrompt] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [status, setStatus] = useState<AgentStatus>('idle');
  const [message, setMessage] = useState<string>('AI agent stand-by पर है');
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
      history.forEach((item) => URL.revokeObjectURL(item.url));
    };
    // history intentionally omitted from deps for cleanup once on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status === 'idle') {
      setMessage('AI agent stand-by पर है');
    } else if (status === 'busy') {
      setMessage('Video synthesize हो रहा है...');
    } else {
      setMessage('तैयार! आपका video नीचे देखें या डाउनलोड करें');
    }
  }, [status]);

  const handleFileChange = useCallback(async (file: File | null) => {
    if (!file) {
      setImageFile(null);
      setImagePreview(null);
      return;
    }

    if (!file.type.startsWith('image/')) {
      setError('कृपया केवल image फ़ाइल चुनें.');
      return;
    }

    setError(null);
    setImageFile(file);
    setImagePreview(await fileToDataUrl(file));
    setVideoUrl(null);
  }, []);

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const droppedFile = event.dataTransfer.files?.[0];
      if (droppedFile) {
        await handleFileChange(droppedFile);
      }
    },
    [handleFileChange]
  );

  const onFileInputChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      await handleFileChange(file ?? null);
    },
    [handleFileChange]
  );

  const preventDefault = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  }, []);

  const agentStateTag = useMemo(() => {
    const statusClass = status === 'busy' ? 'busy' : status === 'ready' ? 'ready' : 'idle';
    const label = status === 'busy' ? 'Synthesizing' : status === 'ready' ? 'Video ready' : 'Stand-by';
    return (
      <span className="tag">
        <span className={`status-dot ${statusClass}`} />
        {label}
      </span>
    );
  }, [status]);

  const canGenerate = Boolean(prompt.trim() && imageFile && status !== 'busy');

  const handleGenerate = useCallback(async () => {
    if (!canGenerate || !imageFile) {
      return;
    }

    setStatus('busy');
    setError(null);
    setLoadProgress(0);

    try {
      const ffmpeg = await loadFFmpeg((ratio) => {
        setLoadProgress(Math.round(ratio * 100));
      });

      const videoData = await renderVideoFromImage(ffmpeg, imageFile, prompt);
      const blob = new Blob([videoData], { type: 'video/mp4' });
      const url = URL.createObjectURL(blob);

      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }

      setVideoUrl(url);
      setHistory((prev) => {
        const nextHistory: HistoryItem[] = [
          {
            id: crypto.randomUUID(),
            prompt,
            url,
            createdAt: new Date()
          },
          ...prev
        ].slice(0, MAX_HISTORY);

        return nextHistory;
      });
      setStatus('ready');
    } catch (err) {
      console.error(err);
      setError('Video generate करते समय दिक्कत आई. थोड़ी देर बाद फिर से कोशिश करें.');
      setStatus('idle');
    }
  }, [canGenerate, imageFile, prompt, videoUrl]);

  return (
    <div className="card">
      <div className="actions" style={{ justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        {agentStateTag}
        <span style={{ color: 'rgba(226,232,240,0.6)', fontSize: '0.9rem' }}>{message}</span>
      </div>
      <div className="grid" style={{ gap: '1.75rem' }}>
        <section>
          <header style={{ marginBottom: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>1. अपनी image अपलोड करें</h2>
            <p style={{ margin: '0.35rem 0 0', color: 'rgba(226,232,240,0.7)', fontSize: '0.9rem' }}>
              JPG, PNG या WEBP format supported हैं.
            </p>
          </header>
          <div
            onDragEnter={preventDefault}
            onDragOver={preventDefault}
            onDrop={handleDrop}
            style={{
              border: '2px dashed rgba(148, 163, 184, 0.35)',
              borderRadius: '18px',
              padding: '1.5rem',
              textAlign: 'center',
              background: 'rgba(30, 41, 59, 0.4)'
            }}
          >
            <input
              id="image-upload"
              type="file"
              accept="image/*"
              onChange={onFileInputChange}
              style={{ display: 'none' }}
            />
            <label htmlFor="image-upload" style={{ display: 'block', cursor: 'pointer' }}>
              <strong>Click करें</strong> या फाइल drag & drop करें
            </label>
            {imagePreview && (
              <div
                style={{
                  position: 'relative',
                  marginTop: '1.25rem',
                  width: '100%',
                  height: '220px',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  boxShadow: '0 20px 45px rgba(15,23,42,0.5)'
                }}
              >
                <Image
                  src={imagePreview}
                  alt="Selected visual"
                  fill
                  unoptimized
                  style={{ objectFit: 'contain' }}
                />
              </div>
            )}
          </div>
        </section>

        <section>
          <header style={{ marginBottom: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>2. Prompt दर्ज करें</h2>
            <p style={{ margin: '0.35rem 0 0', color: 'rgba(226,232,240,0.7)', fontSize: '0.9rem' }}>
              आप जो भी कहानी या vibe चाहते हैं उसे यहां लिखें. AI उसी के हिसाब से वीडियो टेक्स्ट और मूवमेंट सेट करेगा.
            </p>
          </header>
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="उदाहरण: इस product की futuristic कहानी बनाओ..."
            rows={5}
            style={{
              width: '100%',
              padding: '1rem',
              borderRadius: '16px',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              background: 'rgba(15,23,42,0.55)',
              color: '#e2e8f0',
              fontSize: '1rem',
              resize: 'vertical'
            }}
          />
        </section>

        <section>
          <header style={{ marginBottom: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>3. Video generate करें</h2>
          </header>
          <div className="actions">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!canGenerate}
              style={{
                padding: '0.85rem 1.75rem',
                borderRadius: '14px',
                border: 'none',
                background: canGenerate ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'rgba(71, 85, 105, 0.6)',
                color: '#f8fafc',
                fontWeight: 600,
                letterSpacing: '0.02em',
                cursor: canGenerate ? 'pointer' : 'not-allowed',
                transition: 'transform 0.2s ease'
              }}
            >
              {status === 'busy' ? 'Synthesizing...' : 'Generate video'}
            </button>
            {status === 'busy' && (
              <span style={{ color: 'rgba(226,232,240,0.75)' }}>
                Engine progress: <strong>{loadProgress}%</strong>
              </span>
            )}
            {error && <span style={{ color: '#fda4af' }}>{error}</span>}
          </div>
        </section>

        {videoUrl && (
          <section>
            <header style={{ marginBottom: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>🎬 Output Preview</h2>
              <p style={{ margin: '0.35rem 0 0', color: 'rgba(226,232,240,0.7)', fontSize: '0.9rem' }}>
                डाउनलोड करने से पहले वीडियो देख लें.
              </p>
            </header>
            <video
              src={videoUrl}
              controls
              style={{
                width: '100%',
                borderRadius: '18px',
                boxShadow: '0 35px 60px rgba(15, 23, 42, 0.55)'
              }}
            />
            <div className="actions" style={{ marginTop: '1rem' }}>
              <a
                href={videoUrl}
                download="ai-video.mp4"
                style={{
                  padding: '0.8rem 1.5rem',
                  borderRadius: '14px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: 'rgba(15, 23, 42, 0.65)',
                  color: '#cbd5f5',
                  fontWeight: 600
                }}
              >
                Download MP4
              </a>
            </div>
          </section>
        )}

        {history.length > 0 && (
          <section>
            <header style={{ marginBottom: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>Recent renders</h2>
              <p style={{ margin: '0.35rem 0 0', color: 'rgba(226,232,240,0.7)', fontSize: '0.9rem' }}>
                पिछली बार के outputs यहां सेव हैं.
              </p>
            </header>
            <div className="history-grid">
              {history.map((item) => (
                <div key={item.id} className="history-card">
                  <video src={item.url} controls style={{ width: '100%' }} />
                  <div>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'rgba(226,232,240,0.75)' }}>{item.prompt}</p>
                    <span style={{ fontSize: '0.75rem', color: 'rgba(148, 163, 184, 0.8)' }}>
                      {formatTimestamp(item.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
