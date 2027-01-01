# Advisor101 — Simplified Render replacement

This is the simplified four-button, seven-list dashboard for the existing
Advisor101 V2 Render deployment. The backend and package.json are byte-for-byte
copies of the original V2 package. The only application change is the simpler
public/index.html, which contains HTML, CSS and JavaScript in one file.

## Easiest update: replace one file in the existing GitHub repository

1. Extract the ZIP.
2. Open your existing Advisor101 GitHub repository (the one linked to Render).
3. Open the public folder.
4. Replace public/index.html with the supplied public/index.html. Use Add file >
   Upload files while inside public, or edit the existing index.html and paste
   the new file's complete contents. Commit to the branch Render already uses.
5. Render will automatically redeploy if automatic deployment is enabled.
   Otherwise select Manual Deploy > Deploy latest commit in the EXISTING service.
6. Open your existing Render website URL. If necessary refresh the page.
7. Sign in with username advisor and the same APP_ACCESS_PASSWORD you configured.
8. Click Get students, select one, load the catalogue, then test buttons 3 and 4.

Do not create a new Render service, change its environment variables, regenerate
API keys, or change Dify workflows. Do not upload the ZIP itself or accidentally
create a nested project folder. You may also replace all files in the repository
with the contents of the ZIP: the backend, configuration and tests are included.
There is no .env file or actual API key in this archive.

## What is unchanged?

- Existing Dify workflows: get_courses, get_student, check_eligibility and
  optionally get_students.
- Existing Render variables: APP_ACCESS_PASSWORD, DIFY_COURSES_KEY,
  DIFY_STUDENT_KEY, DIFY_ELIGIBILITY_KEY and optional DIFY_STUDENTS_KEY.
- Existing Render build and start commands: npm install and npm start.
- Existing server.js (including password authentication, dynamic port and
  /health endpoint) and package.json.
- Three synthetic students are used for List 1 if DIFY_STUDENTS_KEY is not set.
  Finished courses, course catalogue and eligibility are fetched from Dify.
- Dify response contracts and local API paths are unchanged.

## Read public/index.html in this order

PART 1: CSS — visual appearance.
PART 2: HTML — four buttons and seven lists.
PART 3: JavaScript — one named function per button.

| Button | JavaScript | HTTP request to backend | Dify workflow | Output |
|---|---|---|---|---|
| 1 | getStudents() | GET /api/students | get_students (optional) | List 1 |
| 2 | getCourses() | GET /api/courses | get_courses | List 2 |
| 3 | getFinished() | GET /api/student?id=250001 | get_student | List 3 |
| 4 | checkEligibility() | GET /api/eligibility?id=250001 | check_eligibility | Lists 4–7 |

Each JavaScript function calls the same request() helper. The backend runs
the appropriate published Dify workflow, sends the returned JSON to the browser,
and the JavaScript fills a list or table. When a student changes, the previous
results are cleared. Course eligibility is determined by Dify, not the browser.
The dashboard calls the individual workflows/tools directly, as in V2.

## Test

Run npm test to run the original backend tests and a simulated frontend test.
Live Render, real browser and Dify integration must still be tested in your account.
This is a shared-password classroom application intended only for synthetic data.
