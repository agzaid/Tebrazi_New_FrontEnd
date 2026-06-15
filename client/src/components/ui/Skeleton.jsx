import { memo } from 'react';

/**
 * Skeleton — animated placeholder shown while content loads.
 * 
 * @param {string} variant - 'text' | 'circle' | 'rectangle' (default: 'rectangle')
 * @param {string|number} width - CSS width
 * @param {string|number} height - CSS height  
 * @param {number} count - Number of skeletons to render
 * @param {string} className - Additional CSS class
 */
const Skeleton = memo(function Skeleton({ 
    variant = 'rectangle', 
    width, 
    height, 
    count = 1, 
    className = '',
    style = {} 
}) {
    const baseStyle = {
        width: width || '100%',
        height: height || (variant === 'text' ? '1em' : variant === 'circle' ? width || '40px' : '100px'),
        borderRadius: variant === 'circle' ? '50%' : variant === 'text' ? '4px' : '8px',
        background: 'linear-gradient(90deg, var(--surface-alt, #1a1a2e) 25%, var(--surface-hover, #252540) 50%, var(--surface-alt, #1a1a2e) 75%)',
        backgroundSize: '200% 100%',
        animation: 'skeleton-shimmer 1.5s ease-in-out infinite',
        ...style
    };

    return (
        <>
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className={`skeleton ${className}`} style={baseStyle} aria-hidden="true" />
            ))}
        </>
    );
});

export default Skeleton;
