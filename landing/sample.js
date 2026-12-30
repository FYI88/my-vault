const sampleSettings = {
  values: new Map([['pcvault.idleMin','0']]),
  getItem(key) { return this.values.get(key) ?? null; },
  setItem(key,value) { this.values.set(key,String(value)); },
  removeItem(key) { this.values.delete(key); }
};

async function openSample() {
  state.dek = await vaultImportAESKey(crypto.getRandomValues(new Uint8Array(32)));
  state.unlocked = true;
  state.manifest = { prefs: {} };
  const sheet = new Image();
  sheet.src = JAPAN_SHEET;
  await sheet.decode();
  const titles = ['Wagasa','Fuji','Tokyo','Cedars','Crane','Kyoto','Surf','Train','Sakura'];
  const tile = document.createElement('canvas');
  tile.width = tile.height = 412;
  const context = tile.getContext('2d');
  for (let index=0; index<titles.length; index++) {
    context.drawImage(sheet,418*(index%3)+3,418*Math.floor(index/3)+3,412,412,0,0,412,412);
    const blob = await new Promise(resolve => tile.toBlob(resolve,'image/jpeg',.92));
    const rec = await encryptFile('photo',blob.type,titles[index]+'.jpg',new Uint8Array(await blob.arrayBuffer()));
    rec.createdAt -= index*86400000;
    state.thumbCache.set(rec.id,URL.createObjectURL(blob));
    state.items.push(rec);
  }
  const today = todayKey();
  await saveJournalEntry(yearKey(today), today, 'Caught the first train to Kawaguchiko. By the time I reached the lake, the clouds had lifted off Fuji. I sat on the jetty until the last of my coffee went cold.', '');
  for (const [label,username,secret] of [['Rail pass','alex@example.com','Sample-Train-52'],['Studio Wi-Fi','Guest','Paper-Crane-17']]) {
    const bytes = new TextEncoder().encode(JSON.stringify({label,category:'login',username,secret}));
    state.items.push(await encryptFile('secret',SECRET_MIME,label,bytes));
  }
  await show('unlocked');
  showVaultTab();
  await renderGrid();
  parent.postMessage('vault-ready','*');
}

function chooseSpace(name) {
  if (viewerOpen()) closeItemOverlay();
  if (state.galleryMode) toggleGallery();
  if (isHelpOpen()) hideHelp();
  if (isSettingsOpen()) show('unlocked');
  window.scrollTo(0,0);
  if (name === 'journal') showJournalTab();
  if (name === 'secrets') showSecretsTab();
  if (name === 'files') showVaultTab();
  if (name === 'gallery') {
    showVaultTab();
    clearSearch();
    $('fileType').value = '';
    toggleGallery();
  }
}

window.addEventListener('message',event=>{
  if (event.source === parent && ['files','journal','secrets','gallery'].includes(event.data)) chooseSpace(event.data);
});
document.addEventListener('click',event=>{
  const blocked = event.target.closest('#lockBtn,#itemExportBtn,#journalExportBtn,#addFilesBtn,#browseFiles,#settingsBtn,#paletteBtn');
  if (!blocked) return;
  event.stopImmediatePropagation();
  toast('Available in the Windows app');
},true);
window.addEventListener('keydown',event=>{
  if ((event.ctrlKey || event.metaKey) && ['l','i','p',',','e','s'].includes(event.key.toLowerCase())) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  if(event.key==='Escape' && !viewerOpen() && !state.galleryMode && !isHelpOpen()) parent.postMessage('collapse-vault','*');
},true);
for (const type of ['dragover','drop']) {
  window.addEventListener(type,event=>{
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
}
boot().catch(error=>{console.error(error);parent.postMessage('sample-error','*');});
