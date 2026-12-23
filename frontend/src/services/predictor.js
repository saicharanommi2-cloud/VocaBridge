// VocaBridge Offline Word Prediction Engine
// Zero cloud calls — blends multilingual starter dictionary with the user's own history.

const BASE_WORDS = {
  en: [
    'I', 'want', 'need', 'please', 'help', 'water', 'food', 'medicine', 'doctor',
    'pain', 'tired', 'hungry', 'thirsty', 'happy', 'sad', 'sleep', 'bathroom',
    'toilet', 'home', 'family', 'call', 'thank', 'you', 'sorry', 'wait', 'now',
    'more', 'less', 'hot', 'cold', 'milk', 'tea', 'coffee', 'rice', 'outside',
    'inside', 'feel', 'better', 'worse', 'headache', 'stomach', 'chair', 'bed',
  ],
  te: [
    'నాకు', 'కావాలి', 'దయచేసి', 'సహాయం', 'నీళ్లు', 'భోజనం', 'మందు', 'డాక్టర్',
    'నొప్పి', 'అలసట', 'ఆకలి', 'దాహం', 'సంతోషం', 'బాధ', 'నిద్ర', 'బాత్రూమ్',
    'ఇల్లు', 'కుటుంబం', 'పిలవండి', 'ధన్యవాదాలు', 'క్షమించండి', 'ఆగండి', 'ఇప్పుడు',
    'పాలు', 'టీ', 'వేడిగా', 'చల్లగా', 'తలనొప్పి', 'కడుపు', 'మంచం',
  ],
  hi: [
    'मुझे', 'चाहिए', 'कृपया', 'मदद', 'पानी', 'खाना', 'दवाई', 'डॉक्टर',
    'दर्द', 'थकान', 'भूख', 'प्यास', 'खुश', 'दुखी', 'नींद', 'बाथरूम',
    'घर', 'परिवार', 'बुलाएं', 'धन्यवाद', 'माफ़', 'रुकिए', 'अभी',
    'दूध', 'चाय', 'गर्म', 'ठंडा', 'सिरदर्द', 'पेट', 'बिस्तर',
  ],
};

const NEXT_WORD_HINTS = {
  i: ['need', 'want', 'am', 'feel'],
  need: ['water', 'help', 'doctor', 'medicine', 'bathroom'],
  want: ['water', 'food', 'milk', 'tea', 'sleep'],
  please: ['help', 'give', 'call', 'wait'],
  am: ['feeling', 'hungry', 'thirsty', 'tired', 'fine'],
  feel: ['pain', 'better', 'cold', 'hot', 'dizzy'],
  feeling: ['pain', 'better', 'unwell', 'tired', 'happy'],
  call: ['family', 'doctor', 'nurse', 'mom'],
  thank: ['you', 'so'],
  my: ['head', 'stomach', 'chest', 'back', 'hand'],
};

export function getPredictions(draft, language = 'en', history = [], max = 6) {
  const text = String(draft || '');
  const trimmed = text.trim();
  const endsWithSpace = text.endsWith(' ');
  const parts = trimmed ? trimmed.split(/\s+/) : [];
  const currentPrefix = endsWithSpace ? '' : (parts[parts.length - 1] || '').toLowerCase();
  const prevWord = endsWithSpace
    ? (parts[parts.length - 1] || '').toLowerCase()
    : (parts[parts.length - 2] || '').toLowerCase();

  const score = new Map();
  const boost = (word, amt) => {
    if (!word) return;
    const key = word.trim();
    if (!key) return;
    score.set(key, (score.get(key) || 0) + amt);
  };

  // Frequency from user's own local history
  for (const h of history.slice(0, 60)) {
    const tokens = String(h.text || '').replace(/[.,!?।]/g, '').split(/\s+/);
    for (let i = 0; i < tokens.length; i++) {
      boost(tokens[i], 2);
      if (prevWord && tokens[i - 1]?.toLowerCase() === prevWord) {
        boost(tokens[i], 8);
      }
    }
  }

  // Starter language hints
  if (language === 'en' && prevWord && NEXT_WORD_HINTS[prevWord]) {
    NEXT_WORD_HINTS[prevWord].forEach((w, idx) => boost(w, 12 - idx));
  }

  (BASE_WORDS[language] || BASE_WORDS.en).forEach((w) => boost(w, 1));

  return Array.from(score.entries())
    .filter(([word]) => {
      const low = word.toLowerCase();
      if (!currentPrefix) return true;
      return low.startsWith(currentPrefix) && low !== currentPrefix;
    })
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([word]) => word);
}
