// 各家官方支持地区名单里没有的国家和地区。2027-01-02 对照官方页面核对，名单变动时更新这里和日期。
export const CHECKED = '2027-01-02';
export const SERVICES = {
  claude: { name: 'Claude', url: 'https://www.anthropic.com/supported-countries', out: ['AF', 'BY', 'CN', 'CU', 'HK', 'IR', 'KP', 'MM', 'MO', 'RU', 'SY', 'VE', 'YE'] },
  chatgpt: { name: 'ChatGPT', url: 'https://help.openai.com/en/articles/7947663-chatgpt-supported-countries', out: ['BY', 'CN', 'CU', 'HK', 'IR', 'KP', 'MO', 'RU', 'SY', 'VE'] },
  gemini: { name: 'Gemini API', url: 'https://ai.google.dev/gemini-api/docs/available-regions', out: ['AF', 'BY', 'CN', 'CU', 'HK', 'IR', 'KP', 'MM', 'MO', 'RU'] },
};
// 官方名单没有单独列出、无法判断的地区。T1 是 Tor，XX 是无法识别
const UNSURE = new Set(['XK', 'T1', 'XX', 'UNKNOWN', '']);
/** 返回 { claude, chatgpt, gemini }：true 支持，false 不支持，null 无法判断。 */
export const support = (country) => Object.fromEntries(Object.entries(SERVICES).map(([id, s]) => [id, UNSURE.has(country || '') ? null : !s.out.includes(country)]));
