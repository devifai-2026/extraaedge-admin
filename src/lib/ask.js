// The app's own questions and notices, in place of the browser's pop-ups.
//   if (!await ask({ title: 'Delete this batch?', yes: 'Delete', danger: true })) return;
//   const why = await ask({ title: 'Cancel the class?', reason: 'Why?' });   // the text, or false
//   say('Saved');  say('Could not save', true);
// <AskHost /> (mounted once in App) shows them.
let host = null;
export const setAskHost = (h) => { host = h; return () => { if (host === h) host = null; }; };

export const ask = (question) => new Promise((resolve) => { if (host) host.ask({ ...question, resolve }); else resolve(false); });
export const say = (text, bad = false) => { if (text) host?.say({ text, bad, at: Date.now() }); };
