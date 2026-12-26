# Building KOW as a Windows `.exe` (Rust + Tauri v2)

## 1. One-time GitHub Setting
In your GitHub repo:
**Settings → Actions → General → Workflow permissions** → select **Read and write permissions** → **Save**.

## 2. Create a Release with a Version Tag
1. Go to the **Actions** tab → click **Build & Release Windows EXE**.
2. Click **Run workflow**.
3. Enter your new version tag (e.g. `v0.1.0`, `v0.2.0`) and optional release notes.
4. Click **Run workflow**.

When finished, GitHub automatically creates the tag and publishes a **Release** containing:
- `KOW-<version>-portable.exe` (standalone portable executable)
- NSIS Windows installer `.exe`

*(You can also trigger a release by pushing a tag directly: `git tag v0.1.0 && git push --tags`.)*

## 3. App Icon (Optional)
Copy your `KOW-Clean.ico` to `src-tauri/icons/icon.ico`.
If omitted, the workflow generates it automatically from `public/assets/aistudio/KOW-Clean-Icon_a26c2a9e.png`.

## 4. Global Shortcut & Direct Auto-Paste
- Press **`Ctrl + Shift + Space`** anywhere in Windows to open KOW and start listening.
- Press **`Ctrl + Shift + Space`** again (or click **Finish**).
- KOW organizes your speech, returns focus to your previous app, pastes directly at your cursor (works on Bengali keyboard layouts too), and restores your previous clipboard.

## 5. Connect Your Own AI
Set any of these as Windows **User Environment Variables**:
- `GEMINI_API_KEY`
- `XAI_API_KEY` (Grok)
- `OPENAI_API_KEY`
- `GROQ_API_KEY`
- `CUSTOM_AI_BASE_URL`, `CUSTOM_AI_API_KEY`, `CUSTOM_AI_MODEL` (Ollama / OpenRouter / DeepSeek / LM Studio)
