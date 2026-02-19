import { useState, useEffect } from 'react';

export default function ProgressRing({ progress = 0, size = 80, strokeWidth = 6, color = 'hsl(10, 70%, 55%)', label, value, icon: Icon }) {
    const [animatedProgress, setAnimatedProgress] = useState(0);
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (animatedProgress / 100) * circumference;

    useEffect(() => {
        const timer = setTimeout(() => {
            setAnimatedProgress(Math.min(progress, 100));
        }, 100);
        return () => clearTimeout(timer);
    }, [progress]);

    return (
        <div className="flex flex-col items-center gap-1">
            <div className="relative" style={{ width: size, height: size }}>
                <svg width={size} height={size} className="transform -rotate-90">
                    {/* Background circle */}
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={strokeWidth}
                        className="text-gray-200 dark:text-gray-700"
                    />
                    {/* Progress circle */}
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke={color}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={offset}
                        style={{ transition: 'stroke-dashoffset 1s ease-out' }}
                    />
                </svg>
                {/* Center content */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                    {Icon && <Icon style={{ color, width: 18, height: 18 }} />}
                    <span className="text-base font-bold font-lexend" style={{ lineHeight: 1.2 }}>{value}</span>
                </div>
            </div>
            {label && <p className="text-xs text-muted text-center mt-1">{label}</p>}
        </div>
    );
}
