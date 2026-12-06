interface IconProps {
  name: string;
  className?: string;
}

export function Icon({ name, className = 'text-[20px]' }: IconProps) {
  return (
    <span className={`material-symbols-outlined ${className}`} aria-hidden="true">
      {name}
    </span>
  );
}
