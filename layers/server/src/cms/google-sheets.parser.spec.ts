import { describe, expect, it } from 'vitest';
import {
  parseCalculatorSheet,
  parseCombinationSheet,
  parseNoteSheet,
  parseTechStackSheet,
  parseTutorialSheet,
} from './google-sheets.parser.js';

describe('GoogleSheetsParser', () => {
  it('parses shuffled columns by normalized header name and ignores Total/empty rows', () => {
    const rows = [
      ['Comment', 'URL', 'Name', 'Scale', 'Total', 'Rating', 'By Color', 'Language', 'Type'],
      [
        'Core API template',
        'https://github.com/allaboutit/nest_template',
        'NestJS',
        'Solo, ĐAMH, ĐATN',
        '99',
        '9.2',
        'Blue',
        'TypeScript',
        'Modular Monolith',
      ],
      ['Ignored empty name', 'https://github.com/org/empty', '', 'Solo', '0', '5', 'Gray', 'TS', 'Lib'],
    ];

    const parsed = parseTechStackSheet('Server', rows);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      sheetTab: 'Server',
      rowNumber: 2,
      layer: 'server',
      name: 'NestJS',
      language: 'TypeScript',
      repoUrl: 'https://github.com/allaboutit/nest_template',
      ratingRaw: '9.2',
      scaleTags: ['Solo', 'ĐAMH', 'ĐATN'],
      byColor: 'Blue',
      archType: 'Modular Monolith',
      comment: 'Core API template',
      defaultPort: 3000,
    });
  });

  it('handles numeric A1 cell ("8") in Client tab as fallback for Name column', () => {
    const rows = [
      ['8', 'Language', 'URL', 'Rating', 'Scale', 'By Color', 'Type', 'Comment'],
      ['Next.js', 'TypeScript', 'https://github.com/vercel/next.js', '9.5', 'ĐATN, Start Up', 'Green', 'SSR', 'Web portal'],
    ];

    const parsed = parseTechStackSheet('Client', rows);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      sheetTab: 'Client',
      layer: 'client',
      name: 'Next.js',
      defaultPort: 5000,
      language: 'TypeScript',
    });
  });

  it('maps defaultPort accurately across all 11 layers', () => {
    const baseHeader = ['Name'];
    expect(parseTechStackSheet('AI', [baseHeader, ['FastAPI']])[0]?.defaultPort).toBe(3100);
    expect(parseTechStackSheet('Desktop', [baseHeader, ['Tauri']])[0]?.defaultPort).toBe(7000);
    expect(parseTechStackSheet('Mobile', [baseHeader, ['Flutter']])[0]?.defaultPort).toBe(8000);
    expect(parseTechStackSheet('Blockchain', [baseHeader, ['Hardhat']])[0]?.defaultPort).toBe(9000);
    expect(parseTechStackSheet('CLI', [baseHeader, ['Commander']])[0]?.defaultPort).toBeNull();
    expect(parseTechStackSheet('DevOps', [baseHeader, ['Docker']])[0]?.defaultPort).toBeNull();
  });

  it('forward-fills merged Field cells in Combination tab', () => {
    const rows = [
      ['Field', 'Name', 'Explain', 'Formula', 'Scale', 'Start Up', 'ĐAMH', 'ĐATN'],
      ['Web Fullstack', 'Next + Nest', 'Standard web', 'Client+Server', 'All', 'Yes', 'Yes', 'Yes'],
      ['', 'Astro + FastAPI', 'AI heavy', 'Client+AI', 'ĐATN', 'Yes', 'No', 'Yes'],
    ];

    const parsed = parseCombinationSheet(rows);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.field).toBe('Web Fullstack');
    expect(parsed[1]?.field).toBe('Web Fullstack');
    expect(parsed[1]?.name).toBe('Astro + FastAPI');
  });

  it('extracts parallel color and term dictionaries from Note tab plus Tutorial & Calculator', () => {
    const noteRows = [
      ['Mã màu', 'Nhóm phân loại', 'Thuật ngữ', 'Giải thích'],
      ['Green', 'Production Ready', 'ĐAMH', 'Đồ án môn học'],
      ['Yellow', 'Experimental', 'ĐATN', 'Đồ án tốt nghiệp'],
    ];
    const note = parseNoteSheet(noteRows);
    expect(note.colors).toHaveLength(2);
    expect(note.terms).toHaveLength(2);
    expect(note.terms[0]).toEqual({ term: 'ĐAMH', explanation: 'Đồ án môn học' });

    const tutorial = parseTutorialSheet([
      ['Section', 'Key', 'Value', 'Note'],
      ['Ports', 'Client', '5000', 'Internal edge_net'],
    ]);
    expect(tutorial).toHaveLength(1);
    expect(tutorial[0]?.value).toBe('5000');

    const calculator = parseCalculatorSheet([
      ['Category', 'Key', 'Label', 'Value', 'Description'],
      ['Scale', 'solo', 'Solo Dev', '1', 'Modular monolith'],
    ]);
    expect(calculator).toHaveLength(1);
    expect(calculator[0]?.key).toBe('solo');
  });
});
