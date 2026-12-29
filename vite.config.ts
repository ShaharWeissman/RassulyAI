import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, ".", "VERCEL_");
  const preview = env.VERCEL_ENV === "preview" || env.VERCEL_GIT_COMMIT_REF === "development";
  return {
    plugins: [react(), tailwindcss()],
    define: {
      "import.meta.env.VITE_ISOLATED_PREVIEW": JSON.stringify(preview),
      ...(preview ? {
        "import.meta.env.VITE_SUPABASE_URL": '""',
        "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": '""',
      } : {}),
    },
  };
});
