// What the class teaches: its topics, or else its title, or else the module.
export const topicOf = (c) => c.topics?.join(', ') || c.title || c.module_name || 'Class';

// Things the server wants confirmed before it saves a class. Each has a flag
// that says "I know, save it anyway".
export const CAREFUL = { allow_clash: false, allow_past: false };
export const warningOf = (e) => {
  const d = e?.data?.error?.details;
  const flag = d?.clashes ? 'allow_clash' : d?.past ? 'allow_past' : null;
  return flag && { flag, text: e.message };
};
