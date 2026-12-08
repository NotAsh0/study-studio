function showStudyDialog({title, message='', action='OK', kind='notice', value='', trigger=document.activeElement}){
  if(document.querySelector('.study-dialog'))return Promise.resolve(null);

  const prompt=kind==='prompt', cancel=kind!=='notice';
  const dialog=document.createElement('dialog');
  dialog.className='account-dialog study-dialog';
  dialog.setAttribute('aria-labelledby','studyDialogTitle');
  if(message)dialog.setAttribute('aria-describedby','studyDialogMessage');

  dialog.innerHTML=`
    <form>
      <h2 id="studyDialogTitle"></h2>
      ${message?'<p class="muted study-dialog-message" id="studyDialogMessage"></p>':''}
      ${prompt?'<div class="field"><label for="studyDialogValue">Profile name</label><input id="studyDialogValue" type="text" autofocus><p class="study-dialog-error" id="studyDialogError" role="alert"></p></div>':''}
      <div class="study-dialog-actions">
        ${cancel?`<button class="button secondary" type="button" ${prompt?'':'autofocus'}>Cancel</button>`:''}
        <button class="button ${kind==='danger'?'danger':''}" type="submit" ${cancel?'':'autofocus'}></button>
      </div>
    </form>`;
  dialog.querySelector('h2').textContent=title;
  if(message)dialog.querySelector('#studyDialogMessage').textContent=message;
  dialog.querySelector('[type="submit"]').textContent=action;
  const input=dialog.querySelector('input');
  if(input)input.value=value;
  if(cancel)dialog.querySelector('[type="button"]').onclick=()=>dialog.close();

  return new Promise(resolve=>{
    let result=null;
    dialog.querySelector('form').onsubmit=event=>{
      event.preventDefault();
      const value=input?input.value.trim():true;
      if(value===''){
        dialog.querySelector('#studyDialogError').textContent='Enter a profile name.';
        input.setAttribute('aria-invalid','true');
        input.setAttribute('aria-describedby','studyDialogError');
        input.focus();
        return;
      }
      result=value;
      dialog.close();
    };
    dialog.addEventListener('close',()=>{
      dialog.remove();
      if(trigger?.isConnected)trigger.focus({preventScroll:true});
      resolve(result);
    },{once:true});
    document.body.append(dialog);
    dialog.showModal();
    if(input)input.select();
  });
}
