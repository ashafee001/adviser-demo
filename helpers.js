// Supporting functions. Read server.js first to understand the Dify integration.
import { timingSafeEqual } from 'node:crypto';

// The fallback directory is synthetic; course and eligibility data still use Dify.
export const demoStudents = [
    { student_id: '250001', name: 'Mona Ali' },
    { student_id: '250002', name: 'Omar Hassan' },
    { student_id: '250003', name: 'Sara Ahmed' }
];

// 1. SEND HTTP RESPONSES
export function send(res, status, body, type = 'application/json; charset=utf-8') {
    res.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY'
    });
    if (type.startsWith('application/json')) {
        res.end(JSON.stringify(body));
    } else {
        res.end(body);
    }
}

// 2. KEEP THE EXISTING DASHBOARD PASSWORD PROTECTION
export function authorize(req, res, password) {
    if (!password) {
        send(res, 503, 'Set APP_ACCESS_PASSWORD on the hosting service.',
            'text/plain; charset=utf-8');
        return false;
    }

    const expected = 'Basic ' + Buffer.from('advisor:' + password).toString('base64');
    const received = Buffer.from(req.headers.authorization || '');
    const target = Buffer.from(expected);

    if (received.length === target.length && timingSafeEqual(received, target)) {
        return true;
    }

    res.writeHead(401, {
        'WWW-Authenticate': 'Basic realm="Advisor101"',
        'Cache-Control': 'no-store'
    });
    res.end('Sign in with username advisor and the configured dashboard password.');
    return false;
}

// 3. VALIDATE A SELECTED STUDENT ID
export function validStudentId(res, id, directoryKey) {
    if (!id || !/^[0-9]{1,20}$/.test(id)) {
        send(res, 400, { error: 'Invalid student ID.' });
        return false;
    }
    if (!directoryKey && !demoStudents.some(s => s.student_id === id)) {
        send(res, 404, { error: 'Student is not in the demo directory.' });
        return false;
    }
    return true;
}

// 4. READ DIFY'S OUTPUT VARIABLE result
export async function readDifyResult(response, workflow, keyName) {
    if (!response.ok) {
        throw new Error(workflow + ' failed (Dify HTTP ' + response.status +
            '). Check its publication, Backend Service API, and ' + keyName + '.');
    }

    let body;
    try {
        body = await response.json();
    } catch {
        throw new Error('Dify returned an invalid response.');
    }

    const data = body.data ?? body;
    if (data.status !== 'succeeded') {
        throw new Error('Dify workflow did not succeed. Inspect its logs.');
    }

    let result = data.outputs?.result;

    // Dify can return JSON directly or as a JSON-encoded string.
    if (typeof result === 'string') {
        try {
            result = JSON.parse(result);
        } catch {
            throw new Error('Workflow output result must contain valid JSON.');
        }
    }
    if (result == null) {
        throw new Error('Workflow must expose an output variable named result.');
    }
    if (result.error) {
        throw new Error('Dify workflow reported an error. Verify the input and CSV source.');
    }
    return result;
}

// 5. VALIDATE AND FORMAT EACH BUTTON'S RESPONSE
function validStudent(student) {
    return student && typeof student.student_id === 'string' &&
        typeof student.name === 'string';
}

function validCourse(course) {
    return course && typeof course.course_code === 'string' &&
        typeof course.course_name === 'string' && typeof course.prerequisite === 'string';
}

function validEligibility(course) {
    const statuses = ['already_completed', 'eligible', 'not_eligible'];
    return course && typeof course.code === 'string' && typeof course.name === 'string' &&
        statuses.includes(course.status) &&
        Array.isArray(course.missing_prerequisites) &&
        course.missing_prerequisites.every(p => typeof p === 'string');
}

// Button 1: return only the student ID and name.
export function studentList(students, source) {
    if (!Array.isArray(students) || !students.every(validStudent)) {
        throw new Error('Student directory must return a JSON array of student_id and name.');
    }
    const rows = students.map(s => ({ student_id: s.student_id, name: s.name }));
    return { students: rows, source: source };
}

// Button 2: return courses and prerequisites.
export function courseList(courses) {
    if (!Array.isArray(courses) || !courses.every(validCourse)) {
        throw new Error('get_courses returned an unexpected schema.');
    }
    return { courses: courses };
}

// Button 3: normalize completed_courses to an array of unique course codes.
export function finishedList(student, studentId) {
    if (!validStudent(student) || student.student_id !== studentId) {
        throw new Error('get_student returned an unexpected record.');
    }

    let courses = student.completed_courses;
    if (typeof courses === 'string') courses = courses.split(';');
    if (!Array.isArray(courses) || !courses.every(c => typeof c === 'string')) {
        throw new Error('get_student must return completed_courses as a semicolon-separated string or an array of course codes.');
    }

    const finished = [];
    for (const course of courses) {
        const code = course.trim();
        if (code && !finished.includes(code)) finished.push(code);
    }

    return {
        student: { student_id: student.student_id, name: student.name, completed_courses: finished }
    };
}

// Button 4: preserve the workflow eligibility verdicts and requested student ID.
export function eligibilityList(report, studentId) {
    if (report?.student_id !== studentId ||
        !Array.isArray(report.results) || !report.results.every(validEligibility)) {
        throw new Error('check_eligibility returned an unexpected schema.');
    }
    return { student_id: studentId, results: report.results };
}
