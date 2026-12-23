// ESLint-Regeln für die App (Expo-Standard). Wird vom Workflow "Lint-Prüfung (App)" genutzt.
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([expoConfig, { ignores: ["dist/*", ".expo/*", "scripts/*", "patch-*.mjs"] }]);
