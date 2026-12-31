const sampleSettings = {
  values: new Map([['pcvault.idleMin','0'],['pcvault.theme',location.hash === '#dark' ? 'dark' : 'mono']]),
  getItem(key) { return this.values.get(key) ?? null; },
  setItem(key,value) { this.values.set(key,String(value)); },
  removeItem(key) { this.values.delete(key); }
};

// Everything below is invented. [days ago, mood, text]
const SAMPLE_DAYS = [
  [0, 'quiet', 'Caught the first train to Kawaguchiko. By the time I reached the lake, the clouds had lifted off Fuji. I sat on the jetty until the last of my coffee went cold.\n\n[ ] Post the card to Nana\n[ ] Send Mika the jetty photo\n[x] Buy a rail pass\n\n#japan #fuji'],
  [1, 'sunny', 'Rain all morning, so we hid in a print shop in Yanaka. The owner let me ink a block myself. Mine came out crooked and I like it more than the good ones. #japan'],
  [2, 'growing', 'Twenty thousand steps and most of them wrong turns. Found the best udon of the trip because of one. #japan #food'],
  [3, 'blooming', 'Ordered a whole dinner in Japanese. I think I asked for a chair to eat, but they understood. #japan #food'],
  [5, '', 'Packed one bag. Took three jumpers out, put one back.'],
  [8, 'growing', 'Six days to go. The spare room is covered in maps. #japan'],
  [12, 'quiet', 'Long walk by the canal. Nothing happened and it was lovely. #walks'],
  [15, 'rainy', 'Bad day at work. Said yes to a deadline I should have refused.'],
  [16, 'loving', 'Sam cooked. We ate on the floor because the table is still in the hall.'],
  [21, 'sunny', 'First frost. The whole street smelled of woodsmoke. #walks'],
  [27, 'blooming', 'Finished the bookshelf. It leans a little, but so does the wall.\n\n[ ] Sand the top shelf'],
  [34, 'quiet', 'Read half a novel in one sitting. #books'],
  [41, 'growing', 'Booked the flights. Actually booked them. #japan'],
  [48, '', 'Dentist. Fine.'],
  [55, 'loving', 'Nana told the story about the bicycle again, with a new ending this time.'],
  [63, 'sunny', 'Swam in the sea in October like people who make good decisions. #walks'],
  [77, 'quiet', 'Kept my phone in a drawer until noon. Recommend.'],
  [90, 'rainy', 'Missed the last bus and walked home through all of it. #walks'],
  [104, 'blooming', 'The tomatoes finally did something. Four of them. We were very ceremonious about it. #garden'],
  [118, 'sunny', 'Picnic. Wasps. Still worth it.'],
  [131, 'growing', 'Started learning hiragana on the train. Twelve characters down. #japan'],
  [150, 'quiet', 'Repotted everything on the windowsill. #garden'],
  [172, 'sunny', 'The longest evening of the year, and we used every minute of it.'],
  [365, 'growing', 'Wrote a list for the year. Only one thing on it: go and see Fuji.'],
  [366, 'loving', 'Everyone in one room for the first time in ages. Too loud. Perfect.'],
];
async function addSampleJournal() {
  const years = new Map();
  const now = new Date();
  for (const [ago, mood, text] of SAMPLE_DAYS) {
    const key = dateKey(new Date(now.getFullYear() - (ago >= 365 ? 1 : 0), now.getMonth(), now.getDate() - (ago >= 365 ? ago - 365 : ago)));
    const year = yearKey(key);
    if (!years.has(year)) years.set(year, emptyYear(year));
    years.get(year).days[key] = { text, mood, updatedAt: Date.now() };
  }
  for (const [year, blob] of years) {
    const rec = await encryptFile('journal', JOURNAL_MIME, String(year), new TextEncoder().encode(serializeYear(blob)));
    rec.year = year;
    state.items.push(rec);
  }
}
const SAMPLE_SECRETS = [
  { label: 'Airline account', category: 'login', username: 'alex@example.com', secret: 'Kite-Lantern-Moss-4471', url: 'https://airline.example' , otp: 'JBSWY3DPEHPK3PXP' },
  { label: 'Rail pass', category: 'login', username: 'alex@example.com', secret: 'sample-train', url: 'https://rail.example' },
  { label: 'Hotel bookings', category: 'login', username: 'alex@example.com', secret: 'sample-train', url: 'https://hotel.example' },
  { label: 'Studio Wi-Fi', category: 'login', username: 'Guest', secret: 'Paper-Crane-Harbour-17' },
  { label: 'Travel card', category: 'card', username: 'Alex Example', secret: '4000 0000 0000 0002', notes: 'Expires 09/29. No fee abroad.' },
  { label: 'Weather station', category: 'api', username: 'balcony', secret: 'sample_7f3a91c0e5', url: 'https://api.weather.example' },
  { label: 'Bike lock', category: 'note', notes: 'The combination is the year Nana learned to ride, backwards.' },
];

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
  await addSampleJournal();
  for (const value of SAMPLE_SECRETS) {
    const bytes = new TextEncoder().encode(JSON.stringify({ updatedAt: Date.now() - 40 * 86400000, ...value }));
    state.items.push(await encryptFile('secret',SECRET_MIME,value.label,bytes));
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
  if (event.source === parent && ['light','dark'].includes(event.data)) {
    const theme = event.data === 'dark' ? 'dark' : 'mono';
    sampleSettings.setItem('pcvault.theme',theme);
    applyTheme(theme);
    parent.postMessage('themed','*');
    return;
  }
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
