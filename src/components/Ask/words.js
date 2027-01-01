// The few words the chat itself adds to an answer, in the language of the answer.
const W = {
  en: { open: 'Open', opened: 'Opened', from: 'From', table: 'Show as table', graph: 'Show as graph', done: 'Done', partly: 'Partly done', failed: 'Not done', cancelled: 'Cancelled', expired: 'This card is too old. Please ask again.', saving: 'Saving…', stopped: 'Stopped', copy: 'Copy', good: 'Good answer', bad: 'Bad answer' },
  hi: { open: 'खोलें', opened: 'खोल दिया', from: 'स्रोत', table: 'टेबल में दिखाएँ', graph: 'ग्राफ़ में दिखाएँ', done: 'हो गया', partly: 'कुछ हुआ, कुछ नहीं', failed: 'नहीं हुआ', cancelled: 'रद्द किया', expired: 'यह कार्ड पुराना हो गया। कृपया फिर से पूछें।', saving: 'सेव हो रहा है…', stopped: 'रोक दिया', copy: 'कॉपी करें', good: 'अच्छा जवाब', bad: 'ग़लत जवाब' },
  mr: { open: 'उघडा', opened: 'उघडले', from: 'स्रोत', table: 'टेबलमध्ये दाखवा', graph: 'ग्राफमध्ये दाखवा', done: 'झाले', partly: 'काही झाले, काही नाही', failed: 'झाले नाही', cancelled: 'रद्द केले', expired: 'हे कार्ड जुने झाले. कृपया पुन्हा विचारा.', saving: 'सेव्ह होत आहे…', stopped: 'थांबवले', copy: 'कॉपी करा', good: 'चांगले उत्तर', bad: 'चुकीचे उत्तर' },
};
// Hindi or Marathi typed in English letters gets the English words, as on the server.
export const wordsFor = (m) => (/[\u0900-\u097F]/.test(`${m.body} ${JSON.stringify(m.blocks ?? [])}`) ? W[m.lang] : null) ?? W.en;
