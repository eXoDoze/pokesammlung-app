// Sagt TypeScript, dass CSS-Dateien importiert werden dürfen (z. B. "@/global.css").
// Die automatisch erzeugte expo-env.d.ts liegt nicht im Repo, deshalb fehlte das beim Prüflauf auf GitHub.
declare module "*.css";
