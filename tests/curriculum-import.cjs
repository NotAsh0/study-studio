const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../curriculum-import.js'), 'utf8'), context);
const text = `CURRICULUM
SEMESTER - I
SEMESTER - II
Course Title
1   Example Physics   MC   4   3   0   2   4
2   Practical Studies   MC   4   0   0   4   2
Total 8 3 0 6 6
Course Title
1   Another Subject   MC   3   3   0   0   3
Total 3 3 0 0 3
SYLLABUS
SEMESTER - I
Course
Code
Category EXAMPLE
PHYSICS
L T P C
UNIT 1 MOTION (9 HOURS)
Velocity - Acceleration
TEXTBOOKS
Course
Code
Category PRACTICAL STUDIES
L T P C
Tentative List of Experiments:
1. Measure velocity
COURSE OUTCOMES`;
const result = context.parseCurriculum(text);
assert.equal(result.length, 2);
assert.equal(result[0].courses.length, 2);
assert.equal(result[1].courses.length, 1);
assert.equal(result[0].courses[0].credits, 4);
assert.equal(result[0].courses[0].units[0].topics.length, 2);
assert.equal(result[0].courses[1].units[0].name, 'Practical experiments');
assert.equal(result[0].courses[1].units[0].topics[0], 'Measure velocity');
assert.equal(result[1].courses[0].units.length, 0);
const generic = context.parseCurriculum('Semester 1\nCS101 Introduction to Computing\nUnit 1 Basics\nAlgorithms - Data');
assert.equal(generic[0].courses[0].code, 'CS101');
assert.equal(generic[0].courses[0].units[0].topics.length, 2);
const parse = text => JSON.parse(JSON.stringify(context.parseCurriculum(text)));

const tables = parse([
  'Term | Credit hours | Course name | Subject Code',
  '--- | --- | --- | ---',
  'II | 2.5 | Digital Systems | EC-201',
  '2 | 3 | Circuit Design | EC202',
  'III | 4 | Field Theory | EE301',
  'Total | 9.5 | |',
  'III Semester',
  'EE301 — Field Theory',
  'Unit–I: Electrostatics',
  'Electric flux; Potential',
  'References',
  'Textbook EC401'
].join('\n'));
assert.deepEqual(tables, [
  {name:'Semester 2',courses:[
    {name:'Digital Systems',code:'EC-201',credits:2.5,units:[]},
    {name:'Circuit Design',code:'EC202',credits:3,units:[]}
  ]},
  {name:'Semester 3',courses:[
    {name:'Field Theory',code:'EE301',credits:4,units:[
      {name:'Unit I Electrostatics',topics:['Electric flux','Potential']}
    ]}
  ]}
]);

const single = parse('2nd Semester\rCourse Title: Sensor Lab\rCredits: 1.5\rModule I — Calibration\r• Repeatability');
assert.deepEqual(single, [{name:'Semester 2',courses:[
  {name:'Sensor Lab',code:'S2-01',credits:1.5,units:[
    {name:'Unit I Calibration',topics:['Repeatability']}
  ]}
]}]);

const detailedTable = parse([
  'Subject Name\tEngineering Mechanics',
  'Course Code\tME201',
  'Credits\t3',
  'Unit\tTitle\tTopics',
  '1\tStatics\tFree-body diagrams; Equilibrium',
  'II\tDynamics\tNewtonian mechanics'
].join('\n'));
assert.deepEqual(detailedTable[0].courses, [
  {name:'Engineering Mechanics',code:'ME201',credits:3,units:[
    {name:'Unit 1 Statics',topics:['Free-body diagrams','Equilibrium']},
    {name:'Unit II Dynamics',topics:['Newtonian mechanics']}
  ]}
]);

const mixed = parse('Semester I\nCourse Title\n1 Example Physics MC 4 3 0 2 4\nTotal 4 3 0 2 4\nSemester II\nCS-202: Data Structures');
assert.deepEqual(mixed.map(semester => semester.courses.map(course => course.name)), [
  ['Example Physics'], ['Data Structures']
]);
assert.deepEqual(parse('Curriculum\nDepartment of Engineering\nCourse objectives:\nGeneral learning outcomes.'), []);
assert.deepEqual(parse('Semester I\nCourse Title\n1 Mechanics MC 4 3 0 2 4\nTotal\nSyllabus\nSemester I\nCourse\tContact\nUnit 1 Mechanics').map(s=>s.courses.map(c=>c.name)), [['Mechanics']]);

const item = (str, x, y, width) => ({str, transform:[10,0,0,10,x,y],height:10,width,hasEOL:true});
const lines = context.pdfCurriculumLines([
  item('2.5',380,670,14), item('EC201',60,670,36), item('Analog Circuits',240,670,83),
  item('Subject name',240,700,72), item('Credits',380,700,32), item('Course code',60,700,68),
  item('Semester II',230,740,61)
]);
assert.deepEqual(Array.from(lines), ['Semester II','Course code\tSubject name\tCredits','EC201\tAnalog Circuits\t2.5']);
assert.equal(parse(lines.join('\n'))[0].courses[0].credits,2.5);
const standalone = parse([
  'Course Code: PH1001T — Engineering Physics',
  'L\tT\tP\tC',
  '3\t0\t0\t3',
  'OBJECTIVES:',
  'Understand physical phenomena',
  'ACOUSTICS:\t4',
  'Sound and noise',
  'OPTICS\t9',
  'Refraction',
  'Total hours 13',
  'TEXTBOOKS',
  'FIRST EDITION\t12'
].join('\n'));
assert.deepEqual(standalone[0].courses, [
  {name:'Engineering Physics',code:'PH1001T',credits:3,units:[
    {name:'ACOUSTICS',topics:['Sound and noise']},
    {name:'OPTICS',topics:['Refraction']}
  ]}
]);
const missingValues = parse('Subject\tCode\tCredits\nDesign Studio\t—\tN/A\nLab\tLAB101\t');
assert.deepEqual(missingValues[0].courses, [
  {name:'Design Studio',code:'S1-01',credits:0,units:[]},
  {name:'Lab',code:'LAB101',credits:0,units:[]}
]);
console.log('Curriculum importer checks passed.');
