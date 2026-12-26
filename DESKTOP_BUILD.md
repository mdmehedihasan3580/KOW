# Building KOW as a Windows `.exe` (Rust + Tauri v2)

## 1. Add your icon
Copy your `KOW-Clean.ico` file to:
```
src-tauri/icons/icon.ico
```
*(If omitted, the GitHub Actions workflow automatically generates it from your uploaded `KOW-Clean-Icon` PNG.)*

## 2. Push to GitHub & Build `.exe`
1. Push this repository to GitHub.
2. Open the **Actions** tab → select **Build & Release Windows EXE** → click **Run workflow** (or push a tag like `v0.1.0` to auto-publish a GitHub Release).
3. Download the compiled **`kow.exe`** or NSIS installer from the workflow artifacts or **Releases** page.

## 3. Global Shortcut & Direct Auto-Paste
- Press **`Ctrl + Shift + Space`** anywhere in Windows (Chrome, WhatsApp, Word, VS Code, etc.) to open KOW and start recording.
- Press **`Ctrl + Shift + Space`** again (or click **Finish**).
- KOW cleans and organizes your speech, hides itself so focus returns to your previous app, pastes directly at your cursor (`Ctrl + V`, layout-independent even on Bengali keyboards), and restores your previous clipboard.

## 4. Connect Your Own AI
Set any of these as Windows **User Environment Variables** before launching `kow.exe`:
- `GEMINI_API_KEY` (fastest — single-step audio + organize)
- `XAI_API_KEY` (Grok)
- `OPENAI_API_KEY`
- `GROQ_API_KEY`
- `CUSTOM_AI_BASE_URL`, `CUSTOM_AI_API_KEY`, `CUSTOM_AI_MODEL` (Ollama / OpenRouter / DeepSeek / LM Studio)
