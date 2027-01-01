import type { ReactNode } from 'react';
import { Settings } from 'lucide-react';

interface GearSpinnerProps {
  className?: string;
}

/** Rotating gear icon displayed inside buttons while a process is running. */
export function GearSpinner({ className = 'w-3.5 h-3.5' }: GearSpinnerProps) {
  return <Settings className={`${className} animate-spin shrink-0`} aria-hidden="true" />;
}

interface ButtonProcessLabelProps {
  active: boolean;
  label: string;
  spinnerClassName?: string;
  children: ReactNode;
}

/** Swaps button contents for a rotating gear + contextual status label while busy. */
export function ButtonProcessLabel({
  active,
  label,
  spinnerClassName = 'w-3.5 h-3.5',
  children,
}: ButtonProcessLabelProps) {
  if (active) {
    return (
      <>
        <GearSpinner className={spinnerClassName} />
        <span>{label}</span>
      </>
    );
  }
  return <>{children}</>;
}
