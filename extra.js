function commonDefaults(){return db.commonDefaults||{rules:structuredClone(confirmedGradeRules),assessments:[]}}
function commonPage(){let d=commonDefaults();return head('WORKSPACE DEFAULTS','Common settings','Defaults are used for newly created profiles and subjects. Existing scores and grade rules stay as they are.')+`<div class="two"><section class="panel"><h2>Default grade boundaries</h2><p class="muted">One per line: grade, minimum percentage, grade points.</p><textarea id="defaultRules" rows="9" style="width:100%;padding:12px">${esc(d.rules.map(r=>[r.grade,r.min,r.points].join(', ')).join('\n'))}</textarea></section><section class="panel"><h2>Default assessment weights</h2><p class="muted">One per line: assessment name, weight %, maximum mark. Leave empty to add assessments manually. Weights should total 100%.</p><textarea id="defaultTests" rows="9" style="width:100%;padding:12px">${esc(d.assessments.map(r=>[r.name,r.weight,r.max].join(', ')).join('\n'))}</textarea></section></div><p><button class="button" id="saveDefaults">Save defaults</button></p><p><button class="button secondary" id="applyDefaultRules">Apply saved grade defaults to current profile</button> <button class="button secondary" id="applyDefaultTests">Add saved assessments to subjects without assessments</button></p><p class="note">These actions affect only the selected profile. Assessments and grades already entered are never deleted.</p><p class="note" id="defaultsMessage" role="status"></p>`}
function importPage() {
 return head('CURRICULUM IMPORT','Import your syllabus','Upload a curriculum and review the extracted semesters before saving.')+
  '<section class="panel"><h2>Upload curriculum</h2><label for="curriculumFile" class="muted">PDF, DOCX or TXT · up to 20 MB. Files are read on this device.</label>'+
  '<p><input type="file" id="curriculumFile" accept=".pdf,.docx,.txt"></p>'+
  '<details><summary>Paste syllabus text</summary><label class="field">Syllabus text<textarea id="curriculumText" rows="6" style="width:100%;padding:10px"></textarea></label>'+
  '<p class="muted">For image-only PDFs, use OCR to extract the text first. Include subject names, course codes or unit headings where available.</p>'+
  '<p><button type="button" class="button secondary" id="parseCurriculumText">Preview pasted text</button></p></details>'+
  '<p id="importMessage" class="note" role="status"></p>'+
  '<div id="importReview" hidden><h2>Review and correct</h2><p class="muted">Check subject names, codes, credits, units and topics. Each semester creates a new profile. Check generated codes and fill in any missing credits or units. Unknown credits start at 0.</p>'+
  '<div id="reviewFields"></div><p><button class="button" id="confirmImport">Create semester profiles</button></p></div></section>';
}

function bindCurriculumImport(fileInput) {
 const review = $('#importReview');
 const message = $('#importMessage');
 let request = 0;

 function preview({ text, overviewText }, emptyMessage) {
  if (!cleanImportText(text)) throw Error(emptyMessage);
  let semesters = parseCurriculum(text, overviewText);
  if (!semesters.length && overviewText) semesters = parseCurriculum(overviewText);
  if (!semesters.length) throw Error('No subjects were detected. Paste the syllabus text with course titles, codes or unit headings.');
  renderImportReview(semesters);
  review.hidden = false;
  const subjects = semesters.reduce((count, semester) => count + semester.courses.length, 0);
  message.textContent = 'Found ' + semesters.length + ' ' + (semesters.length === 1 ? 'semester' : 'semesters') +
   ' and ' + subjects + ' ' + (subjects === 1 ? 'subject' : 'subjects') + '. Review before saving.';
 }

 fileInput.onchange = async () => {
  const file = fileInput.files[0];
  if (!file) return;
  const selectedRequest = ++request;
  fileInput.value = '';
  review.hidden = true;
  message.textContent = 'Reading ' + file.name + '…';
  try {
   const result = await readCurriculum(file);
   if (selectedRequest !== request || !fileInput.isConnected) return;
   preview(result, /\.pdf$/i.test(file.name)
    ? 'No readable text was found in this PDF. Run OCR on it, then upload the result or paste the extracted text.'
    : 'No readable text was found. Try another copy or paste the syllabus text.');
  } catch (error) {
   if (selectedRequest === request && fileInput.isConnected) message.textContent = error.message;
  }
 };

 $('#parseCurriculumText').onclick = () => {
  ++request;
  review.hidden = true;
  try {
   preview({ text: $('#curriculumText').value }, 'Paste syllabus text to preview.');
  } catch (error) {
   message.textContent = error.message;
  }
 };
}

function bindExtras() {
 const fileInput = $('#curriculumFile');
 if (fileInput) bindCurriculumImport(fileInput);
 let b=$('#confirmImport');if(b)b.onclick=()=>{try{let a=readImportReview();if(!Array.isArray(a)||!a.length||db.profiles.length+a.length>=100)throw Error('Enter a valid nonempty list of semesters (maximum 99 profiles total).');let created=a.map(s=>{if(!s||typeof s.name!=='string'||!s.name.trim()||!Array.isArray(s.courses)||!s.courses.length)throw Error('Each semester needs a name and at least one course.');let p=fresh(s.name.trim()),seen=new Set();p.courses=s.courses.map(c=>{if(!c||typeof c.name!=='string'||!c.name.trim()||typeof c.code!=='string'||!c.code.trim()||seen.has(c.code.trim())||!Number.isFinite(+c.credits)||+c.credits<0||!Array.isArray(c.units))throw Error('Each course needs a unique code, name, nonnegative credits, and units.');seen.add(c.code.trim());return {name:c.name.trim(),code:c.code.trim(),credits:+c.credits,excluded:false,units:c.units.map(u=>{if(typeof u.name!=='string'||!Array.isArray(u.topics)||u.topics.some(t=>typeof t!=='string'))throw Error('Each unit needs a name and a list of topics.');return {name:u.name,topics:u.topics.filter(t=>t.trim())}})}});for(const c of p.courses)p.scores[c.code]=structuredClone(commonDefaults().assessments);return p});db.profiles.push(...created);db.active=created[0].id;selected=0;page='subjects';save();render()}catch(e){$('#importMessage').textContent='Could not import: '+e.message}};
 const applyRules=$('#applyDefaultRules');
 if(applyRules)applyRules.onclick=async()=>{
  const approved=await showStudyDialog({
   title:'Apply grade defaults?',message:'This replaces the selected profile’s grade boundaries with the saved defaults. Scores and other profiles will stay unchanged.',
   action:'Apply defaults',kind:'confirm',trigger:applyRules
  });
  if(!approved||!applyRules.isConnected)return;
  profile().rules=structuredClone(commonDefaults().rules);save();$('#defaultsMessage').textContent='Grade defaults applied to this profile.';
 };
 let applyTests=$('#applyDefaultTests');if(applyTests)applyTests.onclick=()=>{let d=commonDefaults().assessments;if(!d.length){$('#defaultsMessage').textContent='Save at least one assessment default first.';return}let p=profile(),n=0;for(const c of p.courses)if(!p.scores[c.code]?.length){p.scores[c.code]=structuredClone(d);n++}save();$('#defaultsMessage').textContent='Added defaults to '+n+' subjects without assessments.'};
 let saveButton=$('#saveDefaults');if(saveButton)saveButton.onclick=()=>{try{let parse=(v,n)=>v.split('\n').map(x=>x.trim()).filter(Boolean).map(l=>{let parts=l.split(',').map(x=>x.trim());if(parts.length!==3||!parts[0]||parts[1]===''||parts[2]===''||!Number.isFinite(+parts[1])||!Number.isFinite(+parts[2])||+parts[1]<0||+parts[2]<0)throw Error('Use three comma-separated values per line.');return parts});let rules=parse($('#defaultRules').value),tests=parse($('#defaultTests').value);if(!rules.length||rules.some(x=>+x[1]>100)||new Set(rules.map(x=>x[0])).size!==rules.length)throw Error('Enter unique grade names and minimum percentages from 0 to 100.');if(tests.some(x=>+x[1]>100||+x[2]<=0)||tests.length&&Math.abs(tests.reduce((n,x)=>n+(+x[1]),0)-100)>0.001)throw Error('Assessment weights must add to 100%, and maximum marks must be positive.');db.commonDefaults={rules:rules.map(([grade,min,points])=>({grade,min:+min,points:+points})),assessments:tests.map(([name,weight,max])=>({name,weight:+weight,max:+max,score:''}))};save();$('#defaultsMessage').textContent='Defaults saved for new profiles and subjects.'}catch(e){$('#defaultsMessage').textContent=e.message}};
}

function renderImportReview(data){const root=$('#reviewFields');root.innerHTML=data.map((s,si)=>`<section class="unit review-sem"><div class="topic"><label>Semester <input class="review-sem-name" value="${esc(s.name)}"></label></div>${s.courses.map(c=>`<div class="panel review-course"><div class="fields"><label>Subject name <input class="review-name" value="${esc(c.name)}"></label><label>Code <input class="review-code" value="${esc(c.code)}"></label><label>Credits <input type="number" min="0" step="any" class="review-credits" value="${esc(c.credits)}"></label></div>${c.units.map(u=>`<div class="review-unit field"><label>Unit name <input class="review-unit-name" value="${esc(u.name)}"></label><label>Topics, one per line<textarea class="review-topics" rows="5" style="width:100%;padding:10px">${esc(u.topics.join('\n'))}</textarea></label><button class="button secondary remove-unit" type="button">Remove unit</button></div>`).join('')}<p><button class="button secondary add-unit" type="button">＋ Add unit</button> <button class="button danger remove-course" type="button">Remove subject</button></p></div>`).join('')}<p><button class="button secondary add-review-course" type="button">＋ Add subject</button></p></section>`).join('');root.onclick=e=>{let target=e.target,all=readImportReview(),sem=target.closest('.review-sem'),si=[...root.querySelectorAll('.review-sem')].indexOf(sem),course=target.closest('.review-course'),ci=course?[...sem.querySelectorAll('.review-course')].indexOf(course):-1,unit=target.closest('.review-unit'),ui=unit?[...course.querySelectorAll('.review-unit')].indexOf(unit):-1;if(target.classList.contains('add-unit'))all[si].courses[ci].units.push({name:'New unit',topics:[]});else if(target.classList.contains('remove-unit'))all[si].courses[ci].units.splice(ui,1);else if(target.classList.contains('remove-course'))all[si].courses.splice(ci,1);else if(target.classList.contains('add-review-course'))all[si].courses.push({name:'',code:'',credits:0,units:[]});else return;renderImportReview(all)}}
function readImportReview(){return [...document.querySelectorAll('.review-sem')].map(s=>({name:s.querySelector('.review-sem-name').value,courses:[...s.querySelectorAll('.review-course')].map(c=>({name:c.querySelector('.review-name').value,code:c.querySelector('.review-code').value,credits:c.querySelector('.review-credits').value,units:[...c.querySelectorAll('.review-unit')].map(u=>({name:u.querySelector('.review-unit-name').value,topics:u.querySelector('.review-topics').value.split('\n').map(t=>t.trim()).filter(Boolean)}))}))}))}
