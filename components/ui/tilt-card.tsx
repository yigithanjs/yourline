import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxRotation?: number; // max tilt in degrees (default 10)
  scale?: number; // scale on hover (default 1.05)
  disabled?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export function TiltCard({
  children,
  className,
  maxRotation = 7,
  scale = 1.02,
  disabled = false,
  onClick,
  style,
}: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [rotation, setRotation] = useState({ x: 0, y: 0 });
  const [isHovering, setIsHovering] = useState(false);

  // If disabled, render a simple div without tilt logic
  if (disabled) {
    return (
      <div 
        className={cn("relative transition-all duration-300 ease-out", className)}
        style={style}
        onClick={onClick}
      >
        {children}
      </div>
    );
  }

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;

    const rect = ref.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const mouseX = e.clientX - centerX;
    const mouseY = e.clientY - centerY;

    // Calculate rotation based on mouse position relative to center
    // Y-axis rotation corresponds to horizontal mouse position (mouseX)
    // X-axis rotation corresponds to vertical mouse position (mouseY) - inverted
    const rotateY = (mouseX / (rect.width / 2)) * maxRotation;
    const rotateX = -1 * (mouseY / (rect.height / 2)) * maxRotation;

    setRotation({ x: rotateX, y: rotateY });
  };

  const handleMouseEnter = () => setIsHovering(true);
  
  const handleMouseLeave = () => {
    setIsHovering(false);
    setRotation({ x: 0, y: 0 });
  };

  // Dynamic glare gradient position
  // We want the glare to move opposite to the rotation naturally, or track the mouse
  // Let's make it track the mouse for a "light source" feel
  const glareX = 50 + (rotation.y / maxRotation) * 50;
  const glareY = 50 + (rotation.x / maxRotation) * 50;

  return (
    <div
      ref={ref}
      className={cn("relative transition-all duration-200 ease-out preserve-3d", className)}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      style={{
        transform: isHovering
          ? `perspective(1000px) rotateX(${rotation.x}deg) rotateY(${rotation.y}deg) scale3d(${scale}, ${scale}, ${scale})`
          : "perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)",
        ...style,
      }}
    >
      {/* Glare effect */}
      <div
        className="absolute inset-0 pointer-events-none rounded-[inherit] z-20 opacity-0 transition-opacity duration-300"
        style={{
          opacity: isHovering ? 0.3 : 0,
          background: `radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.4) 0%, transparent 60%)`,
          mixBlendMode: "overlay",
        }}
      />
      {children}
    </div>
  );
}
