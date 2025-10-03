
import React from 'react';

export const Spinner: React.FC = () => (
    <>
        <style>{`
            @keyframes spinner-rotate {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
            .spinner {
                border: 3px solid rgba(255, 255, 255, 0.3);
                border-top-color: #00F5D4;
                border-radius: 50%;
                width: 24px;
                height: 24px;
                animation: spinner-rotate 0.8s linear infinite;
            }
        `}</style>
        <div className="spinner"></div>
    </>
);
