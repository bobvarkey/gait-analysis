import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    globals: true,
  },
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
    include: ['react', 'react-dom', 'react-router-dom'],
  },
  build: {
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          // Split node_modules into vendor chunks
          if (id.includes('node_modules')) {
            // TensorFlow - large ML library (lazy loaded)
            if (id.includes('@tensorflow') || id.includes('tfjs')) {
              return 'vendor-tensorflow';
            }
            // Three.js - 3D graphics (lazy loaded)
            if (id.includes('three')) {
              return 'vendor-three';
            }
            // jsPDF - PDF generation (lazy loaded)
            if (id.includes('jspdf') || id.includes('html2canvas')) {
              return 'vendor-pdf';
            }
            // Framer Motion - only import what's used
            if (id.includes('framer-motion')) {
              return 'vendor-framer';
            }
            // Radix UI components - only used ones
            if (id.includes('@radix-ui/react-dialog') || 
                id.includes('@radix-ui/react-dropdown-menu') ||
                id.includes('@radix-ui/react-popover') ||
                id.includes('@radix-ui/react-toast') ||
                id.includes('@radix-ui/react-tooltip') ||
                id.includes('@radix-ui/react-progress') ||
                id.includes('@radix-ui/react-slot') ||
                id.includes('@radix-ui/react-switch') ||
                id.includes('@radix-ui/react-separator') ||
                id.includes('@radix-ui/react-label') ||
                id.includes('@radix-ui/react-tabs')) {
              return 'vendor-radix';
            }
            // Recharts - charts (lazy loaded)
            if (id.includes('recharts')) {
              return 'vendor-charts';
            }
            // Supabase - auth/database
            if (id.includes('@supabase')) {
              return 'vendor-supabase';
            }
            // React Query
            if (id.includes('@tanstack/react-query')) {
              return 'vendor-query';
            }
            // React core
            if (id.includes('react/') || id.includes('react-dom/') || id.includes('scheduler')) {
              return 'vendor-react';
            }
            // React Router
            if (id.includes('react-router')) {
              return 'vendor-router';
            }
            // Other utilities
            if (id.includes('clsx') || id.includes('tailwind-merge') || id.includes('class-variance-authority')) {
              return 'vendor-utils';
            }
          }
        },
      },
    },
  },
}));