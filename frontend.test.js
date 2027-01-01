import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

test('four frontend handlers populate the expected lists and clear old results', async () => {
    // Tiny mock DOM: tests the JavaScript, not the browser's visual rendering.
    const nodes = {};
    function element() {
        return {
            children: [], textContent: '', value: '', disabled: false,
            replaceChildren() { this.children = []; },
            append(child) { this.children.push(child); },
            add(child) { this.children.push(child); },
            insertRow() {
                const row = { cells: [], insertCell() { const cell = {}; this.cells.push(cell); return cell; } };
                this.children.push(row);
                return row;
            }
        };
    }
    const ids = ['students','studentStatus','courseStatus','finishedStatus','eligibilityStatus',
        'finishedButton','eligibilityButton','courses','finished','eligible','blocked'];
    for (const id of ids) nodes[id] = element();

    const fixtures = {
        '/api/students': {students: [{student_id:'250001',name:'Mona Ali'}], source:'Dify'},
        '/api/courses': {courses: [{course_code:'CS101',course_name:'Programming I',prerequisite:''},
                                  {course_code:'CS102',course_name:'Programming II',prerequisite:'CS101'}]},
        '/api/student?id=250001': {student: {completed_courses:['CS101']}},
        '/api/eligibility?id=250001': {results:[
            {code:'CS102',name:'Programming II',status:'eligible',missing_prerequisites:[]},
            {code:'CS201',name:'Data Structures',status:'not_eligible',missing_prerequisites:['CS102']},
            {code:'CS101',name:'Programming I',status:'already_completed',missing_prerequisites:[]}
        ]}
    };
    const requests = [];
    const context = vm.createContext({
        document: { getElementById: id => nodes[id], createElement: element },
        Option: function(text, value) { this.text = text; this.value = value; },
        fetch: async path => { requests.push(path); return {ok:true,json:async()=>fixtures[path]}; },
        encodeURIComponent, Error
    });
    const html = await readFile(new URL('./public/index.html', import.meta.url), 'utf8');
    const source = html.split('<script>')[1].split('</script>')[0];
    vm.runInContext(source, context);
    await vm.runInContext('getStudents()', context);
    assert.equal(nodes.students.children[0].value, '250001');
    nodes.students.value = '250001';
    vm.runInContext('selectStudent()', context);
    assert.equal(nodes.finishedButton.disabled, false);
    await vm.runInContext('getCourses()', context);
    assert.equal(nodes.courses.children.length, 2);
    await vm.runInContext('getFinished()', context);
    assert.equal(nodes.finished.children[0].textContent, 'CS101 — Programming I');
    await vm.runInContext('checkEligibility()', context);
    assert.equal(nodes.eligible.children.length, 1);
    assert.equal(nodes.eligible.children[0].cells[1].textContent, 'Completed prerequisites: CS101');
    assert.equal(nodes.blocked.children.length, 1);
    assert.equal(nodes.blocked.children[0].cells[1].textContent, 'Missing: CS102');
    assert.deepEqual(requests, Object.keys(fixtures));
    nodes.students.value = '';
    vm.runInContext('selectStudent()', context);
    assert.equal(nodes.finished.children.length, 0);
    assert.equal(nodes.eligible.children.length, 0);
    assert.equal(nodes.blocked.children.length, 0);
    assert.equal(nodes.eligibilityButton.disabled, true);
});
