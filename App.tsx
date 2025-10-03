
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';
import { type JobSettings, type PendingJob, type CompletedJob, Orientation, ProcessingStatus } from './types';
import { MAX_FILES } from './constants';
import { fileToBase64, cropImage } from './utils/imageUtils';
import { animateImage } from './services/geminiService';
import { UploadIcon, TrashIcon, DownloadIcon, VideoIcon, SettingsIcon, ErrorIcon } from './components/Icons';
import { Spinner } from './components/Spinner';

const App: React.FC = () => {
    const [settings, setSettings] = useState<JobSettings>({
        orientation: Orientation.HORIZONTAL,
        slowMotion: false,
        stabilization: true,
    });
    const [pendingJobs, setPendingJobs] = useState<PendingJob[]>([]);
    const [completedJobs, setCompletedJobs] = useState<CompletedJob[]>([]);
    const [isProcessing, setIsProcessing] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        // Fix: Per coding guidelines, do not store API key in state. Check for it directly from process.env.
        if (!process.env.API_KEY) {
            setError("API_KEY environment variable not set.");
        }
    }, []);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.files) {
            const files = Array.from(event.target.files);
            const remainingSlots = MAX_FILES - pendingJobs.length;
            const filesToAdd = files.slice(0, remainingSlots);

            if (files.length > remainingSlots) {
                alert(`You can only add ${remainingSlots} more files. Max queue size is ${MAX_FILES}.`);
            }

            // Fix: Explicitly type the 'file' parameter to resolve type inference issues where 'file' was being treated as 'unknown'. This fixes errors related to accessing 'file.name' and using 'file' in URL.createObjectURL.
            const newJobs: PendingJob[] = filesToAdd.map((file: File) => ({
                id: `${file.name}-${Date.now()}`,
                file,
                previewUrl: URL.createObjectURL(file),
                status: ProcessingStatus.IDLE,
            }));

            setPendingJobs(prev => [...prev, ...newJobs]);
        }
        event.target.value = '';
    };

    const removePendingJob = (id: string) => {
        setPendingJobs(prev => prev.filter(job => job.id !== id));
    };

    const handleStartProcessing = useCallback(async () => {
        // Fix: Per coding guidelines, do not read API key from state.
        if (!process.env.API_KEY) {
            setError("Cannot start processing: API Key is missing.");
            return;
        }
        setIsProcessing(true);
        setError(null);
        
        // Fix: Per coding guidelines, initialize with API key directly from process.env.
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        const jobsToProcess = [...pendingJobs];

        for (const job of jobsToProcess) {
            try {
                setPendingJobs(prev => prev.map(p => p.id === job.id ? { ...p, status: ProcessingStatus.PROCESSING, progressMessage: "Preparing image..." } : p));
                
                let imageB64 = await fileToBase64(job.file);
                
                if (settings.orientation === Orientation.VERTICAL) {
                     setPendingJobs(prev => prev.map(p => p.id === job.id ? { ...p, progressMessage: "Cropping image..." } : p));
                     const img = new Image();
                     img.src = imageB64;
                     await new Promise(resolve => { img.onload = resolve });
                     if(img.width > img.height) {
                         imageB64 = await cropImage(imageB64, 9 / 16);
                     }
                }

                const onProgress = (message: string) => {
                    setPendingJobs(prev => prev.map(p => p.id === job.id ? { ...p, progressMessage: message } : p));
                };

                const videoUrl = await animateImage(ai, imageB64, settings, onProgress);

                setCompletedJobs(prev => [...prev, {
                    id: job.id,
                    thumbnailUrl: job.previewUrl,
                    videoUrl,
                    fileName: job.file.name.replace(/\.[^/.]+$/, "") + ".mp4",
                }]);
                setPendingJobs(prev => prev.filter(p => p.id !== job.id));
            } catch (err) {
                console.error(`Failed to process job ${job.id}:`, err);
                const errorMessage = err instanceof Error ? err.message : "An unknown error occurred.";
                setPendingJobs(prev => prev.map(p => p.id === job.id ? { ...p, status: ProcessingStatus.ERROR, progressMessage: errorMessage.substring(0, 100) } : p));
            }
        }

        setIsProcessing(false);
    }, [pendingJobs, settings]);
    
    // Fix: Per coding guidelines, do not use API key from state.
    const canStart = useMemo(() => pendingJobs.length > 0 && !isProcessing && !!process.env.API_KEY, [pendingJobs, isProcessing]);
    const canUpload = useMemo(() => pendingJobs.length < MAX_FILES, [pendingJobs.length]);

    return (
        <div style={{
            fontFamily: "'Inter', sans-serif",
            backgroundColor: '#121212',
            color: '#E0E0E0',
            minHeight: '100vh',
            padding: '2rem',
        }}>
            <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
                <Header />
                {error && <ErrorMessage message={error} />}

                <main style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '2rem', alignItems: 'flex-start' }}>
                    <ControlsPanel
                        settings={settings}
                        setSettings={setSettings}
                        onFileChange={handleFileChange}
                        onStart={handleStartProcessing}
                        canStart={canStart}
                        canUpload={canUpload}
                        isProcessing={isProcessing}
                        pendingCount={pendingJobs.length}
                    />

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                        <QueueSection title="Pending Queue" count={pendingJobs.length}>
                            {pendingJobs.map(job => (
                                <PendingJobCard key={job.id} job={job} onRemove={removePendingJob} isProcessing={isProcessing} />
                            ))}
                            {pendingJobs.length === 0 && <EmptyState message="Upload photos to get started." />}
                        </QueueSection>

                        <QueueSection title="Completed Videos" count={completedJobs.length}>
                            {completedJobs.map(job => (
                                <CompletedJobCard key={job.id} job={job} />
                            ))}
                             {completedJobs.length === 0 && <EmptyState message="Completed videos will appear here." />}
                        </QueueSection>
                    </div>
                </main>
            </div>
        </div>
    );
};

const Header: React.FC = () => (
    <header style={{ marginBottom: '2rem', textAlign: 'center' }}>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 700, letterSpacing: '-0.5px', margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem' }}>
            <VideoIcon />
            Real Estate Photo Animator
        </h1>
        <p style={{ color: '#A0A0A0', marginTop: '0.5rem', fontSize: '1.1rem' }}>
            Transform static property photos into captivating, cinematic video clips.
        </p>
    </header>
);

const ErrorMessage: React.FC<{ message: string }> = ({ message }) => (
    <div style={{ backgroundColor: '#422020', border: '1px solid #FF5555', color: '#FFD0D0', padding: '1rem', borderRadius: '8px', marginBottom: '2rem', textAlign: 'center' }}>
        <strong>Error:</strong> {message}
    </div>
);

const ControlsPanel: React.FC<{
    settings: JobSettings;
    setSettings: React.Dispatch<React.SetStateAction<JobSettings>>;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onStart: () => void;
    canStart: boolean;
    canUpload: boolean;
    isProcessing: boolean;
    pendingCount: number;
}> = ({ settings, setSettings, onFileChange, onStart, canStart, canUpload, isProcessing, pendingCount }) => {
    
    const handleSettingChange = <K extends keyof JobSettings,>(key: K, value: JobSettings[K]) => {
        setSettings(prev => ({...prev, [key]: value}));
    };

    return (
        <aside style={{ 
            backgroundColor: '#1E1E1E', 
            padding: '1.5rem', 
            borderRadius: '12px',
            border: '1px solid #333',
            position: 'sticky',
            top: '2rem'
        }}>
            <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid #333', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
                <SettingsIcon /> Settings
            </h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 500 }}>Orientation</span>
                    <select
                        value={settings.orientation}
                        onChange={(e) => handleSettingChange('orientation', e.target.value as Orientation)}
                        disabled={isProcessing}
                        style={selectStyle}
                    >
                        <option value={Orientation.HORIZONTAL}>Horizontal (16:9)</option>
                        <option value={Orientation.VERTICAL}>Vertical (9:16)</option>
                    </select>
                </label>

                <ToggleSwitch
                    label="Slow Motion"
                    checked={settings.slowMotion}
                    onChange={(checked) => handleSettingChange('slowMotion', checked)}
                    disabled={isProcessing}
                />
                
                <ToggleSwitch
                    label="Stabilization"
                    checked={settings.stabilization}
                    onChange={(checked) => handleSettingChange('stabilization', checked)}
                    disabled={isProcessing}
                />
            </div>
            
            <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid #333' }}>
                <label style={uploadButtonStyle(canUpload, isProcessing)}>
                    <UploadIcon />
                    Upload Photos ({MAX_FILES - pendingCount} left)
                    <input
                        type="file"
                        multiple
                        accept="image/jpeg, image/png, image/webp"
                        onChange={onFileChange}
                        disabled={!canUpload || isProcessing}
                        style={{ display: 'none' }}
                    />
                </label>
                
                <button
                    onClick={onStart}
                    disabled={!canStart}
                    style={startButtonStyle(canStart)}
                >
                    {isProcessing ? 'Processing...' : `Start (${pendingCount})`}
                </button>
            </div>
        </aside>
    );
};

const ToggleSwitch: React.FC<{ label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }> = ({ label, checked, onChange, disabled }) => {
    return (
        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1 }}>
            <span style={{ fontWeight: 500 }}>{label}</span>
            <div style={{ position: 'relative' }}>
                <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} disabled={disabled} style={{ opacity: 0, width: 0, height: 0 }} />
                <div style={{ width: '44px', height: '24px', backgroundColor: checked ? '#00A88B' : '#444', borderRadius: '12px', transition: 'background-color 0.2s' }} />
                <div style={{ position: 'absolute', top: '2px', left: checked ? '22px' : '2px', width: '20px', height: '20px', backgroundColor: 'white', borderRadius: '50%', transition: 'left 0.2s' }} />
            </div>
        </label>
    );
};

const QueueSection: React.FC<{ title: string; count: number; children: React.ReactNode }> = ({ title, count, children }) => (
    <section>
        <h2 style={{ marginTop: 0, marginBottom: '1rem', color: '#B0B0B0' }}>
            {title} <span style={{ backgroundColor: '#333', color: '#E0E0E0', padding: '0.2rem 0.6rem', borderRadius: '6px', fontSize: '0.9rem', fontWeight: 500 }}>{count}</span>
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
            {children}
        </div>
    </section>
);

const PendingJobCard: React.FC<{ job: PendingJob; onRemove: (id: string) => void; isProcessing: boolean }> = ({ job, onRemove, isProcessing }) => {
    const isThisJobProcessing = job.status === ProcessingStatus.PROCESSING;
    const hasError = job.status === ProcessingStatus.ERROR;
    
    return (
        <div style={cardStyle}>
            <div style={{ position: 'relative' }}>
                <img src={job.previewUrl} alt={job.file.name} style={{ width: '100%', height: '120px', objectFit: 'cover', borderRadius: '8px 8px 0 0', display: 'block' }}/>
                 {(isThisJobProcessing || hasError) && (
                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0.5rem', color: 'white', textAlign: 'center' }}>
                       {isThisJobProcessing && <Spinner />}
                       {hasError && <ErrorIcon />}
                       <p style={{ marginTop: '0.5rem', fontSize: '0.8rem', lineHeight: 1.3, margin: 0, maxWidth: '100%' }}>{job.progressMessage}</p>
                    </div>
                 )}
            </div>
            <div style={{ padding: '0.75rem' }}>
                <p style={{ fontSize: '0.8rem', fontWeight: 500, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{job.file.name}</p>
                <p style={{ fontSize: '0.7rem', color: '#888', margin: '4px 0 0' }}>{Math.round(job.file.size / 1024)} KB</p>
            </div>
            {!isThisJobProcessing && !isProcessing && (
                <button onClick={() => onRemove(job.id)} style={removeButtonStyle}>
                    <TrashIcon />
                </button>
            )}
        </div>
    );
};

const CompletedJobCard: React.FC<{ job: CompletedJob }> = ({ job }) => {
    return (
        <div style={cardStyle}>
            <div style={{ position: 'relative', width: '100%', height: '120px', borderRadius: '8px 8px 0 0', overflow: 'hidden' }}>
                <video
                    src={job.videoUrl}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    playsInline
                    autoPlay
                    muted
                    loop
                />
            </div>
            <div style={{ padding: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <p style={{ fontSize: '0.8rem', fontWeight: 500, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, marginRight: '0.5rem' }}>
                    {job.fileName}
                </p>
                <a href={job.videoUrl} download={job.fileName} style={downloadButtonStyle}>
                    <DownloadIcon />
                </a>
            </div>
        </div>
    );
};

const EmptyState: React.FC<{ message: string }> = ({ message }) => (
    <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem 1rem', backgroundColor: '#1E1E1E', borderRadius: '12px', border: '1px dashed #444' }}>
        <p style={{ margin: 0, color: '#888' }}>{message}</p>
    </div>
);

// Styles
const baseButtonStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.75rem 1rem',
    fontSize: '1rem',
    fontWeight: 600,
    borderRadius: '8px',
    border: 'none',
    cursor: 'pointer',
    transition: 'background-color 0.2s, opacity 0.2s',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
};

const selectStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.5rem',
    backgroundColor: '#333',
    color: '#E0E0E0',
    border: '1px solid #555',
    borderRadius: '6px',
    fontSize: '0.9rem',
};

const uploadButtonStyle = (canUpload: boolean, isProcessing: boolean): React.CSSProperties => ({
    ...baseButtonStyle,
    backgroundColor: '#333',
    color: '#E0E0E0',
    marginBottom: '0.75rem',
    opacity: (!canUpload || isProcessing) ? 0.5 : 1,
    cursor: (!canUpload || isProcessing) ? 'not-allowed' : 'pointer',
});

const startButtonStyle = (canStart: boolean): React.CSSProperties => ({
    ...baseButtonStyle,
    backgroundColor: '#00A88B',
    color: '#FFFFFF',
    opacity: canStart ? 1 : 0.5,
    cursor: canStart ? 'pointer' : 'not-allowed',
});

const cardStyle: React.CSSProperties = {
    backgroundColor: '#1E1E1E',
    borderRadius: '8px',
    border: '1px solid #333',
    overflow: 'hidden',
    position: 'relative',
    transition: 'transform 0.2s, box-shadow 0.2s',
};

const removeButtonStyle: React.CSSProperties = {
    position: 'absolute',
    top: '8px',
    right: '8px',
    background: 'rgba(0, 0, 0, 0.6)',
    border: 'none',
    borderRadius: '50%',
    width: '28px',
    height: '28px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    color: 'white',
    padding: 0,
};

const downloadButtonStyle: React.CSSProperties = {
    background: '#333',
    border: 'none',
    borderRadius: '6px',
    width: '32px',
    height: '32px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    color: 'white',
    padding: 0,
    flexShrink: 0
};


export default App;