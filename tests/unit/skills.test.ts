import { describe, expect, it } from 'vitest'
import { expandSkills, extractSkills, findSkill, SKILLS } from '@/lib/skills'

describe('extractSkills', () => {
  it('finds canonical skills from aliases', () => {
    expect(extractSkills('We use Spring Boot, ReactJS, Postgres and k8s on Amazon Web Services')).toEqual(
      ['Spring', 'React', 'AWS', 'Kubernetes', 'PostgreSQL'],
    )
  })

  it('does not confuse Java with JavaScript', () => {
    expect(extractSkills('Strong JavaScript skills')).toEqual(['JavaScript'])
    expect(extractSkills('Java and JavaScript')).toEqual(['Java', 'JavaScript'])
  })

  it('does not count React Native as React', () => {
    expect(extractSkills('Mobile work in React Native')).not.toContain('React')
  })

  it('handles symbols in names', () => {
    expect(extractSkills('C# and .NET 8, CI/CD with GitHub Actions')).toEqual(expect.arrayContaining(['C#', '.NET', 'CI/CD', 'Git']))
  })

  it('reads AI terms', () => {
    expect(extractSkills('Generative AI with Claude via Bedrock and a RAG pipeline')).toEqual(
      expect.arrayContaining(['LLMs', 'Claude', 'AWS Bedrock', 'RAG']),
    )
  })

  it('returns nothing for empty text', () => {
    expect(extractSkills('')).toEqual([])
    expect(extractSkills('We are a friendly bakery.')).toEqual([])
  })
})

describe('skill dictionary', () => {
  it('has unique names and at least one pattern each', () => {
    const names = SKILLS.map((s) => s.name)
    expect(new Set(names).size).toBe(names.length)
    for (const s of SKILLS) expect(s.patterns.length).toBeGreaterThan(0)
  })

  it('finds skills case-insensitively', () => {
    expect(findSkill('  typescript ')?.name).toBe('TypeScript')
    expect(findSkill('cobol')).toBeUndefined()
  })

  it('expands implied skills', () => {
    expect([...expandSkills(['Next.js', 'Claude'])].sort()).toEqual(['Claude', 'LLMs', 'Next.js', 'React'])
  })
})
