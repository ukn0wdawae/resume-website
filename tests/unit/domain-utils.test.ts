import { describe, expect, it } from 'vitest'
import { classifyProjectDomain } from '@/lib/domain-utils'

describe('classifyProjectDomain', () => {
  it('classifies software vs mechanical projects accurately', () => {
    expect(
      classifyProjectDomain('vasavi-diagnostics', [
        'computer-science-projects',
        'web-development-projects',
      ]),
    ).toBe('software')
    expect(
      classifyProjectDomain('news-classifier-kafka', [
        'machine-learning/ai-projects',
      ]),
    ).toBe('software')
    expect(
      classifyProjectDomain('z-CD-nozzle-simulation', ['physics-simulation']),
    ).toBe('mechanical')
    expect(
      classifyProjectDomain('z-modelling-fea-wrench', [
        'finite-element-analysis',
      ]),
    ).toBe('mechanical')
    expect(classifyProjectDomain('y-automatic-sweet(dhokla)-maker', [])).toBe(
      'mechanical',
    )
    expect(
      classifyProjectDomain('autonomous-ugv-coqui-survey', [
        'robotics-projects',
        'computer-science-projects',
      ]),
    ).toBe('mechanical')
    expect(
      classifyProjectDomain('job-apply-agent', [
        'computer-science-projects',
        'python-projects',
        'machine-learning/ai-projects',
      ]),
    ).toBe('software')
  })
})
