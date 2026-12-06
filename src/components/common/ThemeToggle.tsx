import { Icon } from '@/src/components/common/Icon';
import { useTheme } from '@/src/context/ThemeContext';

export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle color theme"
      className="inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-150 shrink-0 dw-focus"
    >
      <Icon name={isDark ? 'light_mode' : 'dark_mode'} className="text-[20px]" />
    </button>
  );
}
