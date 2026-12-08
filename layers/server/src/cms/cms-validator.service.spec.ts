import { describe, expect, it } from 'vitest';
import {
  CmsValidationException,
  CmsValidatorService,
  generateCombinationSlug,
  generateSkillNodeSlug,
  generateTechStackSlug,
} from './cms-validator.service.js';
import type { RawCmsExtraction } from './cms.types.js';

function createBaseExtraction(overrides: Partial<RawCmsExtraction> = {}): RawCmsExtraction {
  return {
    techStacks: [
      {
        sheetTab: 'Server',
        rowNumber: 2,
        layer: 'server',
        name: 'NestJS Template',
        language: 'TypeScript',
        repoUrl: 'https://github.com/allaboutit/nest_template',
        ratingRaw: '9.5',
        scaleTags: ['Solo', 'ĐATN'],
        byColor: 'Green',
        archType: 'Modular Monolith',
        comment: null,
        defaultPort: 3000,
        explicitId: null,
      },
    ],
    combinations: [
      {
        sheetTab: 'Combination',
        rowNumber: 2,
        field: 'Web Fullstack',
        name: 'Đồ án Tốt Nghiệp Chuẩn',
        explain: 'Fullstack',
        formula: 'Client + Server',
        scale: 'ĐATN',
        startUp: 'Yes',
        damh: 'No',
        datn: 'Yes',
        explicitId: null,
      },
    ],
    note: { colors: [], terms: [] },
    tutorial: [],
    calculator: [],
    skillNodes: [
      {
        pillar: 'Knowledge',
        category: 'Kiến trúc Hệ thống',
        title: 'Định tuyến Edge Gateway',
        sourcePath: 'Knowledge/Kiến trúc Hệ thống/Định tuyến Edge Gateway.md',
        contentMd: '# Edge Gateway',
        byColor: 'Blue',
        sortOrder: 1,
      },
    ],
    metadata: {
      spreadsheetId: 'sheet-123',
      tabsRead: ['Server', 'Combination'],
      fetchedAt: '2026-12-05T00:00:00.000Z',
    },
    ...overrides,
  };
}

describe('CmsValidatorService', () => {
  const validator = new CmsValidatorService();

  it('generates deterministic kebab-case slugs with Vietnamese normalization and GitHub owner-repo', () => {
    expect(
      generateTechStackSlug({
        explicitId: null,
        repoUrl: 'https://github.com/allaboutit/nest_template',
        layer: 'server',
        name: 'NestJS',
      }),
    ).toBe('allaboutit-nest-template');

    expect(
      generateTechStackSlug({
        explicitId: null,
        repoUrl: null,
        layer: 'cli',
        name: 'Công Cụ Đồng Bộ',
      }),
    ).toBe('cli-cong-cu-dong-bo');

    expect(
      generateCombinationSlug({
        explicitId: null,
        field: 'Web Fullstack',
        name: 'Đồ án Tốt Nghiệp',
      }),
    ).toBe('web-fullstack-do-an-tot-nghiep');

    expect(
      generateSkillNodeSlug({
        pillar: 'Programming_Language',
        category: 'TypeScript Cơ Bản',
        title: 'Kiểu Dữ Liệu',
      }),
    ).toBe('programming-language-type-script-co-ban-kieu-du-lieu'.replace('type-script', 'typescript'));
  });

  it('validates clean extraction and returns normalized registry payload', () => {
    const result = validator.validateAndNormalize(createBaseExtraction());
    expect(result.techStacks).toHaveLength(1);
    expect(result.techStacks[0]?.slug).toBe('allaboutit-nest-template');
    expect(result.combinations[0]?.slug).toBe('web-fullstack-do-an-tot-nghiep-chuan');
    expect(result.skillsTree[0]?.slug).toBe('knowledge-kien-truc-he-thong-dinh-tuyen-edge-gateway');
  });

  it('throws 422 CmsValidationException with exact coordinates on invalid URL, rating, port, and duplicate slug', () => {
    const badExtraction = createBaseExtraction({
      techStacks: [
        {
          sheetTab: 'Client',
          rowNumber: 3,
          layer: 'client',
          name: 'Bad URL App',
          language: 'TS',
          repoUrl: 'https://gitlab.com/not-github/repo',
          ratingRaw: '12.5',
          scaleTags: [],
          byColor: null,
          archType: null,
          comment: null,
          defaultPort: 7000,
          explicitId: 'dup-slug',
        },
        {
          sheetTab: 'Server',
          rowNumber: 4,
          layer: 'server',
          name: 'Dup Slug App',
          language: 'TS',
          repoUrl: 'https://github.com/org/valid-repo',
          ratingRaw: '8',
          scaleTags: [],
          byColor: null,
          archType: null,
          comment: null,
          defaultPort: 3000,
          explicitId: 'dup-slug',
        },
      ],
    });

    try {
      validator.validateAndNormalize(badExtraction);
      expect.unreachable('Expected CmsValidationException');
    } catch (error) {
      expect(error).toBeInstanceOf(CmsValidationException);
      const cmsErr = error as CmsValidationException;
      expect(cmsErr.getStatus()).toBe(422);
      expect(cmsErr.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ sheetTab: 'Client', rowNumber: 3, field: 'URL' }),
          expect.objectContaining({ sheetTab: 'Client', rowNumber: 3, field: 'Rating' }),
          expect.objectContaining({ sheetTab: 'Client', rowNumber: 3, field: 'defaultPort' }),
          expect.objectContaining({ sheetTab: 'Server', rowNumber: 4, field: 'slug' }),
        ]),
      );
    }
  });
});
