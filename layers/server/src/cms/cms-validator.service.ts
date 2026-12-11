import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import {
  CORE_WEB_API_LAYERS,
  LAYER_DEFAULT_PORTS,
  RESERVED_PORTS,
  VALID_LAYER_PORTS,
} from './cms.constants.js';
import type {
  CmsValidationErrorDetail,
  ParsedCombinationRow,
  ParsedDriveSkillNode,
  ParsedTechStackRow,
  RawCmsExtraction,
  ValidatedCombination,
  ValidatedRegistryPayload,
  ValidatedSkillNode,
  ValidatedTechStack,
} from './cms.types.js';
import { stripVietnameseDiacritics } from './google-sheets.parser.js';
import { isValidHttpReferenceUrl } from './programming-language.parser.js';

const GITHUB_REPO_REGEX = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\.git)?\/?$/;

export class CmsValidationException extends UnprocessableEntityException {
  constructor(public readonly errors: CmsValidationErrorDetail[]) {
    super({
      message: errors.map(
        (err) => `[${err.sheetTab} row ${err.rowNumber} (${err.field})] ${err.message}`,
      ),
      error: 'CMS_VALIDATION_FAILED',
      errors,
    });
  }
}

export function toKebabCase(input: string): string {
  return stripVietnameseDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractGitHubOwnerRepo(repoUrl: string): { owner: string; repo: string } | null {
  const match = GITHUB_REPO_REGEX.exec(repoUrl.trim());
  if (!match?.[1] || !match[2]) {
    return null;
  }
  return {
    owner: match[1],
    repo: match[2].replace(/\.git$/i, ''),
  };
}

export function generateTechStackSlug(row: Pick<ParsedTechStackRow, 'explicitId' | 'repoUrl' | 'layer' | 'name'>): string {
  if (row.explicitId) {
    const normalized = toKebabCase(row.explicitId);
    if (normalized) {
      return normalized;
    }
  }
  if (row.repoUrl) {
    const gh = extractGitHubOwnerRepo(row.repoUrl);
    if (gh) {
      return toKebabCase(`${gh.owner}-${gh.repo}`);
    }
  }
  return toKebabCase(`${row.layer}-${row.name}`);
}

export function generateCombinationSlug(
  row: Pick<ParsedCombinationRow, 'explicitId' | 'field' | 'name'>,
): string {
  if (row.explicitId) {
    const normalized = toKebabCase(row.explicitId);
    if (normalized) {
      return normalized;
    }
  }
  return toKebabCase(`${row.field}-${row.name}`);
}

export function generateSkillNodeSlug(
  node: Pick<ParsedDriveSkillNode, 'pillar' | 'category' | 'title'> & { sourcePath?: string },
): string {
  if (node.sourcePath) {
    const segments = node.sourcePath.split('/').filter(Boolean);
    if (segments.length > 3) {
      return toKebabCase(node.sourcePath.replace(/\.(md|txt|xlsx)$/i, ''));
    }
  }
  return toKebabCase(`${node.pillar}-${node.category}-${node.title}`);
}

@Injectable()
export class CmsValidatorService {
  validateAndNormalize(extraction: RawCmsExtraction): ValidatedRegistryPayload {
    const errors: CmsValidationErrorDetail[] = [];

    const techStacks = this.validateTechStacks(extraction.techStacks, errors);
    const combinations = this.validateCombinations(extraction.combinations, errors);
    const skillsTree = this.validateSkillNodes(extraction.skillNodes, errors);

    if (errors.length > 0) {
      throw new CmsValidationException(errors);
    }

    return {
      version: 'v_0.0.1',
      generatedAt: extraction.metadata.fetchedAt,
      techStacks,
      combinations,
      note: extraction.note,
      tutorial: extraction.tutorial,
      calculator: extraction.calculator,
      skillsTree,
    };
  }

  private validateTechStacks(
    rows: readonly ParsedTechStackRow[],
    errors: CmsValidationErrorDetail[],
  ): ValidatedTechStack[] {
    const seenSlugs = new Map<string, { sheetTab: string; rowNumber: number }>();
    const validated: ValidatedTechStack[] = [];

    for (const row of rows) {
      let rowValid = true;

      if (row.repoUrl && !extractGitHubOwnerRepo(row.repoUrl)) {
        errors.push({
          sheetTab: row.sheetTab,
          rowNumber: row.rowNumber,
          field: 'URL',
          message: `Invalid GitHub repository URL "${row.repoUrl}" (expected https://github.com/<owner>/<repo>)`,
        });
        rowValid = false;
      }

      let ratingScore = 0;
      if (row.ratingRaw !== null && row.ratingRaw !== '') {
        const parsedRating = Number(row.ratingRaw);
        if (!Number.isFinite(parsedRating) || parsedRating < 0 || parsedRating > 10) {
          errors.push({
            sheetTab: row.sheetTab,
            rowNumber: row.rowNumber,
            field: 'Rating',
            message: `Rating "${row.ratingRaw}" must be a number between 0 and 10`,
          });
          rowValid = false;
        } else {
          ratingScore = parsedRating;
        }
      }

      if (row.defaultPort !== null) {
        if (!VALID_LAYER_PORTS.has(row.defaultPort)) {
          errors.push({
            sheetTab: row.sheetTab,
            rowNumber: row.rowNumber,
            field: 'defaultPort',
            message: `Port ${row.defaultPort} is not a valid locked layer port`,
          });
          rowValid = false;
        } else if (
          RESERVED_PORTS.has(row.defaultPort) &&
          CORE_WEB_API_LAYERS.has(row.layer)
        ) {
          errors.push({
            sheetTab: row.sheetTab,
            rowNumber: row.rowNumber,
            field: 'defaultPort',
            message: `Core web/api layer "${row.layer}" cannot use reserved port ${row.defaultPort}`,
          });
          rowValid = false;
        } else if (LAYER_DEFAULT_PORTS[row.layer] !== row.defaultPort) {
          errors.push({
            sheetTab: row.sheetTab,
            rowNumber: row.rowNumber,
            field: 'defaultPort',
            message: `Layer "${row.layer}" expected port ${String(LAYER_DEFAULT_PORTS[row.layer])} but got ${row.defaultPort}`,
          });
          rowValid = false;
        }
      }

      const slug = generateTechStackSlug(row);
      if (!slug) {
        errors.push({
          sheetTab: row.sheetTab,
          rowNumber: row.rowNumber,
          field: 'Name',
          message: 'Unable to derive a non-empty deterministic slug',
        });
        rowValid = false;
      } else {
        const existing = seenSlugs.get(slug);
        if (existing) {
          errors.push({
            sheetTab: row.sheetTab,
            rowNumber: row.rowNumber,
            field: 'slug',
            message: `Duplicate slug "${slug}" (already defined at ${existing.sheetTab} row ${existing.rowNumber})`,
          });
          rowValid = false;
        } else {
          seenSlugs.set(slug, { sheetTab: row.sheetTab, rowNumber: row.rowNumber });
        }
      }

      if (rowValid) {
        validated.push({
          slug,
          layer: row.layer,
          name: row.name,
          language: row.language,
          repoUrl: row.repoUrl,
          defaultPort: row.defaultPort,
          byColor: row.byColor,
          archType: row.archType,
          scaleTags: row.scaleTags,
          ratingScore,
          comment: row.comment,
          architectureOverview: row.architectureOverview ?? null,
          whenToUse: row.whenToUse ?? null,
          whenToAvoid: row.whenToAvoid ?? null,
        });
      }
    }

    return validated;
  }

  private validateCombinations(
    rows: readonly ParsedCombinationRow[],
    errors: CmsValidationErrorDetail[],
  ): ValidatedCombination[] {
    const seenSlugs = new Map<string, number>();
    const validated: ValidatedCombination[] = [];

    for (const row of rows) {
      const slug = generateCombinationSlug(row);
      if (!slug) {
        errors.push({
          sheetTab: row.sheetTab,
          rowNumber: row.rowNumber,
          field: 'Name',
          message: 'Unable to derive a non-empty deterministic slug for Combination',
        });
        continue;
      }

      const existingRow = seenSlugs.get(slug);
      if (existingRow !== undefined) {
        errors.push({
          sheetTab: row.sheetTab,
          rowNumber: row.rowNumber,
          field: 'slug',
          message: `Duplicate Combination slug "${slug}" (already defined at row ${existingRow})`,
        });
        continue;
      }

      seenSlugs.set(slug, row.rowNumber);
      validated.push({
        slug,
        field: row.field,
        name: row.name,
        explain: row.explain,
        formula: row.formula,
        scale: row.scale,
        startUp: row.startUp,
        damh: row.damh,
        datn: row.datn,
      });
    }

    return validated;
  }

  validateDriveSkillNodes(nodes: readonly ParsedDriveSkillNode[]): ValidatedSkillNode[] {
    const errors: CmsValidationErrorDetail[] = [];
    const validated = this.validateSkillNodes(nodes, errors);
    if (errors.length > 0) {
      throw new CmsValidationException(errors);
    }
    return validated;
  }

  private validateSkillNodes(
    nodes: readonly ParsedDriveSkillNode[],
    errors: CmsValidationErrorDetail[],
  ): ValidatedSkillNode[] {
    const seenSlugs = new Map<string, string>();
    const validated: ValidatedSkillNode[] = [];

    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]!;
      const slug = generateSkillNodeSlug(node);
      if (!slug) {
        errors.push({
          sheetTab: `Drive:${node.pillar}`,
          rowNumber: i + 1,
          field: 'title',
          message: `Unable to derive deterministic slug for "${node.sourcePath}"`,
        });
        continue;
      }

      const existingPath = seenSlugs.get(slug);
      if (existingPath) {
        errors.push({
          sheetTab: `Drive:${node.pillar}`,
          rowNumber: i + 1,
          field: 'slug',
          message: `Duplicate SkillNode slug "${slug}" (conflicts with "${existingPath}")`,
        });
        continue;
      }

      const refUrl = node.referenceUrl?.trim() || null;
      if (refUrl && !isValidHttpReferenceUrl(refUrl)) {
        errors.push({
          sheetTab: `Drive:${node.pillar}`,
          rowNumber: i + 1,
          field: 'URL',
          message: `Invalid reference URL "${refUrl}" for "${node.title}" (expected http:// or https://)`,
        });
        continue;
      }

      seenSlugs.set(slug, node.sourcePath);
      validated.push({
        slug,
        pillar: node.pillar,
        category: node.category,
        title: node.title,
        byColor: node.byColor,
        sourcePath: node.sourcePath,
        contentMd: node.contentMd,
        contentHash: node.contentHash,
        sortOrder: node.sortOrder,
        level: node.level ?? null,
        topic: node.topic ?? null,
        summary: node.summary ?? null,
        practiceNote: node.practiceNote ?? null,
        referenceUrl: refUrl,
        orderIndex: node.orderIndex ?? null,
      });
    }

    return validated;
  }
}
