# Advisor101 — Modular Render replacement

This package retains the four-button, seven-list web interface and the existing
Dify workflow inputs, outputs, keys, URLs and Render settings. The Node.js
backend has been reorganized into two files:

- **server.js** (112 lines): receive browser requests, invoke Dify, return results.
- **helpers.js**: password authentication, JSON response handling, data validation,
  sample directory and formatting. Read this file only when you need the details.
- **public/index.html**: the previously delivered simplified frontend (242 lines).
- **package.json**: unchanged; npm start runs node server.js.
- Test scripts check the API behavior and button handlers with simulated data.

## 1. Update your existing GitHub repository

1. Extract the ZIP.
2. Open the repository already linked to your Render service.
3. At its root, replace server.js and add helpers.js **in the same commit**.
4. If the repository still uses the old web interface, also replace
   public/index.html with the file inside this package's public folder.
   If you already deployed the simplified frontend, you can keep it.
5. Commit to the branch Render already deploys. Upload files, not the ZIP itself.
6. Wait for automatic deployment, or use Manual Deploy > Deploy latest commit
   in the **existing** service if automatic deployment is disabled.
7. Open the same Render URL and sign in with username advisor and your existing
   password.

**No change to Dify, Render environment variables, build/start commands, or API
keys is required.** This replacement assumes the existing V2 deployment
already uses the four API routes and Dify response contracts below.

You can also replace the complete repository contents with the extracted files
while preserving their folder structure. Never commit real API keys, a .env
file, or real student data. Only use synthetic records in this shared-password
classroom demonstration.

## 2. Trace the code

Start reading server.js section 2 (the button routes), then section 1 (callDify).

| Button | Browser handler | Render route | Workflow | Existing key |
|---|---|---|---|---|
| 1 | getStudents() | /api/students | get_students (optional) | DIFY_STUDENTS_KEY |
| 2 | getCourses() | /api/courses | get_courses | DIFY_COURSES_KEY |
| 3 | getFinished() | /api/student?id=... | get_student | DIFY_STUDENT_KEY |
| 4 | checkEligibility() | /api/eligibility?id=... | check_eligibility | DIFY_ELIGIBILITY_KEY |

Example: Button 3
- HTML calls getFinished().
- JavaScript reads student_id from the selected option.
- The browser sends GET /api/student?id=250001.
- server.js validates the ID, then calls callDify('get_student', 'DIFY_STUDENT_KEY', inputs).
- callDify reads the private key and sends POST https://api.dify.ai/v1/workflows/run.
- Dify executes the published workflow with inputs: {"student_id":"250001"}.
- helpers.js reads the Dify result and normalizes completed_courses to an array.
- server.js responds to the browser, which renders List 3.

The four buttons call the deterministic workflow tools directly, as in V2.
The natural-language Advisor101 agent remains available separately in Dify.
If DIFY_STUDENTS_KEY is absent, the student directory falls back to the same
three synthetic students. All course and eligibility results still come from
Dify.

## 3. Unchanged Render settings

Build command: npm install
Start command: npm start
Health endpoint: /health
Environment variable names: APP_ACCESS_PASSWORD, DIFY_COURSES_KEY,
DIFY_STUDENT_KEY, DIFY_ELIGIBILITY_KEY and optional DIFY_STUDENTS_KEY.

.env.example is a template only. Keep your actual keys in Render.

## 4. Tests

Run npm test using Node.js 20 or newer to run the regression tests. No npm
dependencies are required. The tests use simulated API data, not your live
Dify account. After redeployment, verify the Dify workflows with real test
requests in the existing service.
