import React, { useEffect, useRef } from 'react';

interface VisualizerProps {
  isActive: boolean;
}

const Visualizer: React.FC<VisualizerProps> = ({ isActive }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // "LED Bar" visualizer style
    const barCount = 32;
    let bars: number[] = Array(barCount).fill(0);

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const gap = 2;
      const barWidth = (canvas.width - (bars.length - 1) * gap) / bars.length;

      bars = bars.map((prev) => {
        if (!isActive) return Math.max(prev * 0.9, 0.5); // Decay to almost flat
        const target = Math.random() * canvas.height * 0.9;
        return prev + (target - prev) * 0.15; // Smooth transition
      });

      bars.forEach((height, i) => {
        const x = i * (barWidth + gap);
        const y = (canvas.height - height) / 2;
        
        // Active state: Safety Orange to Hot Pink gradient
        // Idle state: Dim gray
        const gradient = ctx.createLinearGradient(0, y, 0, y + height);
        if (isActive) {
          gradient.addColorStop(0, '#FF4D00'); // Sonic Orange
          gradient.addColorStop(1, '#FF0055'); // Hot Pinkish
        } else {
          gradient.addColorStop(0, '#333');
          gradient.addColorStop(1, '#222');
        }
        
        ctx.fillStyle = gradient;
        
        // Draw rounded rect manually or just fillRect for sharp LED look
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, height, 2);
        ctx.fill();
        
        // Add a "reflection" opacity for glass effect
        ctx.fillStyle = isActive ? 'rgba(255, 255, 255, 0.1)' : 'transparent';
        ctx.fill();
      });

      animationRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [isActive]);

  return (
    <canvas 
      ref={canvasRef} 
      width={400} 
      height={48} 
      className="w-full h-12 opacity-90"
    />
  );
};

export default Visualizer;