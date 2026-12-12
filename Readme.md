# FitCheck

**Know your fit before you apply.**

FitCheck is a Chrome extension prototype for reviewing job postings in context. This first draft detects likely individual job pages, extracts visible job details locally, and displays them in Chrome’s native side panel.

## First draft

- Confidence-based job detail detection using page structure, URL, job sections, qualifications and application controls.
- A small floating action appears when a page looks like an individual job posting.
- The extension toolbar popup provides a manual way to open FitCheck on any regular web page.
- The side panel shows the title, available company/location/type details, structured experience/education/pay and role sections, evidence and extracted text.
- The panel refreshes when the page changes and can be resized using Chrome’s panel controls.
- Close the panel with its close button or Escape (when focus is outside an editable field).
- A resume tab accepts text-based PDF files up to 10 MB and 30 pages.
- PDF text extraction and starter profile clues (skills, education, experience and projects) are generated locally.
- The original PDF is kept in IndexedDB and the extracted candidate profile is kept in `chrome.storage.local`.
- Page and resume data stay in the browser unless the user explicitly starts the optional AI review. That review sends selected job text and extracted resume evidence snippets to a local Ollama service; it never sends the original PDF.
- For a detected individual posting, FitCheck compares recognized job skills, explicit experience duration and degree terms with resume text. Optional AI review adds a weighted 0–100 fit estimate (technical skills 35%, experience 30%, responsibilities 20%, education 10%, preferred skills 5%), evidence-backed matches, gaps, suggestions and a recommendation. Possible mandatory eligibility conflicts are surfaced separately for the candidate to verify. The estimate is decision support, not a hiring prediction.
- The evidence estimate separates text matches, terms not found in the resume and eligibility conditions that need manual review.
- Job text is normalized into a structured profile with skills, qualifications, responsibilities, benefits, experience, education, salary and other requirements before optional AI review.
- Resume suggestions only mention job skills absent from the parsed text and ask the candidate to verify before adding them.
- Job details can be saved locally as a shortlist; saved items contain metadata and a link, not page text or resume data.

The evidence estimate is not an ATS score or a prediction of hiring success. It only covers conditions FitCheck can identify in text and does not prove a candidate lacks something when it is absent from a resume. Optional AI recommendations are decision support and may make mistakes; verify their output. Job analysis works without Ollama. Resume clues and job-page detection are heuristics, so they must be checked before use. Scanned image-only PDFs are not supported yet.

## Development

Requirements: Node.js and npm on Windows, plus Chrome 141 or newer.

```powershell
cd D:\clg\FitCheck
npm install
npm run dev --workspace extension
```

Open `apps\extension\build\chrome-mv3-dev` in `chrome://extensions` with Developer mode enabled, then visit a job posting. To create a production build:

```powershell
npm run build:extension
```

Load the generated `apps\extension\build\chrome-mv3-prod` folder as an unpacked extension.

The Job details tab offers **Save job** on detected job detail pages. Open **Saved** to revisit or remove saved items. They are kept in `chrome.storage.local` on this browser profile.

### Optional local AI review

The standalone Ollama binary is installed under `%LOCALAPPDATA%\Programs\Ollama`, which may not be on PowerShell's `PATH`. In one PowerShell window, start the local server and leave it running:

```powershell
$ollama = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
& $ollama --version
& $ollama serve
```

In a second PowerShell window, pull the model if needed, then start the API from the repository root:

```powershell
cd D:\clg\FitCheck
$ollama = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
& $ollama pull qwen2.5:1.5b
$env:OLLAMA_MODEL = "qwen2.5:1.5b"
npm run api
```

The extension shows the review button when that model is available. The faster default is `qwen2.5:1.5b` (986 MB); use `OLLAMA_MODEL=qwen2.5:3b` if you prefer the previous, larger model. The API binds only to `127.0.0.1:4174`, rejects explicit non-extension origins, and makes no external AI calls. Chrome extension requests may omit the `Origin` header, so those are accepted by the loopback API. The weighted score combines local evidence coverage for skills and education with the model's experience and responsibility scores. Recommendations follow the combined score except when a cited education conflict meets a mandatory condition. `OLLAMA_MODEL` can select another installed model. `OLLAMA_URL` can select a different loopback port; remote hosts are rejected so the data-flow label remains accurate. Its provider adapter uses a common structured input/output contract so another adapter can be added without changing the extension review UI. To change the API port, set `FITCHECK_API_PORT` and update the extension API URL in `apps\extension\src\services\ai.ts` to match.

## Privacy and permissions

The content script runs on web pages to detect and read job listings. Local evidence matching stays on device. The optional AI review sends job text and selected resume evidence snippets to Ollama on the same computer only after the user clicks Review evidence; the original PDF and full extracted resume are not sent. The extension requests access to HTTP and HTTPS pages because job postings are hosted across many unrelated sites. Browser-internal pages and some protected pages do not allow content scripts.

## Technology

- Plasmo 0.90.5
- Chrome Extension Manifest V3
- React 18 and TypeScript
- Chrome Side Panel API
