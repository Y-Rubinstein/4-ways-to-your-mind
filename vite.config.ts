/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { configDefaults } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    // Listen on all interfaces so the browser on the host can reach the container.
    host: true,
    port: 5173,
    strictPort: true,
    // File-change events don't cross the Windows -> Docker bind mount; poll instead.
    watch: { usePolling: true },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Agent worktrees live under .claude/worktrees; never run their copies here.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
});
