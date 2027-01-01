import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from './server.js';

test('optional Dify directory, object outputs, ID validation and health check', async () => {
    const calls = [];
    const env = {
        APP_ACCESS_PASSWORD: 'test',
        DIFY_STUDENTS_KEY: 'directory',
        DIFY_STUDENT_KEY: 'student',
        DIFY_ELIGIBILITY_KEY: 'eligibility'
    };
    const server = createServer(env, async (url, options) => {
        assert.equal(url, 'https://api.dify.ai/v1/workflows/run');
        const key = options.headers.Authorization;
        calls.push([key, JSON.parse(options.body).inputs]);
        let result;
        if (key === 'Bearer directory') {
            result = [{ student_id: '250001', name: 'Mona Ali', extra: 'ignored' }];
        } else if (key === 'Bearer student') {
            result = { student_id: '250001', name: 'Mona Ali', completed_courses: [' CS101 ', 'CS101', 'MATH101'] };
        } else {
            // A response for another student must be rejected.
            result = { student_id: '250002', results: [] };
        }
        return Response.json({ data: { status: 'succeeded', outputs: { result } } });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const headers = { Authorization: 'Basic ' + Buffer.from('advisor:test').toString('base64') };
    try {
        assert.deepEqual(await (await fetch(base + '/health')).json(), { ok: true });
        assert.equal((await fetch(base + '/api/students')).status, 401);
        assert.deepEqual(await (await fetch(base + '/api/students', { headers })).json(),
            { students: [{ student_id: '250001', name: 'Mona Ali' }], source: 'Dify' });
        assert.deepEqual((await (await fetch(base + '/api/student?id=250001', { headers })).json()).student.completed_courses,
            ['CS101', 'MATH101']);
        assert.equal((await fetch(base + '/api/eligibility?id=bad', { headers })).status, 400);
        assert.equal((await fetch(base + '/api/eligibility?id=250001', { headers })).status, 502);
        assert.deepEqual(calls, [
            ['Bearer directory', {}],
            ['Bearer student', { student_id: '250001' }],
            ['Bearer eligibility', { student_id: '250001' }]
        ]);
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
});
