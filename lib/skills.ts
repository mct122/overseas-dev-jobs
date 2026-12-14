// ============================================================
// Skill dictionary
// Each skill has one canonical name and the patterns that mean it in a
// job posting. Matching is word-boundary based and case-insensitive, so
// "React Native" and "reactive" do not count as React.
// ============================================================

export type SkillCategory = 'language' | 'framework' | 'cloud' | 'data' | 'ai' | 'practice'

export type Skill = {
  name: string
  category: SkillCategory
  patterns: RegExp[]
}

const w = (source: string) => new RegExp(`(?<![\\w.+#-])(?:${source})(?![\\w+#])`, 'i')

export const SKILLS: Skill[] = [
  // Languages
  { name: 'Java', category: 'language', patterns: [w('java(?!\\s*script)')] },
  { name: 'TypeScript', category: 'language', patterns: [w('typescript'), w('ts(?=\\s*/\\s*js)')] },
  { name: 'JavaScript', category: 'language', patterns: [w('javascript'), w('es6'), w('ecmascript')] },
  { name: 'Python', category: 'language', patterns: [w('python')] },
  { name: 'SQL', category: 'language', patterns: [w('sql'), w('t-sql'), w('pl/sql')] },
  { name: 'Go', category: 'language', patterns: [w('golang'), w('go(?=\\s*(?:,|/|\\)|and|or|\\.)\\s)')] },
  { name: 'C#', category: 'language', patterns: [w('c#'), w('csharp')] },
  { name: 'Kotlin', category: 'language', patterns: [w('kotlin')] },
  { name: 'Swift', category: 'language', patterns: [w('swift(?:ui)?'), w('ios')] },
  { name: 'Ruby', category: 'language', patterns: [w('ruby(?!\\s+on)')] },
  { name: 'Shell', category: 'language', patterns: [w('bash'), w('shell scripting'), w('shell')] },
  // Frameworks
  { name: 'Spring', category: 'framework', patterns: [w('spring(?:\\s*boot)?'), w('springboot')] },
  { name: 'React', category: 'framework', patterns: [w('react(?:\\.js|js)?(?!\\s*native)')] },
  { name: 'Next.js', category: 'framework', patterns: [w('next\\.?js')] },
  { name: 'Node.js', category: 'framework', patterns: [w('node(?:\\.js|js)?(?=\\W)'), w('express(?:\\.js)?')] },
  { name: 'Vue', category: 'framework', patterns: [w('vue(?:\\.js)?')] },
  { name: 'Angular', category: 'framework', patterns: [w('angular')] },
  { name: 'Django', category: 'framework', patterns: [w('django')] },
  { name: 'FastAPI', category: 'framework', patterns: [w('fastapi'), w('flask')] },
  { name: '.NET', category: 'framework', patterns: [/(?<![\w])\.net(?![\w])/i, w('asp\\.net')] },
  { name: 'Ruby on Rails', category: 'framework', patterns: [w('rails'), w('ruby on rails')] },
  // Cloud and infrastructure
  { name: 'AWS', category: 'cloud', patterns: [w('aws'), w('amazon web services'), w('ec2'), w('lambda'), w('s3')] },
  { name: 'GCP', category: 'cloud', patterns: [w('gcp'), w('google cloud')] },
  { name: 'Azure', category: 'cloud', patterns: [w('azure')] },
  { name: 'Docker', category: 'cloud', patterns: [w('docker'), w('containers?')] },
  { name: 'Kubernetes', category: 'cloud', patterns: [w('kubernetes'), w('k8s'), w('eks'), w('gke')] },
  { name: 'Terraform', category: 'cloud', patterns: [w('terraform'), w('infrastructure as code'), w('iac')] },
  { name: 'Linux', category: 'cloud', patterns: [w('linux'), w('rhel'), w('unix')] },
  { name: 'CI/CD', category: 'cloud', patterns: [w('ci/cd'), w('ci\\s*/\\s*cd'), w('github actions'), w('jenkins'), w('continuous integration')] },
  { name: 'Git', category: 'cloud', patterns: [w('git'), w('github'), w('gitlab')] },
  // Data and integration
  { name: 'PostgreSQL', category: 'data', patterns: [w('postgres(?:ql)?')] },
  { name: 'MySQL', category: 'data', patterns: [w('mysql')] },
  { name: 'MongoDB', category: 'data', patterns: [w('mongo(?:db)?')] },
  { name: 'Redis', category: 'data', patterns: [w('redis')] },
  { name: 'REST APIs', category: 'data', patterns: [w('rest(?:ful)?(?:\\s*apis?)?'), w('apis?')] },
  { name: 'GraphQL', category: 'data', patterns: [w('graphql')] },
  { name: 'SOAP', category: 'data', patterns: [w('soap')] },
  { name: 'EDI', category: 'data', patterns: [w('edi')] },
  // AI
  { name: 'LLMs', category: 'ai', patterns: [w('llms?'), w('large language models?'), w('generative ai'), w('gen\\s*ai')] },
  { name: 'Claude', category: 'ai', patterns: [w('claude'), w('anthropic')] },
  { name: 'OpenAI', category: 'ai', patterns: [w('openai'), w('gpt-?\\d*'), w('chatgpt')] },
  { name: 'AWS Bedrock', category: 'ai', patterns: [w('bedrock')] },
  { name: 'RAG', category: 'ai', patterns: [w('rag'), w('retrieval[- ]augmented'), w('vector (?:db|database|search)')] },
  { name: 'Machine learning', category: 'ai', patterns: [w('machine learning'), w('ml'), w('pytorch'), w('tensorflow')] },
  // Practices
  { name: 'Agile', category: 'practice', patterns: [w('agile'), w('scrum'), w('kanban')] },
  { name: 'Project management', category: 'practice', patterns: [w('project management'), w('project manager'), w('delivery management'), w('pmp')] },
  { name: 'Client-facing', category: 'practice', patterns: [w('client[- ]facing'), w('customer[- ]facing'), w('stakeholders?'), w('forward[- ]deployed')] },
  { name: 'Testing', category: 'practice', patterns: [w('unit tests?'), w('testing'), w('jest'), w('junit'), w('tdd'), w('playwright'), w('cypress')] },
  { name: 'Code review', category: 'practice', patterns: [w('code reviews?'), w('reviewing code')] },
  { name: 'Mentoring', category: 'practice', patterns: [w('mentor(?:ing|ship)?'), w('coaching'), w('team lead(?:ership)?'), w('lead a team')] },
]

export const SKILL_NAMES = SKILLS.map((s) => s.name)

const BY_NAME = new Map(SKILLS.map((s) => [s.name.toLowerCase(), s]))

export function findSkill(name: string): Skill | undefined {
  return BY_NAME.get(name.trim().toLowerCase())
}

/** Canonical skills mentioned in a piece of text, in dictionary order. */
export function extractSkills(text: string): string[] {
  if (!text) return []
  return SKILLS.filter((skill) => skill.patterns.some((p) => p.test(text))).map((s) => s.name)
}

/** Skills implied by another skill: knowing Next.js means knowing React. */
export const IMPLIES: Record<string, string[]> = {
  'Next.js': ['React'],
  TypeScript: ['JavaScript'],
  'AWS Bedrock': ['AWS', 'LLMs'],
  Claude: ['LLMs'],
  OpenAI: ['LLMs'],
  Spring: ['Java'],
}

export function expandSkills(skills: string[]): Set<string> {
  const set = new Set(skills)
  for (const s of skills) for (const implied of IMPLIES[s] ?? []) set.add(implied)
  return set
}
