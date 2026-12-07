// Imports are parsed locally; the editable preview is the only source used when saving.
const importSemesterLabel = '(?:semester|sem\\.?|term)';
const importNumber = '(\\d{1,2}|[IVXL]{1,7})';
const importSemesterHeading = new RegExp('^(?:' + importSemesterLabel + '\\s*[-.:]?\\s*' + importNumber +
 '|' + importNumber + '(?:st|nd|rd|th)?\\s+' + importSemesterLabel + ')(?:\\s*[-:]\\s*[^\\d].*)?$', 'i');
const importUnitHeading = new RegExp('^(?:unit|module)\\s*[-.:–—−]?\\s*' + importNumber + '\\b\\s*[-.:–—−]?\\s*(.*)$', 'i');
const importCodePattern = '(?:\\d{2}[A-Z]{2,6}[- ]?\\d{2,5}[A-Z]?|[A-Z]{2,8}[- ]?\\d{2,5}[A-Z]?)';
const importCodeFirst = new RegExp('^(' + importCodePattern + ')(?:\\s*[:–—-]\\s*|\\s+)(.+)$', 'i');
const importCodeLast = new RegExp('^(.+?)(?:\\s+\\((' + importCodePattern + ')\\)|\\s+[-:–—]\\s+(' + importCodePattern + ')|\\s+(' + importCodePattern + '))$', 'i');
const importCodeOnly = new RegExp('^' + importCodePattern + '$', 'i');
const importTitleLabel = /^(?:(?:course|subject|paper|module)\s+(?:title|name)|(?:course|subject|paper))\s*(?:[:–—]| - )\s*(.*)$/i;
const importCodeLabel = /^(?:course|subject|paper)\s+(?:code|id|no\.?)\s*(?:[:–—]| - )?\s*(.*)$/i;
const importCreditLabel = /^(?:credit(?:s| hours| points)?|cr\.?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*$/i;
const importStop = /^(?:(?:course\s+)?(?:objectives?|outcomes?|description)|text\s*books?|reference\s*books?|references|learning\s+(?:outcomes?|objectives?)|assessment|total\s+(?:hours|periods)|prerequisites?)\b/i;
const importExperiments = /^(?:(?:tentative\s+)?list of|suggested) experiments\s*:?\s*$/i;
const importFooter = /^(?:Shiv Nadar University Chennai\s*[–-]|page\s+\d+\b|\d+\s*(?:(?:hours?|hrs?)(?:\s+of\s+\w+)?|\/\s*\d+)?$)/i;
const cleanImportText = value => value.normalize('NFKC').replace(/[\u200b\ufeff\u00ad]/g, '').replace(/\s+/g, ' ').trim();
const importNameKey = value => cleanImportText(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const importCodeKey = value => value.replace(/[\s-]/g, '').toUpperCase();
const cleanImportName = value => value.replace(/^\s*[-:–—]+\s*|\s+[-:–—]+\s*$|\s*\*+\s*$/g, '').trim();
const importCredit = value => /^\d+(?:\.\d+)?\s*\*?$/.test(value) && Number.isFinite(parseFloat(value)) ? parseFloat(value) : null;
const stripImportHours = value => value.replace(/\(\s*\d+(?:\.\d+)?\s*(?:hours?|hrs?|periods?)\s*\)/gi, '').trim();

function importSemesterNumber(value) {
 if (/^\d{1,2}$/.test(value)) return Number(value) || null;
 const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
 const number = roman.indexOf(value.toUpperCase()) + 1;
 return number || null;
}

function importSemesterFromLine(line) {
 const heading = line.replace(/[–—−]/g, '-').replace(/^#{1,6}\s+/, '').replace(/:\s*$/, '').match(importSemesterHeading);
 return heading ? importSemesterNumber(heading[1] || heading[2]) : null;
}

function importCells(raw) {
 if (raw.includes('\t')) return raw.split('\t').map(cleanImportText);
 if (raw.includes('|')) {
  const cells = raw.trim().replace(/^\||\|$/g, '').split('|').map(cleanImportText);
  if (cells.length > 1) return cells;
 }
 return raw.trim().split(/ {2,}/).map(cleanImportText);
}

function importTopics(value) {
 return stripImportHours(value).split(/\s+[–—-]\s+|;|[•●▪]/).map(topic =>
  topic.replace(/^\s*(?:[-*]\s+|\d+[.)]\s*)/, '').trim()).filter(topic => topic.length > 1);
}

// Some overviews print several semester labels before their code-less tables.
function parseOverviewCurriculum(text) {
 const semesters = new Map(), pending = [];
 let semester, table, detailed = false, inHeading = false, recent = [], course, unit;
 for (const raw of text.split(/\r\n?|\n/)) {
  const line = cleanImportText(raw);
  if (!line) continue;
  if (/^syllabus$/i.test(line)) {
   detailed = true;
   pending.length = 0;
   table = null;
   continue;
  }
  if (!detailed && /^course summary\b/i.test(line)) {
   table = null;
   pending.length = 0;
   continue;
  }
  const number = importSemesterFromLine(line);
  if (number) {
   if (!semesters.has(number)) semesters.set(number, []);
   semester = semesters.get(number);
   course = unit = null;
   recent = [];
   inHeading = false;
   if (!detailed && !pending.includes(semester)) pending.push(semester);
   continue;
  }
  if (!detailed) {
   const cells = importCells(raw).map(importNameKey);
   if (pending.length && (cells.includes('course title') && cells.includes('course category') ||
    /^course title$/i.test(line))) {
    table = pending.shift();
    continue;
   }
   if (/^total\b/i.test(line)) table = null;
   if (!table) continue;
   const row = line.match(/^\d+\s+(.+?)\s+[A-Z]{2,5}\s+(?:\d+(?:\.\d+)?\s+){4}(\d+(?:\.\d+)?)\s*\*?$/);
   if (!row) continue;
   const name = cleanImportName(row[1]);
   if (!table.some(candidate => importNameKey(candidate.name) === importNameKey(name))) {
    table.push({ name, code: '', credits: Number(row[2]), units: [] });
   }
   continue;
  }
  if (!semester?.length || importFooter.test(line)) continue;
  const cells = importCells(raw);
  if (/^course code\b/i.test(line) || /^code$/i.test(line) && /^course$/i.test(recent.at(-1) || '')) {
   course = unit = null;
   inHeading = true;
   recent = [];
  }
  if (/^L\s+T\s+P\s+C\b/i.test(line)) inHeading = false;
  recent.push(line);
  if (recent.length > 4) recent.shift();
  const header = ' ' + importNameKey(recent.join(' ')) + ' ';
  const match = (inHeading && [...semester].sort((a,b) => b.name.length - a.name.length).find(candidate =>
   header.includes(' ' + importNameKey(candidate.name) + ' '))) ||
   semester.find(candidate => importNameKey(candidate.name) === importNameKey(line));
  if (match && match !== course) {
   course = match;
   unit = null;
  }
  if (!course) continue;
  const codeCell = cells.find(value => importCodeOnly.test(value) && value === value.toUpperCase());
  if (inHeading && codeCell) course.code = codeCell;
  const heading = line.match(importUnitHeading);
  if (heading || importExperiments.test(line)) {
   const name = heading ? ('Unit ' + heading[1] + ' ' + stripImportHours(heading[2])).trim() : 'Practical experiments';
   unit = { name, topics: [] };
   course.units.push(unit);
   inHeading = false;
   continue;
  }
  if (importStop.test(line)) unit = null;
  if (unit) unit.topics.push(...importTopics(line));
 }
 return semesters;
}

function parseCurriculum(text, overviewText = text) {
 const semesters = parseOverviewCurriculum(overviewText);
 const detailedCourses = new Set([...semesters.values()].flat().filter(course => course.units.length));
 const knownOverviewTerms = new Set([...semesters].filter(([, courses]) => courses.length).map(([term]) => term));
 const rows = text.split(/\r\n?|\n/).map(raw => ({ line: cleanImportText(raw), cells: importCells(raw) })).filter(row => row.line);
 let number = 1, course = null, unit = null, table = null, allowTable = true, allowInference = true;
 let pendingCode = '', inferredTitle = '', allowTimedUnits = true;
 const titleColumn = /^(?:(?:course|subject|paper|module)\s+)?(?:title|name)$|^(?:subject|course|paper|module)$/i;
 const codeColumn = /^(?:(?:course|subject|paper|module)\s+)?(?:code|id)$|^(?:course|subject|paper)\s+(?:no|number)$/i;
 const creditsColumn = /^(?:c|cr|credit|credits|credit hours|credit points|ects)$/i;
 const semesterColumn = /^(?:semester|sem|term)$/i;
 const unitColumn = /^(?:unit|module)(?:\s+(?:no|number))?$/i;
 const topicsColumn = /^(?:topics?|contents?|syllabus|description)$/i;
 const tableEnds = /^(?:sub\s*total|grand\s*total|total|notes?)\b/i;
 const skipSection = /^(?:course summary|minor streams?|elective (?:basket|options?))\b/i;
 const usableTitle = value => value.length <= 180 && /\p{L}/u.test(value) &&
  !importStop.test(value) && !tableEnds.test(value) && !importUnitHeading.test(value) &&
  !/^(?:syllabus|curriculum|course code|course title|course name|category|credits?|contact (?:hours|periods)|L T P C)$/i.test(value);
 const readCode = value => /^[\p{L}\p{N}][\p{L}\p{N} ./_-]{0,23}$/u.test(value) && /\p{N}/u.test(value)
  ? value.replace(/\s+/g, '').toUpperCase() : '';

 function selectCourse(name, code = '', credits = null) {
  name = cleanImportName(name);
  allowTimedUnits = true;
  if (!semesters.has(number)) semesters.set(number, []);
  const courses = semesters.get(number);
  const key = importCodeKey(code);
  const selected = (key && courses.find(candidate => importCodeKey(candidate.code) === key)) ||
   courses.find(candidate => (!code || !candidate.code) && importNameKey(candidate.name) === importNameKey(name));
  if (!selected) {
   const added = { name: name || code, code, credits, units: [] };
   courses.push(added);
   return added;
  }
  if (name && (!selected.name || selected.name === selected.code)) selected.name = name;
  if (code && !selected.code) selected.code = code;
  if (credits !== null) selected.credits = credits;
  return selected;
 }

 function startUnit(name) {
  if (!course || detailedCourses.has(course)) return null;
  const key = importNameKey(name);
  const existing = course.units.find(candidate => importNameKey(candidate.name) === key);
  if (existing) return existing;
  const added = { name, topics: [] };
  course.units.push(added);
  return added;
 }

 for (const [index, row] of rows.entries()) {
  const { cells } = row;
  const line = row.line.replace(/^#{1,6}\s+/, '');
  if (!line || importFooter.test(line)) continue;
  const newSemester = importSemesterFromLine(line);
  if (newSemester || /^syllabus$/i.test(line) || skipSection.test(line)) {
   if (newSemester) number = newSemester;
   allowTable = !skipSection.test(line);
   allowInference = allowTable && !knownOverviewTerms.has(number);
   course = unit = table = null;
   pendingCode = inferredTitle = '';
   continue;
  }

  if (cells.length > 1) {
   const labels = cells.map(importNameKey);
   const fields = {
    title: labels.findIndex(value => titleColumn.test(value)),
    code: labels.findIndex(value => codeColumn.test(value)),
    credits: labels.findIndex(value => creditsColumn.test(value)),
    semester: labels.findIndex(value => semesterColumn.test(value)),
    unit: labels.findIndex(value => unitColumn.test(value)),
    topics: labels.findIndex(value => topicsColumn.test(value))
   };
   const courseHeader = allowTable && fields.title >= 0 && (fields.code >= 0 || fields.credits >= 0 || fields.semester >= 0);
   const unitHeader = course && fields.unit >= 0 && (fields.title >= 0 || fields.topics >= 0);
   if (courseHeader || unitHeader) {
    // The overview parser already assigns these tables using the ordered semester labels.
    if (fields.title >= 0 && fields.code < 0 && knownOverviewTerms.has(number) &&
     ['l', 't', 'p', 'c'].every(label => labels.includes(label))) {
     table = null;
     continue;
    }
    table = { ...fields, columns: cells.length };
    continue;
   }
  }
  if (table && !tableEnds.test(line) && !importStop.test(line)) {
   if (cells.every(cell => /^:?-{2,}:?$/.test(cell))) continue;
   if (cells.length === table.columns) {
    if (table.unit >= 0 && course && table.code < 0 && table.credits < 0) {
     const heading = cells[table.unit].match(/^(?:unit|module)?\s*[-–—]?\s*(\d{1,2}|[IVXL]{1,7})$/i);
     if (heading) {
      unit = startUnit(('Unit ' + heading[1] + ' ' + (cells[table.title] || '')).trim());
      if (unit && cells[table.topics]) unit.topics.push(...importTopics(cells[table.topics]));
      continue;
     }
    } else {
     const title = cells[table.title] || '';
     const rawCode = cells[table.code] || '';
     const rawCredits = cells[table.credits] || '';
     const code = readCode(rawCode);
     const credits = importCredit(rawCredits);
     const term = cells[table.semester] || '';
     const semester = term ? importSemesterFromLine(term) || importSemesterNumber(term) : null;
     const unknown = /^(?:[-–—]+|N\/?A)?$/i;
     if (usableTitle(title) && (code || unknown.test(rawCode)) &&
      (credits !== null || unknown.test(rawCredits)) && (!term || semester)) {
      if (semester) number = semester;
      course = selectCourse(title, code, credits);
      unit = null;
      continue;
     }
    }
   }
  }
  table = null;

  const unitHeading = line.match(importUnitHeading);
  if (unitHeading || importExperiments.test(line)) {
   if (!course && allowInference && inferredTitle) course = selectCourse(inferredTitle, pendingCode);
   if (unitHeading) {
    const firstCell = cells[0].match(importUnitHeading);
    const dataCells = firstCell ? cells.slice(1).map(stripImportHours).filter(Boolean) : [];
    const title = stripImportHours(firstCell ? firstCell[2] : unitHeading[2]) || dataCells.shift() || '';
    unit = startUnit(('Unit ' + unitHeading[1] + ' ' + title).trim());
    if (unit && dataCells.length) unit.topics.push(...importTopics(dataCells.join('; ')));
   } else unit = startUnit('Practical experiments');
   pendingCode = inferredTitle = '';
   continue;
  }
  if (importStop.test(line)) {
   unit = null;
   allowInference = false;
   if (!/^(?:(?:course\s+)?(?:objectives?|description)|prerequisites?)\b/i.test(line)) allowTimedUnits = false;
   continue;
  }
  if (!allowTable) continue;
  if (course && /^L T P C$/i.test(line)) {
   const values = (rows[index + 1]?.line || '').split(' ').map(importCredit);
   if (values.length === 4 && values.every(value => value !== null)) course.credits = values[3];
   continue;
  }
  if (course && allowTimedUnits) {
   const timed = line.match(/^(.+?)\s+\(\s*\d+(?:\.\d+)?\s*(?:hours?|hrs?|periods?)\s*\)$/i);
   const aligned = cells.length > 1 && /^\d{1,2}(?:\.\d+)?$/.test(cells.at(-1)) ? cells.slice(0, -1).join(' ') : '';
   const name = cleanImportName(timed?.[1] || aligned.replace(/:$/, ''));
   if (usableTitle(name) && name.split(' ').length <= 10 && (timed || name === name.toUpperCase())) {
    unit = startUnit(name);
    continue;
   }
  }
  const labeled = cells.length === 2 ? cells.join(': ') : line;
  const titleLabel = line.match(importTitleLabel) || (/^(?:course|subject|paper|module)\s+(?:title|name)$/i.test(cells[0]) ? labeled.match(importTitleLabel) : null);
  const codeLabel = labeled.match(importCodeLabel) || line.match(importCodeLabel);
  const creditLabel = line.match(importCreditLabel);
  if (creditLabel && course) {
   course.credits = importCredit(creditLabel[1]);
   continue;
  }
  const pairedCode = codeLabel?.[1].match(importCodeFirst);
  if (pairedCode && usableTitle(pairedCode[2])) {
   course = selectCourse(pairedCode[2], readCode(pairedCode[1]));
   pendingCode = '';
   unit = null;
   continue;
  }
  if (codeLabel && readCode(codeLabel[1])) {
   const code = readCode(codeLabel[1]);
   const name = course && !course.code && !course.units.length ? course.name : '';
   course = name ? selectCourse(name, code) : null;
   pendingCode = name ? '' : code;
   unit = null;
   continue;
  }
  if (titleLabel) {
   const title = titleLabel[1] || rows[index + 1]?.line || '';
   if (usableTitle(title)) {
    course = selectCourse(title, pendingCode);
    if (!titleLabel[1]) rows[index + 1].line = '';
   }
   pendingCode = inferredTitle = '';
   unit = null;
   continue;
  }

  const listLine = line.replace(/^\s*(?:[•●▪*-]\s+|\d+[.)]\s+|\d+\s+(?=[A-Z]{2,}\s*-?\d))/i, '');
  const first = listLine.match(importCodeFirst);
  const last = listLine.match(importCodeLast);
  const bare = importCodeOnly.test(listLine);
  if (first || last || bare) {
   const candidate = first?.[1] || last?.[2] || last?.[3] || last?.[4] || listLine;
   const explicit = first && /^[\s:–—-]*[:–—-]/.test(listLine.slice(candidate.length)) || last && /[(:–—-]/.test(listLine.slice(last[1].length));
   const newHeading = allowTimedUnits || explicit || ((first || bare) && !candidate.includes(' '));
   if (newHeading && (candidate === candidate.toUpperCase() || explicit) && (!unit || explicit) &&
    !/^(?:CO|PO|PSO|WK|PEO|ISBN)[ -]?\d/i.test(candidate)) {
    let title = first?.[2] || last?.[1] || '';
    let credits = null;
    const inlineCredit = title.match(/\s*\(?(\d+(?:\.\d+)?)\s*(?:credits?|ects)\)?$/i);
    if (inlineCredit) {
     credits = importCredit(inlineCredit[1]);
     title = title.slice(0, inlineCredit.index);
    }
    if (!title) {
     const next = rows[index + 1]?.line || '';
     if (usableTitle(next) && !importSemesterFromLine(next) && !importCodeFirst.test(next) && !importCodeOnly.test(next)) {
      title = next;
      rows[index + 1].line = '';
     } else title = inferredTitle;
    }
    const code = readCode(candidate);
    if (usableTitle(title) || bare) {
     course = selectCourse(usableTitle(title) ? title : '', code, credits);
     unit = null;
     inferredTitle = pendingCode = '';
     continue;
    }
   }
  }
  if (unit) {
   unit.topics.push(...importTopics(line));
  } else if (allowInference && !course && !inferredTitle && usableTitle(line) &&
   !/^[•●▪\d]|[.?!]$|^(?:course list|subjects|topics|contents|table of contents)$/i.test(line) &&
   line.split(' ').length <= 14) {
   inferredTitle = line;
  }
 }

 return [...semesters].filter(([, courses]) => courses.length).sort((a,b) => a[0] - b[0]).map(([term, courses]) => {
  const used = new Set(courses.map(item => importCodeKey(item.code)).filter(Boolean));
  let nextCode = 1;
  return {
   name: 'Semester ' + term,
   courses: courses.map(item => {
    let code = item.code;
    if (!code) {
     do { code = 'S' + term + '-' + String(nextCode++).padStart(2, '0'); } while (used.has(importCodeKey(code)));
     used.add(importCodeKey(code));
    }
    return { ...item, code, credits: item.credits ?? 0 };
   })
  };
 });
}

function docxCurriculumText(html) {
 const template = document.createElement('template');
 template.innerHTML = html;
 const lines = [];
 function textOf(element) {
  if (element.nodeType === 3) return element.textContent;
  if (element.nodeName === 'BR') return '\n';
  const text = [...element.childNodes].map(textOf).join('');
  return /^(?:P|DIV|LI|H[1-6])$/.test(element.nodeName) ? text + '\n' : text;
 }
 function visit(element) {
  if (element.tagName === 'TABLE') {
   const spans = [];
   for (const row of element.rows) {
    const cells = [];
    let column = 0;
    function fillSpans() {
     while (spans[column]?.rows > 0) {
      cells.push(spans[column].text);
      spans[column++].rows--;
     }
    }
    for (const cell of row.cells) {
     fillSpans();
     const text = cleanImportText(textOf(cell));
     cells.push(text);
     if (cell.rowSpan > 1) spans[column] = { text, rows: cell.rowSpan - 1 };
     column++;
     for (let span = 1; span < cell.colSpan; span++, column++) cells.push('');
    }
    fillSpans();
    lines.push(cells.join('\t'));
   }
  } else if (/^(?:OL|UL|DIV|SECTION)$/.test(element.tagName)) {
   for (const child of element.children) visit(child);
  } else {
   lines.push(textOf(element).trim());
  }
 }
 for (const element of template.content.children) visit(element);
 return lines.join('\n');
}

function pdfCurriculumLines(items) {
 const words = items.filter(item => item.str?.trim()).map(item => ({
  text: item.str, x: item.transform[4], y: item.transform[5], width: item.width,
  height: item.height || Math.hypot(item.transform[2], item.transform[3]) || 10
 })).sort((a,b) => b.y - a.y || a.x - b.x);
 const rows = [];
 for (const word of words) {
  const row = rows.at(-1);
  if (row && row[0].y - word.y <= Math.max(1.5, Math.min(3, word.height * 0.25))) row.push(word);
  else rows.push([word]);
 }
 return rows.map(row => {
  row.sort((a,b) => a.x - b.x);
  let line = '', end = null;
  for (const word of row) {
   const gap = end === null ? 0 : word.x - end;
   if (gap > Math.max(5, word.height * 0.7)) line += '\t';
   else if (line && gap > word.height * 0.13 && !/\s$/.test(line) && !/^\s/.test(word.text)) line += ' ';
   line += word.text;
   end = Math.max(end ?? word.x, word.x + word.width);
  }
  return line.trim();
 });
}

function pdfOverviewLines(items) {
 const lines = [];
 let line = '', lastY = null;
 for (const item of items) {
  if (!item.str) continue;
  const y = item.transform[5];
  if (lastY !== null && Math.abs(y - lastY) > 3) {
   lines.push(line);
   line = '';
  }
  line += (line ? ' ' : '') + item.str;
  lastY = y;
  if (item.hasEOL) {
   lines.push(line);
   line = '';
   lastY = null;
  }
 }
 if (line) lines.push(line);
 return lines;
}

async function readCurriculum(file) {
 if (file.size > 20 * 1024 * 1024) throw Error('Choose a file up to 20 MB.');
 const ext = file.name.split('.').pop().toLowerCase();
 if (!['txt', 'docx', 'pdf'].includes(ext)) throw Error('Choose a PDF, DOCX or TXT file, or paste the syllabus text below.');
 try {
  const data = await file.arrayBuffer();
  if (ext === 'txt') {
   const bytes = new Uint8Array(data, 0, Math.min(data.byteLength, 2));
   const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
   return { text: new TextDecoder(encoding).decode(data) };
  }
  if (ext === 'docx') {
   const result = await window.mammoth.convertToHtml({ arrayBuffer: data }, {
    includeEmbeddedStyleMap: false, convertImage: () => Promise.resolve([])
   });
   return { text: docxCurriculumText(result.value) };
  }
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', document.baseURI).href;
  const loading = pdfjs.getDocument({ data });
  try {
   const doc = await loading.promise;
   const lines = [], overview = [];
   for (let page = 1; page <= doc.numPages; page++) {
    const { items } = await (await doc.getPage(page)).getTextContent();
    lines.push(...pdfCurriculumLines(items));
    overview.push(...pdfOverviewLines(items));
   }
   return { text: lines.join('\n'), overviewText: overview.join('\n') };
  } finally {
   await loading.destroy();
  }
 } catch (error) {
  if (ext === 'pdf' && error.name === 'PasswordException') throw Error('This PDF is password-protected. Upload an unlocked copy or paste the syllabus text.');
  throw Error('Could not read this ' + ext.toUpperCase() + ' file. Try another copy or paste the syllabus text below.');
 }
}
