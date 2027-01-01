import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Supporting functions are separated from the main Dify logic.
import {
    demoStudents, send, authorize, validStudentId,
    studentList, courseList, finishedList, eligibilityList, readDifyResult
} from './helpers.js';

export function createServer(env = process.env, fetcher = fetch) {

    // ========================================================
    // 1. CALL A DIFY WORKFLOW
    // ========================================================
    async function callDify(workflow, keyName, inputs) {
        const apiKey = env[keyName];
        if (!apiKey) throw new Error('Configure ' + keyName + ' on the hosting server.');

        let response;
        try {
            response = await fetcher('https://api.dify.ai/v1/workflows/run', {
                method: 'POST',
                headers: {
                    Authorization: 'Bearer ' + apiKey,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    inputs: inputs,
                    response_mode: 'blocking',
                    user: 'advisor101-workshop-dashboard'
                }),
                signal: AbortSignal.timeout(70000)
            });
        } catch {
            throw new Error('Dify could not be reached. Try again.');
        }

        // Extract the workflow's result from the Dify JSON response.
        return await readDifyResult(response, workflow, keyName);
    }

    // ========================================================
    // 2. RECEIVE REQUESTS FROM THE WEB PAGE
    // ========================================================
    return http.createServer(async (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const path = url.pathname;

        if (path === '/health') return send(res, 200, { ok: true });
        if (!authorize(req, res, env.APP_ACCESS_PASSWORD)) return;
        if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

        try {
            // HOME PAGE
            if (path === '/') {
                const html = await readFile(new URL('./public/index.html', import.meta.url));
                return send(res, 200, html, 'text/html; charset=utf-8');
            }

            // BUTTON 1: Get students
            if (path === '/api/students') {
                let students = demoStudents;
                let source = 'Bundled synthetic student directory';
                if (env.DIFY_STUDENTS_KEY) {
                    students = await callDify('get_students', 'DIFY_STUDENTS_KEY', {});
                    source = 'Dify';
                }
                return send(res, 200, studentList(students, source));
            }

            // BUTTON 2: Get all courses
            if (path === '/api/courses') {
                const courses = await callDify('get_courses', 'DIFY_COURSES_KEY', {});
                return send(res, 200, courseList(courses));
            }

            // Buttons 3 and 4 need the selected student ID.
            const studentId = url.searchParams.get('id');
            const inputs = { student_id: studentId };

            // BUTTON 3: Get finished courses
            if (path === '/api/student') {
                if (!validStudentId(res, studentId, env.DIFY_STUDENTS_KEY)) return;
                const student = await callDify('get_student', 'DIFY_STUDENT_KEY', inputs);
                return send(res, 200, finishedList(student, studentId));
            }

            // BUTTON 4: Check eligibility
            if (path === '/api/eligibility') {
                if (!validStudentId(res, studentId, env.DIFY_STUDENTS_KEY)) return;
                const report = await callDify('check_eligibility', 'DIFY_ELIGIBILITY_KEY', inputs);
                return send(res, 200, eligibilityList(report, studentId));
            }

            return send(res, 404, { error: 'Not found' });
        } catch (error) {
            return send(res, 502, { error: error.message || 'Could not load data.' });
        }
    });
}

// ========================================================
// 3. START THE SERVER ON RENDER
// ========================================================
// The condition prevents starting a second server when running tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const port = Number(process.env.PORT) || 3000;
    createServer().listen(port, '0.0.0.0', () => {
        console.log('Advisor101 server ready');
    });
}
