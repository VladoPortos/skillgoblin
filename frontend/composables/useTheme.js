import { useSession } from './useSession';

// Only the app root owns listeners and reads preferences. Header buttons
// share the state without fetching it again on every navigation.
export function useTheme() {
  const isDark = useState('dark-mode', () => true);
  const { userId } = useSession();
  const version = useState('theme-version', () => 0);

  async function toggleTheme() {
    version.value++;
    isDark.value = !isDark.value;
    const theme = isDark.value ? 'dark' : 'light';
    try { localStorage.setItem('theme', theme); } catch { /* Storage may be disabled. */ }
    if (userId.value) {
      try {
        await $fetch('/api/users/theme', { method: 'POST', body: { theme } });
      } catch (error) {
        console.error('Error saving theme preference:', error);
      }
    }
  }

  return { isDark, toggleTheme };
}

export function useThemeSync() {
  const { userId } = useSession();
  const isDark = useState('dark-mode', () => true);
  const version = useState('theme-version', () => 0);
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');

  function guestPreference() {
    try { return localStorage.getItem('theme'); } catch { return null; }
  }

  function onSystemChange(event) {
    if (!userId.value && !guestPreference()) isDark.value = event.matches;
  }

  watch(isDark, dark => document.documentElement.classList.toggle('dark', dark), { immediate: true });
  watch(userId, async id => {
    const token = ++version.value;
    if (!id) {
      const guest = guestPreference();
      if (guest) isDark.value = guest === 'dark';
      return;
    }
    try {
      const data = await $fetch('/api/users/theme');
      if (version.value === token && data?.theme) isDark.value = data.theme === 'dark';
    } catch (error) {
      console.error('Error fetching theme preference:', error);
    }
  }, { immediate: true });

  scheme.addEventListener('change', onSystemChange);
  onBeforeUnmount(() => scheme.removeEventListener('change', onSystemChange));
}
